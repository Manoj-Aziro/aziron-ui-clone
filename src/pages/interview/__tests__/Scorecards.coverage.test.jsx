import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Scorecards from '../Scorecards';
import { API_ENDPOINTS } from '@/constants';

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

const evalPending = {
  id: 'eval-1',
  session_id: 'session-1',
  application_id: 'app-1',
  overall_score: 82,
  confidence: 0.8,
  recommendation: 'strong_yes',
  reviewer_status: 'pending',
  reviewer_notes: 'Initial notes',
  scorecard: {
    candidate_id: 'candidate-1',
    requisition_id: 'req-1',
    dimensions: [
      { name: 'required_skill_fit', score: 20, weight: 25 },
      { name: 'communication', score: 10, weight: 0 },
    ],
  },
  evidence: [
    { term: 'system_design', text: 'Explained tradeoffs well', speaker: 'Candidate' },
    { snippet: 'snippet text only' },
  ],
  risk_flags: ['inconsistent_answers'],
};

const evalFinalized = {
  id: 'eval-2',
  session_id: 'session-2',
  application_id: 'app-2',
  overall_score: 50,
  confidence: 0,
  recommendation: 'no',
  reviewer_status: 'finalized',
  reviewer_notes: '',
  scorecard: { dimensions: [] },
  evidence: [],
  risk_flags: [],
};

const application1 = { id: 'app-1', candidate_id: 'candidate-1', requisition_id: 'req-1' };
const application2 = { id: 'app-2', candidate_id: 'candidate-2', requisition_id: 'req-2' };
const candidate1 = { id: 'candidate-1', name: 'Asha Rao' };
const candidate2 = { id: 'candidate-2', name: 'Ben Lee' };
const requisition1 = { id: 'req-1', title: 'Go Engineer' };
const requisition2 = { id: 'req-2', title: 'Frontend Dev' };
const session1 = { id: 'session-1', scheduled_at: '2026-01-01T10:00:00Z' };
const session2 = { id: 'session-2' };

function defaultGet(evaluations = [evalPending, evalFinalized]) {
  return (url) => {
    switch (url) {
      case API_ENDPOINTS.INTERVIEW.EVALUATIONS:
        return Promise.resolve({
          data: { data: evaluations, total: evaluations.length, page: 1, limit: 25 },
        });
      case API_ENDPOINTS.INTERVIEW.APPLICATIONS:
        return Promise.resolve({ data: { data: [application1, application2] } });
      case API_ENDPOINTS.INTERVIEW.CANDIDATES:
        return Promise.resolve({ data: [candidate1, candidate2] });
      case API_ENDPOINTS.INTERVIEW.REQUISITIONS:
        return Promise.resolve({ data: { data: [requisition1, requisition2] } });
      case API_ENDPOINTS.INTERVIEW.SESSIONS:
        return Promise.resolve({ data: { data: [session1, session2] } });
      default:
        return Promise.reject(new Error(`unexpected GET ${url}`));
    }
  };
}

function renderScorecards() {
  return render(
    <MemoryRouter>
      <Scorecards />
    </MemoryRouter>
  );
}

describe('Scorecards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockImplementation(defaultGet());
    mocks.put.mockResolvedValue({ data: {} });
    mocks.post.mockResolvedValue({ data: {} });
  });

  it('loads and renders the review queue with decorated rows', async () => {
    renderScorecards();

    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('Go Engineer')).toBeInTheDocument();
    expect(screen.getByText('Ben Lee')).toBeInTheDocument();
    // meta total shows count of scorecards in the queue header
    expect(screen.getByText('2 scorecards')).toBeInTheDocument();
    // recommendation formatted from snake_case (queue + detail)
    expect(screen.getAllByText('Strong Yes').length).toBeGreaterThan(0);
    // first row selected by default -> detail panel rendered
    expect(screen.getByText('Asha Rao - Go Engineer')).toBeInTheDocument();
  });

  it('renders the detail panel for the default-selected evaluation', async () => {
    renderScorecards();

    await screen.findByText('Asha Rao - Go Engineer');

    // Overall score appears in detail
    expect(screen.getAllByText('82').length).toBeGreaterThan(0);
    // confidence rounded
    expect(screen.getByText('80%')).toBeInTheDocument();
    // dimensions rendered
    expect(screen.getByText('Required Skill Fit')).toBeInTheDocument();
    expect(screen.getByText('20/25')).toBeInTheDocument();
    expect(screen.getByText('Communication')).toBeInTheDocument();
    // evidence rendered
    expect(screen.getByText('Explained tradeoffs well')).toBeInTheDocument();
    expect(screen.getByText('snippet text only')).toBeInTheDocument();
    expect(screen.getByText('Candidate')).toBeInTheDocument();
    // risk flags
    expect(screen.getByText('Risk flags')).toBeInTheDocument();
    expect(screen.getByText('Inconsistent Answers')).toBeInTheDocument();
    // session scheduled_at converted to locale string (year present)
    expect(screen.getByText(/2026/)).toBeInTheDocument();
  });

  it('selects another evaluation when its queue card is clicked', async () => {
    renderScorecards();

    await screen.findByText('Ben Lee');
    // Click the Ben Lee card button
    await userEvent.click(screen.getByText('Ben Lee'));

    await screen.findByText('Ben Lee - Frontend Dev');
    // finalized evaluation has empty evidence
    expect(screen.getByText('No transcript evidence was captured.')).toBeInTheDocument();
  });

  it('reviews a scorecard and reloads, showing success toast', async () => {
    renderScorecards();
    await screen.findByText('Asha Rao - Go Engineer');

    const reviewBtn = screen.getByRole('button', { name: /mark reviewed/i });
    await userEvent.click(reviewBtn);

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.EVALUATION_REVIEW('eval-1'),
        { reviewer_status: 'reviewed', reviewer_notes: 'Initial notes' }
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Scorecard reviewed');
  });

  it('updates reviewer notes and sends them when finalizing', async () => {
    renderScorecards();
    await screen.findByText('Asha Rao - Go Engineer');

    const textarea = screen.getByPlaceholderText(/Reviewer notes/i);
    fireEvent.change(textarea, { target: { value: 'Looks good' } });
    expect(textarea).toHaveValue('Looks good');

    const finalizeBtn = screen.getByRole('button', { name: /^Finalize$/i });
    await userEvent.click(finalizeBtn);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        API_ENDPOINTS.INTERVIEW.EVALUATION_FINALIZE('eval-1'),
        { notes: 'Looks good' }
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Scorecard finalized');
  });

  it('shows error toast when review request fails', async () => {
    mocks.put.mockRejectedValueOnce({ response: { data: { message: 'review boom' } } });
    renderScorecards();
    await screen.findByText('Asha Rao - Go Engineer');

    await userEvent.click(screen.getByRole('button', { name: /mark reviewed/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('review boom');
    });
  });

  it('shows error toast when finalize request fails', async () => {
    mocks.post.mockRejectedValueOnce(new Error('finalize boom'));
    renderScorecards();
    await screen.findByText('Asha Rao - Go Engineer');

    await userEvent.click(screen.getByRole('button', { name: /^Finalize$/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('finalize boom');
    });
  });

  it('disables review/finalize buttons for finalized evaluations', async () => {
    // Only a finalized evaluation, so it becomes the default selection
    mocks.get.mockImplementation(defaultGet([evalFinalized]));
    renderScorecards();

    await screen.findByText('Ben Lee - Frontend Dev');

    expect(screen.getByRole('button', { name: /mark reviewed/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Finalize$/i })).toBeDisabled();
  });

  it('shows empty state when no scorecards are returned', async () => {
    mocks.get.mockImplementation(defaultGet([]));
    renderScorecards();

    expect(await screen.findByText('No scorecards found.')).toBeInTheDocument();
    // detail placeholder
    expect(
      screen.getByText('Generate a scorecard from a completed session to review it here.')
    ).toBeInTheDocument();
    expect(screen.getByText('0 scorecards')).toBeInTheDocument();
  });

  it('shows error toast and clears loading when initial load fails', async () => {
    mocks.get.mockImplementation((url) => {
      if (url === API_ENDPOINTS.INTERVIEW.EVALUATIONS) {
        return Promise.reject({ response: { data: { error: 'load failed' } } });
      }
      return Promise.resolve({ data: { data: [] } });
    });
    renderScorecards();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('load failed');
    });
    // Empty state appears after loading is done
    expect(await screen.findByText('No scorecards found.')).toBeInTheDocument();
  });

  it('refreshes data when the Refresh button is clicked', async () => {
    renderScorecards();
    await screen.findByText('Asha Rao - Go Engineer');

    const initialCalls = mocks.get.mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: /refresh/i }));

    await waitFor(() => {
      expect(mocks.get.mock.calls.length).toBeGreaterThan(initialCalls);
    });
  });

  it('updates the search term and triggers a reload with new params', async () => {
    renderScorecards();
    await screen.findByText('Asha Rao - Go Engineer');

    const searchInput = screen.getByPlaceholderText(/Search candidate, role, recommendation/i);
    fireEvent.change(searchInput, { target: { value: 'asha' } });

    await waitFor(() => {
      const evalCalls = mocks.get.mock.calls.filter(
        ([url]) => url === API_ENDPOINTS.INTERVIEW.EVALUATIONS
      );
      const lastCall = evalCalls[evalCalls.length - 1];
      expect(lastCall[1].params.q).toBe('asha');
    });
  });

  it('changes status filter and sort controls, reloading with updated params', async () => {
    renderScorecards();
    await screen.findByText('Asha Rao - Go Engineer');

    const selects = screen.getAllByRole('combobox');
    // First select is the status filter
    fireEvent.change(selects[0], { target: { value: 'reviewed' } });

    await waitFor(() => {
      const evalCalls = mocks.get.mock.calls.filter(
        ([url]) => url === API_ENDPOINTS.INTERVIEW.EVALUATIONS
      );
      const lastCall = evalCalls[evalCalls.length - 1];
      expect(lastCall[1].params.reviewer_status).toBe('reviewed');
    });

    // sortBy select
    fireEvent.change(selects[1], { target: { value: 'overall_score' } });
    await waitFor(() => {
      const evalCalls = mocks.get.mock.calls.filter(
        ([url]) => url === API_ENDPOINTS.INTERVIEW.EVALUATIONS
      );
      const lastCall = evalCalls[evalCalls.length - 1];
      expect(lastCall[1].params.sort_by).toBe('overall_score');
    });

    // sortDir select
    fireEvent.change(selects[2], { target: { value: 'asc' } });
    await waitFor(() => {
      const evalCalls = mocks.get.mock.calls.filter(
        ([url]) => url === API_ENDPOINTS.INTERVIEW.EVALUATIONS
      );
      const lastCall = evalCalls[evalCalls.length - 1];
      expect(lastCall[1].params.sort_dir).toBe('asc');
    });
  });

  it('renders an Open detail link to the scorecard detail route', async () => {
    renderScorecards();
    await screen.findByText('Asha Rao');

    const links = screen.getAllByRole('link', { name: /open detail/i });
    expect(links[0]).toHaveAttribute('href', '/interview/scorecards/eval-1');
  });
});
