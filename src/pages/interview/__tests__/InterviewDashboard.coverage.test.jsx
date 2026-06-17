import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

const DASHBOARD_URL = '/api/v1/ta/dashboard';
const SYNC_URL = '/api/v1/ta/ats/mynexthire/sync';

const FULL_DASHBOARD = {
  requisitions: 12,
  candidates: 30,
  applications: 18,
  sessions: 7,
  pending_scorecards: 4,
  finalized: 9,
  dimensions: {
    source_mix: {
      requisitions: { mynexthire: 8, manual: 4 },
      candidates: { mynexthire: 20, manual: 10 },
      applications: { mynexthire: 12, manual: 6 },
    },
    applications_by_stage: {
      ready_for_interview: 5,
      screening: 3,
      offer: 2,
    },
    sessions_by_status: {
      scheduled: 4,
      completed: 3,
    },
    sessions_by_consent: {
      granted: 6,
      pending: 1,
    },
    mynexthire: {
      configured: true,
      blocked_reason: 'Should not appear when configured',
      connector: {
        auth_type: 'oauth_token',
        settings: { config_source: 'manual_config' },
      },
      current_counts: {
        requisitions: 8,
        candidates: 20,
        applications: 12,
      },
      latest_sync: {
        status: 'success',
        started_at: '2026-01-15T10:30:00Z',
        applications_imported: 11,
      },
    },
    recent_mynexthire_applications: [
      {
        id: 'app-1',
        candidate_name: 'Alice Smith',
        candidate_email: 'alice@example.com',
        requisition_title: 'Frontend Engineer',
        stage: 'ready_for_interview',
        external_id: 'MNH-1',
        updated_at: '2026-01-14T08:00:00Z',
      },
      {
        id: 'app-2',
        candidate_name: '',
        candidate_email: 'noname@example.com',
        requisition_title: '',
        stage: '',
        status: 'pending',
        external_id: '',
        updated_at: null,
      },
    ],
  },
};

function setupDashboard(payload) {
  mocks.get.mockImplementation((url) => {
    if (url === DASHBOARD_URL) {
      return Promise.resolve({ data: payload });
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

function renderDashboard() {
  return render(
    <MemoryRouter>
      <InterviewDashboard />
    </MemoryRouter>
  );
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.post.mockReset();
  mocks.toastError.mockReset();
  mocks.toastSuccess.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('InterviewDashboard', () => {
  it('shows a loading spinner before the dashboard resolves', async () => {
    let resolve;
    mocks.get.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      })
    );

    const { container } = renderDashboard();

    expect(container.querySelector('.animate-spin')).toBeTruthy();
    expect(screen.queryByText('Talent Assurance')).toBeNull();

    resolve({ data: FULL_DASHBOARD });
    await screen.findByText('Talent Assurance');
  });

  it('renders the full dashboard with metrics, source mix, distributions and imports', async () => {
    setupDashboard(FULL_DASHBOARD);
    renderDashboard();

    await screen.findByText('Talent Assurance');

    expect(screen.getByText('All Requisitions')).toBeInTheDocument();
    expect(screen.getByText('All Candidates')).toBeInTheDocument();
    expect(screen.getAllByText('Applications').length).toBeGreaterThan(0);
    expect(screen.getByText('Sessions')).toBeInTheDocument();
    expect(screen.getByText('Pending Scorecards')).toBeInTheDocument();

    expect(screen.getByText('8 from MNH')).toBeInTheDocument();
    expect(screen.getByText('20 from MNH')).toBeInTheDocument();
    expect(screen.getByText('5 ready')).toBeInTheDocument();
    expect(screen.getByText('4 scheduled')).toBeInTheDocument();
    expect(screen.getByText('9 finalized')).toBeInTheDocument();

    expect(screen.getByText('Ready to sync')).toBeInTheDocument();
    expect(screen.getByText('Manual Config')).toBeInTheDocument();
    expect(screen.getByText('Oauth Token')).toBeInTheDocument();
    expect(screen.queryByText('Should not appear when configured')).toBeNull();

    expect(screen.getByText('Application Stages')).toBeInTheDocument();
    expect(screen.getByText('Session Consent')).toBeInTheDocument();
    expect(screen.getByText('Session Status')).toBeInTheDocument();
    // Appears in the Application Stages list and as a stage pill in recent imports.
    expect(screen.getAllByText('Ready For Interview').length).toBeGreaterThanOrEqual(1);

    expect(screen.getByText('Source Mix')).toBeInTheDocument();
    expect(screen.getByText('8 MNH / 4 manual')).toBeInTheDocument();

    expect(screen.getByText('Alice Smith')).toBeInTheDocument();
    expect(screen.getByText('Unknown candidate')).toBeInTheDocument();
    expect(screen.getByText('Unknown requisition')).toBeInTheDocument();
  });

  it('renders empty states when dimensions are missing (server returns bare data)', async () => {
    setupDashboard({ requisitions: 0, candidates: 0 });
    renderDashboard();

    await screen.findByText('Talent Assurance');

    expect(screen.getByText('Needs App Connect')).toBeInTheDocument();

    expect(screen.getByText('No applications loaded.')).toBeInTheDocument();
    expect(screen.getByText('No interview sessions loaded.')).toBeInTheDocument();
    expect(screen.getByText('No session activity yet.')).toBeInTheDocument();

    expect(
      screen.getByText(/No MyNextHire applications are loaded yet/i)
    ).toBeInTheDocument();

    expect(screen.getByText('Not run')).toBeInTheDocument();
  });

  it('shows the blocked_reason banner and default connector labels when not configured', async () => {
    setupDashboard({
      requisitions: 1,
      dimensions: {
        mynexthire: {
          configured: false,
          blocked_reason: 'Connector credentials missing',
          current_counts: {},
          latest_sync: {},
        },
      },
    });
    renderDashboard();

    await screen.findByText('Talent Assurance');

    expect(screen.getByText('Connector credentials missing')).toBeInTheDocument();
    // 'App Connect' appears both as the formatLabel'd config_source pill and the link button.
    expect(screen.getAllByText('App Connect').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Client Headers')).toBeInTheDocument();
  });

  it('handles dashboard load failure by showing an error toast and empty dashboard', async () => {
    mocks.get.mockRejectedValue({
      response: { data: { message: 'boom from server' } },
    });
    renderDashboard();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('boom from server');
    });
    await screen.findByText('Talent Assurance');
    expect(screen.getByText('Needs App Connect')).toBeInTheDocument();
  });

  it('uses the fallback message when the error has no useful body', async () => {
    mocks.get.mockRejectedValue({});
    renderDashboard();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load dashboard');
    });
  });

  it('refreshes when the Refresh button is clicked', async () => {
    setupDashboard(FULL_DASHBOARD);
    renderDashboard();

    await screen.findByText('Talent Assurance');
    expect(mocks.get).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledTimes(2);
    });
  });

  it('runs a preview sync (dry run) and shows the preview result summary', async () => {
    setupDashboard(FULL_DASHBOARD);
    mocks.post.mockResolvedValue({
      data: {
        dry_run: true,
        records_read: 50,
        applications_imported: 12,
        candidates_imported: 10,
        requisitions_imported: 5,
      },
    });
    renderDashboard();

    await screen.findByText('Talent Assurance');

    fireEvent.click(screen.getByRole('button', { name: /Preview Sync/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(SYNC_URL, { dry_run: true });
    });
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        'MyNextHire preview completed'
      );
    });
    expect(await screen.findByText('Preview completed')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledTimes(2);
  });

  it('runs a real sync and shows the sync result summary', async () => {
    setupDashboard(FULL_DASHBOARD);
    mocks.post.mockResolvedValue({
      data: {
        dry_run: false,
        records_read: 100,
        applications_imported: 20,
        candidates_imported: 18,
        requisitions_imported: 9,
      },
    });
    renderDashboard();

    await screen.findByText('Talent Assurance');

    fireEvent.click(screen.getByRole('button', { name: /Sync MNH Data/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(SYNC_URL, {});
    });
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        'MyNextHire sync completed'
      );
    });
    expect(await screen.findByText('Sync completed')).toBeInTheDocument();
  });

  it('shows an error toast when sync fails', async () => {
    setupDashboard(FULL_DASHBOARD);
    mocks.post.mockRejectedValue({
      response: { data: { error: 'sync exploded' } },
    });
    renderDashboard();

    await screen.findByText('Talent Assurance');

    fireEvent.click(screen.getByRole('button', { name: /Sync MNH Data/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('sync exploded');
    });
    expect(screen.queryByText('Sync completed')).toBeNull();
  });

  it('shows the preview-specific fallback error message on preview failure', async () => {
    setupDashboard(FULL_DASHBOARD);
    mocks.post.mockRejectedValue(new Error('network down'));
    renderDashboard();

    await screen.findByText('Talent Assurance');

    fireEvent.click(screen.getByRole('button', { name: /Preview Sync/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('network down');
    });
  });

  it('disables the sync buttons when MyNextHire is not configured', async () => {
    setupDashboard({ requisitions: 0 });
    renderDashboard();

    await screen.findByText('Talent Assurance');

    expect(screen.getByRole('button', { name: /Preview Sync/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Sync MNH Data/i })).toBeDisabled();
  });

  it('links metric cards to their interview routes', async () => {
    setupDashboard(FULL_DASHBOARD);
    renderDashboard();

    await screen.findByText('Talent Assurance');

    const reqLink = screen.getByText('All Requisitions').closest('a');
    expect(reqLink).toHaveAttribute('href', '/interview/requisitions');

    const appLink = screen.getAllByText('Applications')[0].closest('a');
    expect(appLink).toHaveAttribute('href', '/interview/applications');
  });

  it('formats the recent import dates and renders the second row fallbacks', async () => {
    setupDashboard(FULL_DASHBOARD);
    renderDashboard();

    await screen.findByText('Talent Assurance');

    const table = screen.getByRole('table');
    expect(within(table).getByText('Not yet')).toBeInTheDocument();
    expect(within(table).getByText('-')).toBeInTheDocument();
    expect(within(table).getByText('Pending')).toBeInTheDocument();
  });
});
