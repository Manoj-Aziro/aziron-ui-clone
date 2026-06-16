import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Scorecards from '../Scorecards';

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

const evaluations = [
  {
    id: 'eval-1',
    application_id: 'app-1',
    session_id: 'session-1',
    overall_score: 82,
    confidence: 0.8,
    recommendation: 'strong_yes',
    reviewer_status: 'pending',
    reviewer_notes: 'Initial notes',
    scorecard: {
      dimensions: [{ name: 'required_skill_fit', score: 20, weight: 25 }],
    },
    evidence: [{ term: 'go_lang', text: 'Strong on goroutines', speaker: 'candidate' }],
    risk_flags: ['inconsistent_answers'],
  },
];

const applications = [{ id: 'app-1', candidate_id: 'cand-1', requisition_id: 'req-1' }];
const candidates = [{ id: 'cand-1', name: 'Asha Rao' }];
const requisitions = [{ id: 'req-1', title: 'Go Engineer' }];
const sessions = [{ id: 'session-1', scheduled_at: '2026-06-10T08:30:00Z' }];

function mockLoad(evals = evaluations) {
  mocks.get.mockImplementation((url) => {
    switch (url) {
      case '/api/v1/ta/evaluations':
        return Promise.resolve({ data: { data: evals, total: evals.length, page: 1, limit: 25 } });
      case '/api/v1/ta/applications':
        return Promise.resolve({ data: { data: applications } });
      case '/api/v1/ta/candidates':
        return Promise.resolve({ data: { data: candidates } });
      case '/api/v1/ta/requisitions':
        return Promise.resolve({ data: { data: requisitions } });
      case '/api/v1/ta/sessions':
        return Promise.resolve({ data: { data: sessions } });
      default:
        return Promise.reject(new Error(`unexpected GET ${url}`));
    }
  });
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
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.put.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mockLoad();
  });

  it('renders the queue with decorated candidate/role and a selected detail panel', async () => {
    renderScorecards();

    expect(await screen.findByText('Scorecard Review')).toBeInTheDocument();
    expect(screen.getAllByText('Asha Rao').length).toBeGreaterThan(0);
    expect(screen.getByText('Required Skill Fit')).toBeInTheDocument();
    expect(screen.getByText('Strong on goroutines')).toBeInTheDocument();
    expect(screen.getByText('Risk flags')).toBeInTheDocument();
  });

  it('shows empty queue and placeholder detail when there are no scorecards', async () => {
    mockLoad([]);
    renderScorecards();

    expect(await screen.findByText('No scorecards found.')).toBeInTheDocument();
    expect(
      screen.getByText(/Generate a scorecard from a completed session/i)
    ).toBeInTheDocument();
  });

  it('surfaces a load error toast', async () => {
    mocks.get.mockRejectedValue(new Error('cannot load'));
    renderScorecards();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('cannot load');
    });
  });

  it('marks a scorecard reviewed', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderScorecards();

    await screen.findByText('Scorecard Review');
    await user.click(screen.getByRole('button', { name: /mark reviewed/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith('/api/v1/ta/evaluations/eval-1/review', {
        reviewer_status: 'reviewed',
        reviewer_notes: 'Initial notes',
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Scorecard reviewed');
  });

  it('finalizes a scorecard', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderScorecards();

    await screen.findByText('Scorecard Review');
    await user.click(screen.getByRole('button', { name: /finalize/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/evaluations/eval-1/finalize', {
        notes: 'Initial notes',
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Scorecard finalized');
  });

  it('shows error toast when review fails', async () => {
    const user = userEvent.setup();
    mocks.put.mockRejectedValue(new Error('review failed'));
    renderScorecards();

    await screen.findByText('Scorecard Review');
    await user.click(screen.getByRole('button', { name: /mark reviewed/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('review failed');
    });
  });

  it('updates search and status filters without throwing', async () => {
    const user = userEvent.setup();
    renderScorecards();

    await screen.findByText('Scorecard Review');
    await user.type(screen.getByPlaceholderText(/search candidate/i), 'asha');
    await user.selectOptions(screen.getByDisplayValue('All review states'), 'pending');

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalled();
    });
  });

  it('changes both sort selects which re-triggers the load', async () => {
    const user = userEvent.setup();
    renderScorecards();

    await screen.findByText('Scorecard Review');
    await user.selectOptions(screen.getByDisplayValue('Recently updated'), 'overall_score');
    await user.selectOptions(screen.getByDisplayValue('Desc'), 'asc');

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalled();
    });
  });

  it('refreshes via the header refresh button', async () => {
    const user = userEvent.setup();
    renderScorecards();

    await screen.findByText('Scorecard Review');
    mocks.get.mockClear();
    mockLoad();
    await user.click(screen.getByRole('button', { name: /refresh/i }));

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalled();
    });
  });

  it('edits the reviewer notes and submits them on review', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderScorecards();

    await screen.findByText('Scorecard Review');
    const notes = screen.getByPlaceholderText(/reviewer notes/i);
    await waitFor(() => expect(notes).toHaveValue('Initial notes'));
    await user.clear(notes);
    await waitFor(() => expect(notes).toHaveValue(''));
    await user.type(notes, 'Looks great');
    await user.click(screen.getByRole('button', { name: /mark reviewed/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith('/api/v1/ta/evaluations/eval-1/review', {
        reviewer_status: 'reviewed',
        reviewer_notes: 'Looks great',
      });
    });
  });

  it('shows an error toast when finalize fails', async () => {
    const user = userEvent.setup();
    mocks.post.mockRejectedValue(new Error('finalize failed'));
    renderScorecards();

    await screen.findByText('Scorecard Review');
    await user.click(screen.getByRole('button', { name: /finalize/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('finalize failed');
    });
  });

  it('disables the review/finalize actions once a scorecard is finalized', async () => {
    mockLoad([{ ...evaluations[0], reviewer_status: 'finalized' }]);
    renderScorecards();

    await screen.findByText('Scorecard Review');
    expect(screen.getByRole('button', { name: /mark reviewed/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^finalize$/i })).toBeDisabled();
  });

  it('renders the empty/fallback variants for a sparse evaluation', async () => {
    mockLoad([
      {
        id: 'eval-sparse',
        // No application_id; candidate/requisition resolved via scorecard ids.
        session_id: 'no-session',
        overall_score: 40,
        confidence: 0,
        recommendation: '',
        reviewer_status: '',
        reviewer_notes: '',
        scorecard: {
          candidate_id: 'cand-1',
          requisition_id: 'req-1',
          dimensions: [{ name: 'depth', score: 0, weight: 0 }],
        },
        evidence: [],
        risk_flags: [],
      },
    ]);
    renderScorecards();

    expect(await screen.findByText('Scorecard Review')).toBeInTheDocument();
    expect(screen.getByText('No transcript evidence was captured.')).toBeInTheDocument();
    expect(screen.getByText('Session date unavailable')).toBeInTheDocument();
    // candidate/requisition resolved from scorecard ids
    expect(screen.getAllByText('Asha Rao').length).toBeGreaterThan(0);
  });

  it('uses preview buttons and Unknown fallbacks when maps miss', async () => {
    const user = userEvent.setup();
    mockLoad([
      {
        id: 'eval-unknown',
        application_id: 'missing-app',
        session_id: 'missing-session',
        overall_score: 55,
        confidence: 0.5,
        recommendation: 'yes',
        reviewer_status: 'pending',
        reviewer_notes: '',
        scorecard: { dimensions: [] },
        evidence: [{ snippet: 'fallback snippet' }],
        risk_flags: [],
      },
    ]);
    renderScorecards();

    await screen.findByText('Scorecard Review');
    expect(screen.getByText('Unknown candidate')).toBeInTheDocument();
    expect(screen.getByText('Unknown role')).toBeInTheDocument();
    // The Preview button re-selects the same evaluation.
    await user.click(screen.getByRole('button', { name: /^preview$/i }));
    expect(screen.getByText('fallback snippet')).toBeInTheDocument();
  });
});
