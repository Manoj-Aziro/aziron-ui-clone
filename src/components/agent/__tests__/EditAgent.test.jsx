import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import EditAgent from '../EditAgent';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  getAgent: vi.fn(),
  updateAgent: vi.fn(),
  invalidateQueries: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  searchBack: '/agents?filter=mine',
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

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useParams: () => ({ agentId: 'agent-1' }),
  useSearchParams: () => [{ get: (key) => (key === 'back' ? mocks.searchBack : null) }],
}));

vi.mock('@/services/apiService', () => ({
  getAgent: (...args) => mocks.getAgent(...args),
  updateAgent: (...args) => mocks.updateAgent(...args),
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
  StepNavigator: ({ onBack, onNext, isFinalStep, isNextDisabled }) => (
    <div>
      <button type="button" onClick={onBack}>
        Back
      </button>
      <button type="button" onClick={onNext} disabled={isNextDisabled}>
        {isFinalStep ? 'Update Agent' : 'Next'}
      </button>
      <button type="button" onClick={onNext}>
        Force Next
      </button>
    </div>
  ),
}));

vi.mock('@/utils/agentWizard', () => {
  const steps = [
    {
      id: 'stepOne',
      optional: false,
      validate: (values) => {
        if (values?.name === 'throw') throw new Error('validation crash');
        return values?.name ? {} : { name: 'required' };
      },
      render: ({ values, showValidation, onFieldChange }) => (
        <div>
          <div data-testid="step-one">step-one</div>
          <div data-testid="step-one-name">{values?.name || ''}</div>
          <div data-testid="step-one-show-validation">{String(showValidation)}</div>
          <button type="button" onClick={() => onFieldChange('name', 'Edited Agent')}>
            Set Name
          </button>
          <button type="button" onClick={() => onFieldChange('name', '')}>
            Clear Name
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
      if (action.type === 'SET_INITIAL_DATA') return action.payload;
      if (action.type === 'UPDATE_FIELD') {
        const { stepId, field, value } = action.payload;
        return { ...state, [stepId]: { ...state[stepId], [field]: value } };
      }
      return state;
    },
    mapApiToWizardState: () => ({ stepOne: { name: 'Loaded Agent' }, stepTwo: {} }),
    buildAgentUpdatePayload: (state, initial) => ({ state, initial }),
  };
});

describe('EditAgent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAgent.mockResolvedValue({ data: { id: 'agent-1' } });
    mocks.updateAgent.mockResolvedValue({});
    mocks.searchBack = '/agents?filter=mine';
  });

  it('renders loading state then hydrated wizard after agent load', async () => {
    render(<EditAgent />);
    expect(screen.getByText('agents:loadingAgent')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('step-one')).toBeInTheDocument();
      expect(screen.getByTestId('step-one-name')).toHaveTextContent('Loaded Agent');
    });
  });

  it('shows load error toast when fetching agent fails', async () => {
    mocks.getAgent.mockRejectedValueOnce(new Error('load failed'));
    render(<EditAgent />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('agents:loadAgentError');
    });
  });

  it('moves to next step and allows back navigation', async () => {
    render(<EditAgent />);

    await waitFor(() => {
      expect(screen.getByTestId('step-one')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('step-two')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('step-one')).toBeInTheDocument();
  });

  it('updates a field and handles validation crash', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<EditAgent />);

    await waitFor(() => {
      expect(screen.getByTestId('step-one')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Set Name' }));
    expect(screen.getByTestId('step-one-name')).toHaveTextContent('Edited Agent');

    fireEvent.click(screen.getByRole('button', { name: 'Set Throw Name' }));
    expect(errorSpy).toHaveBeenCalledWith('Validation error:', expect.any(Error));

    fireEvent.click(screen.getByRole('button', { name: 'Force Next' }));
    expect(screen.getByTestId('step-two')).toBeInTheDocument();

    errorSpy.mockRestore();
  });

  it('blocks forced next while required step is invalid', async () => {
    render(<EditAgent />);

    await waitFor(() => {
      expect(screen.getByTestId('step-one')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Clear Name' }));
    fireEvent.click(screen.getByRole('button', { name: 'Force Next' }));
    expect(screen.getByTestId('step-one')).toBeInTheDocument();
    expect(screen.getByTestId('step-one-show-validation')).toHaveTextContent('true');
  });

  it('finishes update and navigates to provided back path', async () => {
    render(<EditAgent />);

    await waitFor(() => {
      expect(screen.getByTestId('step-one')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Update Agent' }));

    await waitFor(() => {
      expect(mocks.updateAgent).toHaveBeenCalled();
      expect(mocks.invalidateQueries).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalledWith('agents:editSuccess');
      expect(mocks.navigate).toHaveBeenCalledWith('/agents?filter=mine');
    });
  });

  it('uses fallback route and error handling when update fails', async () => {
    mocks.searchBack = null;
    mocks.updateAgent.mockRejectedValueOnce({
      response: { data: { error: 'Update failed from api' } },
    });

    render(<EditAgent />);

    await waitFor(() => {
      expect(screen.getByTestId('step-one')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Update Agent' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Update failed from api');
    });
  });
});
