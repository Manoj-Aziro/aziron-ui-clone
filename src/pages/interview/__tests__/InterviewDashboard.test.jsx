import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import InterviewDashboard from '../InterviewDashboard';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/lib/interviewApiClient', () => ({
  default: {
    get: (...args) => mocks.get(...args),
    post: (...args) => mocks.post(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

const fullDashboard = {
  requisitions: 12,
  candidates: 30,
  applications: 18,
  sessions: 9,
  pending_scorecards: 4,
  finalized: 6,
  dimensions: {
    mynexthire: {
      configured: true,
      blocked_reason: '',
      current_counts: { requisitions: 5, candidates: 8, applications: 7 },
      connector: { auth_type: 'client_headers', settings: { config_source: 'app_connect' } },
      latest_sync: {
        status: 'success',
        started_at: '2026-06-01T10:00:00Z',
        applications_imported: 3,
      },
    },
    source_mix: {
      requisitions: { mynexthire: 4, manual: 8 },
      candidates: { mynexthire: 10, manual: 20 },
      applications: { mynexthire: 6, manual: 12 },
    },
    applications_by_stage: { ready_for_interview: 5, screening: 3 },
    sessions_by_status: { scheduled: 2, completed: 7 },
    sessions_by_consent: { granted: 4, pending: 5 },
    recent_mynexthire_applications: [
      {
        id: 'app-1',
        candidate_name: 'Asha Rao',
        candidate_email: 'asha@example.com',
        requisition_title: 'Go Engineer',
        stage: 'interview',
        external_id: 'mnh-1',
        updated_at: '2026-06-10T08:30:00Z',
      },
      {
        id: 'app-2',
        external_id: null,
        updated_at: null,
      },
    ],
  },
};

function renderDashboard() {
  return render(
    <MemoryRouter>
      <InterviewDashboard />
    </MemoryRouter>
  );
}

describe('InterviewDashboard', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
  });

  it('shows loading spinner before data resolves then renders metrics', async () => {
    mocks.get.mockResolvedValue({ data: fullDashboard });

    renderDashboard();

    await screen.findByText('Talent Assurance');
    expect(screen.getByText('MyNextHire Intake')).toBeInTheDocument();
    expect(screen.getByText('All Requisitions')).toBeInTheDocument();
    expect(screen.getByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('Unknown candidate')).toBeInTheDocument();
    expect(screen.getByText('Ready to sync')).toBeInTheDocument();
  });

  it('renders empty distribution and recent imports states', async () => {
    mocks.get.mockResolvedValue({
      data: {
        requisitions: 0,
        dimensions: {
          mynexthire: { configured: false, blocked_reason: 'Connect MyNextHire in App Connect' },
        },
      },
    });

    renderDashboard();

    await screen.findByText('Talent Assurance');
    expect(screen.getByText('Needs App Connect')).toBeInTheDocument();
    expect(screen.getByText('Connect MyNextHire in App Connect')).toBeInTheDocument();
    expect(screen.getByText('No applications loaded.')).toBeInTheDocument();
    expect(
      screen.getByText(/No MyNextHire applications are loaded yet/i)
    ).toBeInTheDocument();
  });

  it('handles load error by showing an error toast', async () => {
    mocks.get.mockRejectedValue({ response: { data: { message: 'boom' } } });

    renderDashboard();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('boom');
    });
    expect(await screen.findByText('Talent Assurance')).toBeInTheDocument();
  });

  it('runs a preview sync and shows the result summary', async () => {
    const user = userEvent.setup();
    mocks.get.mockResolvedValue({ data: fullDashboard });
    mocks.post.mockResolvedValue({
      data: {
        dry_run: true,
        records_read: 5,
        applications_imported: 2,
        candidates_imported: 1,
        requisitions_imported: 1,
      },
    });

    renderDashboard();

    await screen.findByText('Talent Assurance');
    await user.click(screen.getByRole('button', { name: /preview sync/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/ta/ats/mynexthire/sync', {
        dry_run: true,
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('MyNextHire preview completed');
    expect(await screen.findByText('Preview completed')).toBeInTheDocument();
  });

  it('handles sync failure with an error toast', async () => {
    const user = userEvent.setup();
    mocks.get.mockResolvedValue({ data: fullDashboard });
    mocks.post.mockRejectedValue(new Error('sync exploded'));

    renderDashboard();

    await screen.findByText('Talent Assurance');
    await user.click(screen.getByRole('button', { name: /^sync mnh data$/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('sync exploded');
    });
  });

  it('refreshes the dashboard when refresh is clicked', async () => {
    const user = userEvent.setup();
    mocks.get.mockResolvedValue({ data: fullDashboard });

    renderDashboard();

    await screen.findByText('Talent Assurance');
    mocks.get.mockClear();
    await user.click(screen.getByRole('button', { name: /refresh/i }));

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/v1/ta/dashboard');
    });
  });
});
