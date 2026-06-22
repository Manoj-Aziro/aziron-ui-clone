import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import CreateAgent, { useCreateAgentWizard } from '../CreateAgent';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  createAgent: vi.fn(),
  invalidateQueries: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: { invalidateQueries: (...args) => mocks.invalidateQueries(...args) },
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('@/services/apiService', () => ({
  createAgent: (...args) => mocks.createAgent(...args),
}));

vi.mock('@/components/form-wizard/StepHeader', () => ({
  StepHeader: ({ title, currentStepIndex }) => (
    <div>
      <span>{title}</span>
      <span data-testid="step-index">{String(currentStepIndex)}</span>
    </div>
  ),
}));

vi.mock('@/components/form-wizard/StepNavigator', () => ({
  StepNavigator: ({ onBack, onSkip, onNext, isNextDisabled, isFinalStep }) => (
    <div>
      <button type="button" onClick={onBack}>
        Back
      </button>
      <button type="button" onClick={onSkip}>
        Skip
      </button>
      <button type="button" onClick={onNext} disabled={isNextDisabled}>
        {isFinalStep ? 'Finish' : 'Next'}
      </button>
      <button type="button" onClick={onNext}>
        Force Next
      </button>
    </div>
  ),
}));

vi.mock('@/utils/agentWizard', () => {
  const stepOneValidate = (values) => {
    if (values?.name === 'throw') throw new Error('validation crash');
    return values?.name ? {} : { name: 'required' };
  };
  const stepTwoValidate = () => ({});

  const steps = [
    {
      id: 'stepOne',
      optional: false,
      validate: stepOneValidate,
      render: ({ values, showValidation, onFieldChange }) => (
        <div>
          <div data-testid="step-one">step-one</div>
          <div data-testid="step-one-name">{values?.name || ''}</div>
          <div data-testid="step-one-show-validation">{String(showValidation)}</div>
          <button type="button" onClick={() => onFieldChange('name', 'Agent A')}>
            Set Name
          </button>
          <button type="button" onClick={() => onFieldChange('name', 'throw')}>
            Set Throw Name
          </button>
        </div>
      ),
    },
    {
      id: 'stepTwo',
      optional: true,
      validate: stepTwoValidate,
      render: ({ showValidation }) => (
        <div>
          <div data-testid="step-two">step-two</div>
          <div data-testid="step-two-show-validation">{String(showValidation)}</div>
        </div>
      ),
    },
  ];

  return {
    initialWizardState: { stepOne: { name: '' }, stepTwo: {} },
    WIZARD_STEPS: steps,
    wizardReducer: (state, action) => {
      if (action.type === 'UPDATE_FIELD') {
        const { stepId, field, value } = action.payload;
        return { ...state, [stepId]: { ...state[stepId], [field]: value } };
      }
      return state;
    },
    buildAgentPayload: (state) => ({ payload: state }),
  };
});

function HookProbe() {
  useCreateAgentWizard();
  return <div>probe</div>;
}

describe('CreateAgent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createAgent.mockResolvedValue({});
  });

  it('warns in dev when hook is used outside provider', () => {
    vi.stubEnv('DEV', true);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<HookProbe />);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
    vi.unstubAllEnvs();
  });

  it('keeps next disabled on invalid required step', () => {
    render(<CreateAgent />);

    expect(screen.getByTestId('step-one')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getByTestId('step-one-show-validation')).toHaveTextContent('false');
  });

  it('supports skip to next step and back navigation', () => {
    render(<CreateAgent />);

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByTestId('step-two')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('step-one')).toBeInTheDocument();
  });

  it('does not skip when already on final step', () => {
    render(<CreateAgent />);

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByTestId('step-two')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByTestId('step-two')).toBeInTheDocument();
  });

  it('handles validation exceptions from step validators', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<CreateAgent />);

    fireEvent.click(screen.getByRole('button', { name: 'Set Throw Name' }));
    expect(errorSpy).toHaveBeenCalledWith('Validation error:', expect.any(Error));

    fireEvent.click(screen.getByRole('button', { name: 'Force Next' }));
    expect(screen.getByTestId('step-two')).toBeInTheDocument();

    errorSpy.mockRestore();
  });

  it('blocks forced next while required step remains invalid', () => {
    render(<CreateAgent />);

    fireEvent.click(screen.getByRole('button', { name: 'Force Next' }));
    expect(screen.getByTestId('step-one')).toBeInTheDocument();
    expect(screen.getByTestId('step-one-show-validation')).toHaveTextContent('true');
  });

  it('returns to first invalid step during finish validation sweep', async () => {
    render(<CreateAgent />);

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));

    await waitFor(() => {
      expect(screen.getByTestId('step-one')).toBeInTheDocument();
    });
    expect(mocks.createAgent).not.toHaveBeenCalled();
  });

  it('submits successfully on final step and navigates to agents list', async () => {
    render(<CreateAgent />);

    fireEvent.click(screen.getByRole('button', { name: 'Set Name' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));

    await waitFor(() => {
      expect(mocks.createAgent).toHaveBeenCalled();
      expect(mocks.invalidateQueries).toHaveBeenCalled();
      expect(mocks.navigate).toHaveBeenCalledWith('/agents');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('createSuccess');
    });
  });

  it('shows API error message when submit fails', async () => {
    mocks.createAgent.mockRejectedValueOnce({
      response: { data: { message: 'Create failed from api' } },
    });

    render(<CreateAgent />);

    fireEvent.click(screen.getByRole('button', { name: 'Set Name' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Create failed from api');
    });
  });

  it('falls back to the generic error toast when the error has no message', async () => {
    mocks.createAgent.mockRejectedValueOnce({});

    render(<CreateAgent />);

    fireEvent.click(screen.getByRole('button', { name: 'Set Name' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('createError');
    });
  });

  it('uses error.message when no response payload is present', async () => {
    mocks.createAgent.mockRejectedValueOnce(new Error('boom from network'));

    render(<CreateAgent />);

    fireEvent.click(screen.getByRole('button', { name: 'Set Name' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('boom from network');
    });
  });

  it('ignores duplicate finish while a submit is already in progress', async () => {
    let resolveCreate;
    mocks.createAgent.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );

    render(<CreateAgent />);

    fireEvent.click(screen.getByRole('button', { name: 'Set Name' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Force Next' }));

    await waitFor(() => {
      expect(mocks.createAgent).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Force Next' }));
    expect(mocks.createAgent).toHaveBeenCalledTimes(1);

    resolveCreate?.({});
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/agents');
    });
  });
});
