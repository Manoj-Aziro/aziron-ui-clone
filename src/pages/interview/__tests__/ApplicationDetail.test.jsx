import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ApplicationDetail from '../ApplicationDetail';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/lib/interviewApiClient', () => ({
  default: {
    get: (...args) => mocks.get(...args),
    post: (...args) => mocks.post(...args),
    put: (...args) => mocks.put(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

const application = {
  id: 'app-1',
  candidate_id: 'cand-1',
  requisition_id: 'req-1',
  status: 'ready_for_interview',
  stage: 'ready_for_interview',
  precheck_score: 80,
  precheck_summary: {
    strengths: ['Strong Go'],
    gaps: ['Limited K8s'],
    unclear_claims: ['Leadership'],
  },
};

const candidate = {
  id: 'cand-1',
  name: 'Asha Rao',
  email: 'asha@example.com',
  cv_text: 'CV content',
  experience_claims: ['Go', 'React'],
};

const requisition = {
  id: 'req-1',
  title: 'Go Engineer',
  department: 'Platform',
  jd_text: 'JD content',
  must_have_criteria: ['Go', 'Cloud'],
};

const plans = [
  {
    id: 'plan-1',
    application_id: 'app-1',
    title: 'Plan One',
    status: 'draft',
    question_plan: [{ q: 'Tell me about Go' }],
    rubric: { skill: 5 },
    claim_coverage: ['Go'],
  },
];

const focusAreas = [
  { id: 'focus-1', title: 'Cloud depth', expected_evidence: 'AWS prod', priority: 1 },
];

function mockLoad({ withPlans = true, withFocus = true } = {}) {
  mocks.get.mockImplementation((url) => {
    switch (url) {
      case '/api/v1/ta/applications/app-1':
        return Promise.resolve({ data: application });
      case '/api/v1/ta/candidates/cand-1':
        return Promise.resolve({ data: candidate });
      case '/api/v1/ta/requisitions/req-1':
        return Promise.resolve({ data: requisition });
      case '/api/v1/ta/applications/app-1/focus-areas':
        return Promise.resolve({ data: { data: withFocus ? focusAreas : [] } });
      case '/api/v1/ta/plans':
        return Promise.resolve({ data: { data: withPlans ? plans : [] } });
      default:
        return Promise.reject(new Error(`unexpected GET ${url}`));
    }
  });
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/interview/applications/app-1']}>
      <Routes>
        <Route path="/interview/applications/:id" element={<ApplicationDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ApplicationDetail', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.put.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mockLoad();
  });

  it('renders application details, focus areas, and plan builder', async () => {
    renderDetail();

    expect(await screen.findByText('Asha Rao → Go Engineer')).toBeInTheDocument();
    expect(screen.getByText('Cloud depth')).toBeInTheDocument();
    expect(screen.getByText('Plan Builder')).toBeInTheDocument();
    expect(screen.getByText('Candidate Claims')).toBeInTheDocument();
  });

  it('shows the empty state when the application fails to load', async () => {
    mocks.get.mockRejectedValue(new Error('not found'));
    renderDetail();

    expect(await screen.findByText('Application not found')).toBeInTheDocument();
    expect(mocks.toastError).toHaveBeenCalledWith('not found');
  });

  it('shows empty placeholders when there are no focus areas or plans', async () => {
    mockLoad({ withPlans: false, withFocus: false });
    renderDetail();

    expect(await screen.findByText('No focus areas yet.')).toBeInTheDocument();
    expect(screen.getByText('Generate a plan to start editing.')).toBeInTheDocument();
  });

  it('runs precheck from the header action', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.click(screen.getByRole('button', { name: /precheck/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/applications/app-1/precheck');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Precheck refreshed');
  });

  it('adds a focus area', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.type(screen.getByPlaceholderText('AWS production depth'), 'New Focus');
    await user.click(screen.getByRole('button', { name: /^add$/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/applications/app-1/focus-areas',
        expect.objectContaining({ title: 'New Focus' })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Focus area added');
  });

  it('generates a plan', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: { id: 'plan-new' } });
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/applications/app-1/plans/generate');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Interview plan generated');
  });

  it('saves the selected plan with parsed JSON fields', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith(
        '/api/v1/ta/plans/plan-1',
        expect.objectContaining({ title: 'Plan One' })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Plan saved');
  });

  it('shows an error when saving a plan with invalid JSON', async () => {
    const user = userEvent.setup();
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    // Corrupt the questions textarea atomically to avoid keystroke races
    const questions = await screen.findByDisplayValue(/Tell me about Go/);
    fireEvent.change(questions, { target: { value: 'not json' } });
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Questions must be valid JSON');
    });
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it('approves the selected plan', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.click(screen.getByRole('button', { name: /approve/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/plans/plan-1/approve');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Plan approved');
  });

  it('edits every focus-form input and the plan-builder draft fields', async () => {
    const user = userEvent.setup();
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    // Focus area form inputs
    await user.type(screen.getByPlaceholderText('Competency'), 'Cloud');
    await user.type(screen.getByPlaceholderText('Expected evidence'), 'prod AWS');
    const priority = screen.getByRole('spinbutton');
    await user.clear(priority);
    await user.type(priority, '4');
    expect(priority).toHaveValue(4);

    // Plan-builder draft fields (title input + rubric/claim coverage textareas)
    const titleInput = screen.getByDisplayValue('Plan One');
    await user.clear(titleInput);
    await user.type(titleInput, 'Plan Edited');
    expect(titleInput).toHaveValue('Plan Edited');

    const rubric = await screen.findByDisplayValue(/"skill": 5/);
    fireEvent.change(rubric, { target: { value: '{"skill":9}' } });
    expect(rubric).toHaveValue('{"skill":9}');

    const claim = await screen.findByDisplayValue(/"Go"/);
    fireEvent.change(claim, { target: { value: '["React"]' } });
    expect(claim).toHaveValue('["React"]');
  });

  it('switches between plans via the plan select dropdown', async () => {
    const user = userEvent.setup();
    const twoPlans = [
      ...plans,
      {
        id: 'plan-2',
        application_id: 'app-1',
        title: 'Plan Two',
        status: 'approved',
        question_plan: [{ q: 'second' }],
        rubric: {},
        claim_coverage: [],
      },
    ];
    mocks.get.mockImplementation((url) => {
      switch (url) {
        case '/api/v1/ta/applications/app-1':
          return Promise.resolve({ data: application });
        case '/api/v1/ta/candidates/cand-1':
          return Promise.resolve({ data: candidate });
        case '/api/v1/ta/requisitions/req-1':
          return Promise.resolve({ data: requisition });
        case '/api/v1/ta/applications/app-1/focus-areas':
          return Promise.resolve({ data: { data: focusAreas } });
        case '/api/v1/ta/plans':
          return Promise.resolve({ data: { data: twoPlans } });
        default:
          return Promise.reject(new Error(`unexpected GET ${url}`));
      }
    });
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    const planSelect = screen.getByRole('combobox');
    await user.selectOptions(planSelect, 'plan-2');
    expect(await screen.findByDisplayValue('Plan Two')).toBeInTheDocument();
    // Approve is disabled for an already-approved plan.
    expect(screen.getByRole('button', { name: /approve/i })).toBeDisabled();
  });

  it('ignores the focus-add action when the title is blank', async () => {
    const user = userEvent.setup();
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    // Add button is disabled when title is empty; force the handler directly is
    // not needed — the disabled guard plus the early return both short-circuit.
    const addButton = screen.getByRole('button', { name: /^add$/i });
    expect(addButton).toBeDisabled();
    await user.click(addButton);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('surfaces an error toast when running precheck fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('precheck down'));
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.click(screen.getByRole('button', { name: /precheck/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('precheck down');
    });
  });

  it('surfaces an error toast when adding a focus area fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('focus down'));
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.type(screen.getByPlaceholderText('AWS production depth'), 'Boom Focus');
    await user.click(screen.getByRole('button', { name: /^add$/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('focus down');
    });
  });

  it('surfaces an error toast when generating a plan fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('generate down'));
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('generate down');
    });
  });

  it('generates a plan that returns no id without throwing', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/applications/app-1/plans/generate');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Interview plan generated');
  });

  it('surfaces an error toast when saving the plan rejects from the API', async () => {
    const user = userEvent.setup();
    mocks.put.mockRejectedValue(new Error('save api down'));
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('save api down');
    });
  });

  it('surfaces an error toast when approving the plan fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('approve down'));
    renderDetail();

    await screen.findByText('Asha Rao → Go Engineer');
    await user.click(screen.getByRole('button', { name: /approve/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('approve down');
    });
  });

  it('disables save and approve when there is no selectable plan', async () => {
    mockLoad({ withPlans: false });
    renderDetail();

    expect(await screen.findByText('Generate a plan to start editing.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^save$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /approve/i })).toBeDisabled();
  });
});
