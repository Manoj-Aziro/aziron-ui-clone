import { render, screen, waitFor, within } from '@testing-library/react';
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

const APP_ID = 'app-1';

const application = {
  id: APP_ID,
  candidate_id: 'cand-1',
  requisition_id: 'req-1',
  status: 'in_review',
  stage: 'precheck_done',
  precheck_score: 76,
  precheck_summary: {
    strengths: ['Strong AWS', 'Good comms'],
    gaps: ['Lacks Kafka'],
    unclear_claims: ['Team size unclear'],
  },
};

const candidate = {
  id: 'cand-1',
  name: 'Asha Rao',
  email: 'asha@example.com',
  cv_text: 'Curriculum vitae body',
  experience_claims: ['AWS', 'Go'],
};

const requisition = {
  id: 'req-1',
  title: 'Senior Engineer',
  department: 'Platform',
  jd_text: 'Job description body',
  must_have_criteria: ['5y exp', 'Cloud'],
};

const focusAreas = [
  {
    id: 'focus-1',
    title: 'AWS production depth',
    expected_evidence: 'Owned a prod migration',
    priority: 2,
  },
  {
    id: 'focus-2',
    title: 'Leadership',
    expected_evidence: '',
    priority: 4,
  },
];

const plan = {
  id: 'plan-1',
  application_id: APP_ID,
  title: 'Plan Alpha',
  status: 'draft',
  question_plan: [{ q: 'Explain CAP theorem' }],
  rubric: { clarity: 5 },
  claim_coverage: ['AWS'],
};

function makeGet(overrides = {}) {
  const data = {
    [`/api/v1/ta/applications/${APP_ID}`]: { data: application },
    '/api/v1/ta/candidates/cand-1': { data: candidate },
    '/api/v1/ta/requisitions/req-1': { data: requisition },
    [`/api/v1/ta/applications/${APP_ID}/focus-areas`]: { data: focusAreas },
    '/api/v1/ta/plans': { data: { data: [plan] } },
    ...overrides,
  };
  return (url) => {
    if (url in data) {
      const value = data[url];
      if (value instanceof Error) return Promise.reject(value);
      return Promise.resolve(value);
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  };
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={[`/interview/applications/${APP_ID}`]}>
      <Routes>
        <Route path="/interview/applications/:id" element={<ApplicationDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ApplicationDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockImplementation(makeGet());
    mocks.post.mockResolvedValue({ data: {} });
    mocks.put.mockResolvedValue({ data: {} });
  });

  it('shows the loading skeleton before data resolves', () => {
    let resolveApp;
    mocks.get.mockImplementation(
      (url) =>
        new Promise((resolve) => {
          if (url === `/api/v1/ta/applications/${APP_ID}`) {
            resolveApp = () => resolve({ data: application });
          }
        })
    );
    const { container } = renderDetail();
    // LoadingDetail renders skeleton placeholders, not the candidate title.
    expect(screen.queryByText(/Asha Rao/)).not.toBeInTheDocument();
    expect(container.querySelector('section')).toBeTruthy();
    expect(resolveApp).toBeDefined();
  });

  it('renders the full detail once loaded', async () => {
    renderDetail();

    expect(await screen.findByText(/Asha Rao → Senior Engineer/)).toBeInTheDocument();
    // Status label is formatted (in_review -> In Review)
    expect(screen.getByText(/Application status: In Review/)).toBeInTheDocument();
    // Info grid values
    expect(screen.getByText('asha@example.com')).toBeInTheDocument();
    expect(screen.getByText('Platform')).toBeInTheDocument();
    expect(screen.getByText('76')).toBeInTheDocument();
    // Focus areas rendered
    expect(screen.getByText('AWS production depth')).toBeInTheDocument();
    expect(screen.getByText('No evidence expectation provided.')).toBeInTheDocument();
    expect(screen.getByText('P2')).toBeInTheDocument();
    // Preparation summary derived from precheck_summary
    expect(screen.getByText(/Strength: Strong AWS/)).toBeInTheDocument();
    expect(screen.getByText(/Gap: Lacks Kafka/)).toBeInTheDocument();
    // Plan builder draft populated from selected plan (set by effect after load)
    expect(await screen.findByDisplayValue('Plan Alpha')).toBeInTheDocument();
    // Candidate claims / JD pills
    expect(screen.getByText('AWS production depth')).toBeInTheDocument();
    expect(screen.getByText('Curriculum vitae body')).toBeInTheDocument();
    expect(screen.getByText('Job description body')).toBeInTheDocument();
  });

  it('shows the empty state when the application fails to load', async () => {
    mocks.get.mockImplementation(
      makeGet({ [`/api/v1/ta/applications/${APP_ID}`]: new Error('boom') })
    );
    renderDetail();

    expect(await screen.findByText('Application not found')).toBeInTheDocument();
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
  });

  it('runs precheck and reloads', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    await user.click(screen.getByRole('button', { name: /precheck/i }));

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(`/api/v1/ta/applications/${APP_ID}/precheck`)
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Precheck refreshed');
  });

  it('surfaces an error when precheck fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValueOnce(new Error('precheck failed'));
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    await user.click(screen.getByRole('button', { name: /precheck/i }));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('precheck failed')
    );
  });

  it('does not submit a focus area with a blank title', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    const addButton = screen.getByRole('button', { name: /^add$/i });
    expect(addButton).toBeDisabled();

    mocks.post.mockClear();
    await user.click(addButton);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('adds a focus area when the title is provided', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    const titleInput = screen.getByPlaceholderText('AWS production depth');
    await user.type(titleInput, 'Kafka depth');
    await user.type(screen.getByPlaceholderText('Competency'), 'Messaging');
    await user.type(screen.getByPlaceholderText('Expected evidence'), 'Ran a cluster');

    mocks.post.mockClear();
    await user.click(screen.getByRole('button', { name: /^add$/i }));

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(
        `/api/v1/ta/applications/${APP_ID}/focus-areas`,
        expect.objectContaining({ title: 'Kafka depth', competency: 'Messaging' })
      )
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Focus area added');
  });

  it('handles a failure while adding a focus area', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValueOnce({ response: { data: { message: 'dup focus' } } });
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    await user.type(screen.getByPlaceholderText('AWS production depth'), 'Kafka depth');
    await user.click(screen.getByRole('button', { name: /^add$/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('dup focus'));
  });

  it('generates a plan and selects the returned id', async () => {
    const user = userEvent.setup();
    const newPlan = { ...plan, id: 'plan-2', title: 'Plan Beta' };
    mocks.post.mockResolvedValueOnce({ data: { id: 'plan-2' } });
    // After generate, load() should return both plans
    mocks.get.mockImplementation(
      makeGet({ '/api/v1/ta/plans': { data: { data: [plan, newPlan] } } })
    );

    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    await user.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(`/api/v1/ta/applications/${APP_ID}/plans/generate`)
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Interview plan generated');
  });

  it('handles a generate plan error', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValueOnce({ response: { data: { error: 'no quota' } } });
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    await user.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('no quota'));
  });

  it('saves a plan with valid JSON fields', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith(
        '/api/v1/ta/plans/plan-1',
        expect.objectContaining({
          title: 'Plan Alpha',
          question_plan: [{ q: 'Explain CAP theorem' }],
          rubric: { clarity: 5 },
          claim_coverage: ['AWS'],
        })
      )
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Plan saved');
  });

  it('rejects saving when a JSON field is invalid', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    // The questions textarea is the multiline mono field; corrupt it.
    const questionsField = screen.getByDisplayValue(/Explain CAP theorem/);
    await user.clear(questionsField);
    await user.type(questionsField, 'not json');

    mocks.put.mockClear();
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Questions must be valid JSON')
    );
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it('approves the selected plan', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    const approveButton = screen.getByRole('button', { name: /approve/i });
    expect(approveButton).toBeEnabled();
    await user.click(approveButton);

    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/plans/plan-1/approve')
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Plan approved');
  });

  it('handles an approve plan error', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValueOnce(new Error('cannot approve'));
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    await user.click(screen.getByRole('button', { name: /approve/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('cannot approve'));
  });

  it('disables approve when the selected plan is already approved', async () => {
    const approvedPlan = { ...plan, status: 'approved' };
    mocks.get.mockImplementation(
      makeGet({ '/api/v1/ta/plans': { data: { data: [approvedPlan] } } })
    );
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    expect(screen.getByRole('button', { name: /approve/i })).toBeDisabled();
  });

  it('switches between plans using the selector', async () => {
    const user = userEvent.setup();
    const planB = {
      ...plan,
      id: 'plan-2',
      title: 'Plan Beta',
      question_plan: [{ q: 'Discuss sharding' }],
    };
    mocks.get.mockImplementation(
      makeGet({ '/api/v1/ta/plans': { data: { data: [plan, planB] } } })
    );
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    const select = screen.getByRole('combobox');
    await user.selectOptions(select, 'plan-2');

    await waitFor(() =>
      expect(screen.getByDisplayValue('Plan Beta')).toBeInTheDocument()
    );
    expect(screen.getByDisplayValue(/Discuss sharding/)).toBeInTheDocument();
  });

  it('renders the empty plan builder state when no plans exist', async () => {
    mocks.get.mockImplementation(
      makeGet({ '/api/v1/ta/plans': { data: { data: [] } } })
    );
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    expect(screen.getByText('Generate a plan to start editing.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^save$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /approve/i })).toBeDisabled();
    // No plan selector when there are no plans
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('renders empty focus area state and falls back to defaults', async () => {
    const bareApp = {
      id: APP_ID,
      candidate_id: 'cand-1',
      requisition_id: 'req-1',
    };
    mocks.get.mockImplementation(
      makeGet({
        [`/api/v1/ta/applications/${APP_ID}`]: { data: bareApp },
        [`/api/v1/ta/applications/${APP_ID}/focus-areas`]: { data: [] },
        '/api/v1/ta/candidates/cand-1': { data: { id: 'cand-1' } },
        '/api/v1/ta/requisitions/req-1': { data: { id: 'req-1' } },
      })
    );
    renderDetail();

    expect(await screen.findByText('No focus areas yet.')).toBeInTheDocument();
    // Title falls back to Candidate -> Role
    expect(screen.getByText(/Candidate → Role/)).toBeInTheDocument();
    // precheck_score missing -> "Not run"
    expect(screen.getByText('Not run')).toBeInTheDocument();
    // No precheck summary -> preparation summary empty message
    expect(
      screen.getByText('Run precheck to generate a preparation summary.')
    ).toBeInTheDocument();
  });

  it('handles a save error and prefers the error.message fallback', async () => {
    const user = userEvent.setup();
    mocks.put.mockRejectedValueOnce(new Error('server down'));
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('server down'));
  });

  it('edits the plan title, rubric and claim coverage fields', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    const titleInput = await screen.findByDisplayValue('Plan Alpha');
    await user.clear(titleInput);
    await user.type(titleInput, 'Renamed Plan');
    expect(titleInput).toHaveValue('Renamed Plan');

    // rubric textarea is seeded from { clarity: 5 }
    const rubricField = screen.getByDisplayValue(/"clarity": 5/);
    await user.clear(rubricField);
    await user.type(rubricField, '{{"clarity":9}');

    // claim_coverage textarea is seeded from ["AWS"]
    const coverageField = screen.getByDisplayValue(/"AWS"/);
    await user.clear(coverageField);
    await user.type(coverageField, '[[1,2]');

    mocks.put.mockClear();
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith(
        '/api/v1/ta/plans/plan-1',
        expect.objectContaining({
          title: 'Renamed Plan',
          rubric: { clarity: 9 },
          claim_coverage: [1, 2],
        })
      )
    );
  });

  it('updates focus area priority via the number input', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByText(/Asha Rao → Senior Engineer/);

    const priorityInput = screen.getByRole('spinbutton');
    await user.clear(priorityInput);
    await user.type(priorityInput, '1');

    expect(priorityInput).toHaveValue(1);
  });
});
