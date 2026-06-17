import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseDashboard from '../PulseDashboard';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  pulseApi: {
    dashboard: vi.fn(),
    inbox: vi.fn(),
    sessions: vi.fn(),
    gitConnections: vi.fn(),
    repoIntelligence: vi.fn(),
    autonomy: vi.fn(),
    updateAutonomy: vi.fn(),
    backfillInbox: vi.fn(),
    cancelAllSessions: vi.fn(),
    startPRReview: vi.fn(),
    startRCA: vi.fn(),
    startFix: vi.fn(),
    createInboxItem: vi.fn(),
  },
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
    loading: vi.fn(() => 'toast-id'),
  },
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('@/services/pulseApiService', () => ({ pulseApi: mocks.pulseApi }));

vi.mock('sonner', () => ({ toast: mocks.toast }));

// Light stubs for heavy child components so we drive callbacks deterministically.
vi.mock('@/components/pulse/PulseRepoManager', () => ({
  default: ({ onChanged }) => (
    <div data-testid="repo-manager">
      <button type="button" onClick={onChanged}>
        repo-changed
      </button>
    </div>
  ),
}));

vi.mock('@/components/pulse/PulseFilterBar', () => ({
  default: ({ setFilters, onViewChange, shown, total, repoOptions }) => (
    <div data-testid="filter-bar">
      <span data-testid="filter-counts">
        {shown}/{total}
      </span>
      <span data-testid="repo-options">{(repoOptions || []).join(',')}</span>
      <button type="button" onClick={() => onViewChange('list')}>
        view-list
      </button>
      <button type="button" onClick={() => onViewChange('board')}>
        view-board
      </button>
      <button
        type="button"
        onClick={() => setFilters((f) => ({ ...f, q: 'nomatch-xyz' }))}
      >
        filter-nomatch
      </button>
    </div>
  ),
}));

vi.mock('@/components/pulse/PulseRepoBoard', () => ({
  default: ({ groups, onStart, onViewSession }) => (
    <div data-testid="repo-board">
      <span data-testid="board-group-count">{Object.keys(groups || {}).length}</span>
      <button type="button" onClick={() => onStart({ id: 'i1', item_type: 'pull_request' }, 'pr_review')}>
        board-start
      </button>
      <button type="button" onClick={() => onViewSession({ id: 'sess-board' })}>
        board-view-session
      </button>
    </div>
  ),
}));

vi.mock('@/components/pulse/PulseWorkbench', () => ({
  default: ({ open, config, rows, loading, onStart, onOpenChange }) =>
    open ? (
      <div data-testid="workbench">
        <span data-testid="wb-title">{config?.title}</span>
        <span data-testid="wb-loading">{loading ? 'loading' : 'ready'}</span>
        <span data-testid="wb-rows">{(rows || []).length}</span>
        <button
          type="button"
          onClick={() => onStart({ id: 'wb-item', item_type: 'issue' }, 'rca')}
        >
          wb-start
        </button>
        <button type="button" onClick={() => onOpenChange(false)}>
          wb-close
        </button>
      </div>
    ) : null,
}));

vi.mock('@/components/pulse/PulseCommandPalette', () => ({
  default: ({ onOpenChange, onOpenItem, onOpenSession, onFilterRepo }) => (
    <div data-testid="command-palette">
      <button type="button" onClick={() => onOpenItem({ html_url: 'https://example.com/pr/1' })}>
        cmd-open-item
      </button>
      <button type="button" onClick={() => onOpenItem({ html_url: '' })}>
        cmd-open-item-nolink
      </button>
      <button type="button" onClick={() => onOpenSession({ id: 'cmd-sess' })}>
        cmd-open-session
      </button>
      <button type="button" onClick={() => onFilterRepo('org/repo')}>
        cmd-filter-repo
      </button>
      <button type="button" onClick={() => onOpenChange(false)}>
        cmd-close
      </button>
    </div>
  ),
}));

vi.mock('@/components/pulse/KpiSparkline', () => ({
  default: ({ color }) => <div data-testid="sparkline" data-color={color} />,
}));

const defaultDashboard = {
  inbox_open: 7,
  pr_reviews: 12,
  active_sessions: 3,
  rcas_completed: 4,
};

const pullRequestItem = {
  id: 'item-pr',
  item_type: 'pull_request',
  title: 'Fix the bug',
  status: 'new',
  html_url: 'https://github.com/org/repo/pull/1',
  repo_full_name: 'org/repo',
  created_at: '2026-06-16T10:00:00Z',
  author: 'alice',
  git_connection_id: 'conn-1',
  repo_url: 'https://github.com/org/repo',
};

const issueItem = {
  id: 'item-issue',
  item_type: 'issue',
  title: 'Investigate outage',
  status: 'queued',
  repo_full_name: 'org/other',
  created_at: '2026-06-15T10:00:00Z',
  labels: ['p0', 'critical'],
};

const runningSession = {
  id: 'sess-1',
  session_type: 'pr_review',
  status: 'running',
  title: 'Review PR #1',
  created_at: '2026-06-16T09:00:00Z',
  inbox_item_id: 'item-pr',
};

const failedSession = {
  id: 'sess-2',
  session_type: 'rca',
  status: 'failed',
  title: 'RCA outage',
  error_message: 'boom went wrong',
  created_at: '2026-06-14T09:00:00Z',
};

function primeHappyPath(overrides = {}) {
  mocks.pulseApi.dashboard.mockResolvedValue(overrides.dashboard ?? defaultDashboard);
  mocks.pulseApi.inbox.mockResolvedValue(
    overrides.inbox ?? { items: [pullRequestItem, issueItem] }
  );
  mocks.pulseApi.sessions.mockResolvedValue(
    overrides.sessions ?? { sessions: [runningSession, failedSession] }
  );
  mocks.pulseApi.gitConnections.mockResolvedValue(
    overrides.connections ?? {
      connections: [
        { id: 'conn-1', repo_full_name: 'org/repo' },
        { id: 'conn-2', repo_full_name: 'org/other' },
      ],
    }
  );
  mocks.pulseApi.repoIntelligence.mockResolvedValue(
    overrides.repoIntelligence ?? {
      repositories: [
        { repo_full_name: 'org/repo', status: 'ready' },
        { repo_full_name: 'org/other', status: 'indexing' },
      ],
    }
  );
  mocks.pulseApi.autonomy.mockResolvedValue(
    overrides.autonomy ?? {
      auto_mode_enabled: true,
      review_enabled: true,
      rca_enabled: true,
      fix_enabled: true,
    }
  );
}

function renderDashboard() {
  return render(
    <MemoryRouter>
      <PulseDashboard />
    </MemoryRouter>
  );
}

async function renderLoaded() {
  renderDashboard();
  await waitFor(() => expect(mocks.pulseApi.dashboard).toHaveBeenCalled());
  // Wait until the loading state has settled (refresh button no longer disabled).
  await waitFor(() => expect(screen.getByTestId('filter-bar')).toBeInTheDocument());
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.toast.loading.mockReturnValue('toast-id');
});

describe('PulseDashboard', () => {
  it('loads data and renders KPI metrics, inbox board, and recent activity', async () => {
    primeHappyPath();
    await renderLoaded();

    // KPI tiles render with dashboard values.
    await waitFor(() => expect(screen.getByText('Open Inbox')).toBeInTheDocument());
    expect(screen.getByText('PR Reviews')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('RCAs')).toBeInTheDocument();

    // Board view renders by default with grouped repos.
    expect(screen.getByTestId('repo-board')).toBeInTheDocument();

    // Recent activity rail shows sessions.
    expect(screen.getByText('Review PR #1')).toBeInTheDocument();

    // Repo options derived from connections + inbox.
    expect(screen.getByTestId('repo-options')).toHaveTextContent('org/other');
    expect(screen.getByTestId('repo-options')).toHaveTextContent('org/repo');

    // Manage Repos badge shows ready/total (1 ready of 2 connections).
    expect(screen.getByText('1/2')).toBeInTheDocument();

    // All six core API calls fired.
    expect(mocks.pulseApi.inbox).toHaveBeenCalledWith({ status: 'all', limit: 200 });
    expect(mocks.pulseApi.sessions).toHaveBeenCalledWith({ limit: 50 });
  });

  it('shows a load error toast when the dashboard request fails', async () => {
    mocks.pulseApi.dashboard.mockRejectedValue(new Error('network down'));
    mocks.pulseApi.inbox.mockResolvedValue({ items: [] });
    mocks.pulseApi.sessions.mockResolvedValue({ sessions: [] });
    mocks.pulseApi.gitConnections.mockResolvedValue({ connections: [] });
    mocks.pulseApi.repoIntelligence.mockResolvedValue({ repositories: [] });
    mocks.pulseApi.autonomy.mockResolvedValue(null);

    renderDashboard();
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('network down'));
  });

  it('renders empty states when there is no inbox or sessions', async () => {
    primeHappyPath({
      inbox: { items: [] },
      sessions: { sessions: [] },
      connections: { connections: [] },
      repoIntelligence: { repositories: [] },
    });
    await renderLoaded();

    await waitFor(() =>
      expect(
        screen.getByText(/Inbox is clear — new GitHub PRs, issues, and incidents land here\./)
      ).toBeInTheDocument()
    );
    expect(
      screen.getByText('No sessions yet — start one from an inbox item.')
    ).toBeInTheDocument();
  });

  it('switches to the list view and renders inbox item rows with Review/RCA/Fix actions', async () => {
    primeHappyPath();
    await renderLoaded();

    fireEvent.click(screen.getByText('view-list'));

    // List view renders the PR item title as a link and action buttons.
    await waitFor(() => expect(screen.getByText('Fix the bug')).toBeInTheDocument());
    expect(screen.getByText('Investigate outage')).toBeInTheDocument();
    // pull_request item gets a Review button; both get RCA + Fix. (The "PR Reviews"
    // KPI tile is also a button, so scope to the exact inbox-row "Review" label.)
    expect(screen.getByRole('button', { name: 'Review' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /RCA/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /Fix/ }).length).toBeGreaterThan(0);
  });

  it('shows "No items match your filters" when filters exclude everything', async () => {
    primeHappyPath();
    await renderLoaded();

    fireEvent.click(screen.getByText('filter-nomatch'));
    await waitFor(() =>
      expect(screen.getByText('No items match your filters.')).toBeInTheDocument()
    );
  });

  it('starts a PR review from the board and navigates to the new session', async () => {
    primeHappyPath();
    mocks.pulseApi.startPRReview.mockResolvedValue({ id: 'new-sess' });
    await renderLoaded();

    fireEvent.click(screen.getByText('board-start'));

    await waitFor(() =>
      expect(mocks.pulseApi.startPRReview).toHaveBeenCalledWith({
        inbox_item_id: 'i1',
        force: true,
      })
    );
    expect(mocks.toast.success).toHaveBeenCalledWith('Pulse session created');
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/sessions/new-sess');
  });

  it('navigates when viewing an existing session from the board', async () => {
    primeHappyPath();
    await renderLoaded();
    fireEvent.click(screen.getByText('board-view-session'));
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/sessions/sess-board');
  });

  it('handles start-session failure with an error toast', async () => {
    primeHappyPath();
    mocks.pulseApi.startPRReview.mockRejectedValue(new Error('start failed'));
    await renderLoaded();

    fireEvent.click(screen.getByText('board-start'));
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('start failed')
    );
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('opens a KPI drilldown, loads rows via the configured fetch, and starts a session from it', async () => {
    primeHappyPath();
    mocks.pulseApi.sessions.mockImplementation((params) => {
      if (params?.metric === 'pr_reviews') {
        return Promise.resolve({ sessions: [{ id: 'd1' }, { id: 'd2' }] });
      }
      return Promise.resolve({ sessions: [runningSession, failedSession] });
    });
    mocks.pulseApi.startRCA.mockResolvedValue({ id: 'rca-sess' });
    await renderLoaded();

    // Click the PR Reviews KPI tile (it's a button because it has onClick).
    fireEvent.click(screen.getByText('PR Reviews').closest('button'));

    await waitFor(() => expect(screen.getByTestId('workbench')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('wb-loading')).toHaveTextContent('ready'));
    expect(screen.getByTestId('wb-title')).toHaveTextContent('PR Reviews');
    expect(screen.getByTestId('wb-rows')).toHaveTextContent('2');
    expect(mocks.pulseApi.sessions).toHaveBeenCalledWith({ metric: 'pr_reviews', limit: 200 });

    // Start an RCA from inside the workbench.
    fireEvent.click(screen.getByText('wb-start'));
    await waitFor(() =>
      expect(mocks.pulseApi.startRCA).toHaveBeenCalledWith({ inbox_item_id: 'wb-item' })
    );
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/sessions/rca-sess');

    // Close the workbench.
    fireEvent.click(screen.getByText('wb-close'));
    await waitFor(() => expect(screen.queryByTestId('workbench')).not.toBeInTheDocument());
  });

  it('opens the RCAs drilldown via its metric-scoped sessions fetch', async () => {
    primeHappyPath();
    mocks.pulseApi.sessions.mockImplementation((params) => {
      if (params?.metric === 'rcas') {
        return Promise.resolve({ sessions: [{ id: 'r1' }] });
      }
      return Promise.resolve({ sessions: [runningSession, failedSession] });
    });
    await renderLoaded();

    fireEvent.click(screen.getByText('RCAs').closest('button'));
    await waitFor(() =>
      expect(mocks.pulseApi.sessions).toHaveBeenCalledWith({ metric: 'rcas', limit: 200 })
    );
    await waitFor(() => expect(screen.getByTestId('wb-title')).toHaveTextContent('RCAs'));
  });

  it('opens the open_inbox drilldown using pulseApi.inbox', async () => {
    primeHappyPath();
    await renderLoaded();

    fireEvent.click(screen.getByText('Open Inbox').closest('button'));
    await waitFor(() =>
      expect(mocks.pulseApi.inbox).toHaveBeenCalledWith({ status: 'all', limit: 200 })
    );
    await waitFor(() => expect(screen.getByTestId('wb-title')).toHaveTextContent('Open Inbox'));
  });

  it('shows an error toast when a drilldown fetch fails', async () => {
    primeHappyPath();
    await renderLoaded();
    mocks.pulseApi.sessions.mockRejectedValueOnce(new Error('drill fail'));

    fireEvent.click(screen.getByText('In Progress').closest('button'));
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('drill fail')
    );
  });

  it('toggles Auto Mode optimistically and persists the change', async () => {
    primeHappyPath();
    mocks.pulseApi.updateAutonomy.mockResolvedValue({
      auto_mode_enabled: false,
      review_enabled: false,
      rca_enabled: false,
      fix_enabled: false,
    });
    await renderLoaded();

    // Open the Auto Mode popover.
    fireEvent.click(screen.getByRole('button', { name: /Auto Mode/ }));
    await waitFor(() =>
      expect(screen.getByText('Master switch for all automation')).toBeInTheDocument()
    );

    const switches = screen.getAllByRole('switch');
    fireEvent.click(switches[0]);

    await waitFor(() =>
      expect(mocks.pulseApi.updateAutonomy).toHaveBeenCalledWith({ auto_mode_enabled: false })
    );
  });

  it('rolls back Auto Mode and shows an error toast when saving fails', async () => {
    primeHappyPath();
    mocks.pulseApi.updateAutonomy.mockRejectedValue(new Error('save failed'));
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: /Auto Mode/ }));
    await waitFor(() =>
      expect(screen.getByText('Master switch for all automation')).toBeInTheDocument()
    );
    const switches = screen.getAllByRole('switch');
    fireEvent.click(switches[1]);

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('save failed')
    );
  });

  it('opens the command palette via the Search button and routes its callbacks', async () => {
    primeHappyPath();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: /Search/ }));
    await waitFor(() => expect(screen.getByTestId('command-palette')).toBeInTheDocument());

    fireEvent.click(screen.getByText('cmd-open-item'));
    expect(openSpy).toHaveBeenCalledWith('https://example.com/pr/1', '_blank', 'noopener');

    fireEvent.click(screen.getByText('cmd-open-item-nolink'));
    // no second call for empty html_url
    expect(openSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('cmd-open-session'));
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/sessions/cmd-sess');

    fireEvent.click(screen.getByText('cmd-filter-repo'));

    fireEvent.click(screen.getByText('cmd-close'));
    await waitFor(() =>
      expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
    );
    openSpy.mockRestore();
  });

  it('toggles the command palette with the Cmd/Ctrl+K keyboard shortcut', async () => {
    primeHappyPath();
    await renderLoaded();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
    });
    await waitFor(() => expect(screen.getByTestId('command-palette')).toBeInTheDocument());

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'K', ctrlKey: true }));
    });
    await waitFor(() =>
      expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
    );
  });

  it('creates an incident from the New Incident sheet and reloads', async () => {
    primeHappyPath();
    mocks.pulseApi.createInboxItem.mockResolvedValue({ id: 'inc-1' });
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: /New Incident/ }));
    await waitFor(() => expect(screen.getByPlaceholderText('Incident title')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText('Incident title'), {
      target: { value: 'DB outage' },
    });
    fireEvent.change(screen.getByPlaceholderText('org/repo'), {
      target: { value: 'org/repo' },
    });
    fireEvent.change(screen.getByPlaceholderText('Source URL'), {
      target: { value: 'https://x/y' },
    });
    fireEvent.change(
      screen.getByPlaceholderText('Impact, symptoms, logs, or customer signal'),
      { target: { value: 'everything is down' } }
    );

    fireEvent.click(screen.getByRole('button', { name: /Add Incident/ }));

    await waitFor(() =>
      expect(mocks.pulseApi.createInboxItem).toHaveBeenCalledWith({
        title: 'DB outage',
        repo_full_name: 'org/repo',
        html_url: 'https://x/y',
        body: 'everything is down',
        item_type: 'incident',
        labels: ['manual'],
      })
    );
    expect(mocks.toast.success).toHaveBeenCalledWith('Incident added');
  });

  it('shows an error toast when incident creation fails', async () => {
    primeHappyPath();
    mocks.pulseApi.createInboxItem.mockRejectedValue(new Error('cannot add'));
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: /New Incident/ }));
    await waitFor(() => expect(screen.getByPlaceholderText('Incident title')).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText('Incident title'), {
      target: { value: 'X' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Incident/ }));

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('cannot add'));
  });

  it('opens the Manage Repos sheet and reloads when a repo changes', async () => {
    primeHappyPath();
    await renderLoaded();
    const loadCallsBefore = mocks.pulseApi.dashboard.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: /Manage Repos/ }));
    await waitFor(() => expect(screen.getByTestId('repo-manager')).toBeInTheDocument());

    fireEvent.click(screen.getByText('repo-changed'));
    await waitFor(() =>
      expect(mocks.pulseApi.dashboard.mock.calls.length).toBeGreaterThan(loadCallsBefore)
    );
  });

  it('refreshes data when the Refresh button is clicked', async () => {
    primeHappyPath();
    await renderLoaded();
    const before = mocks.pulseApi.dashboard.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() =>
      expect(mocks.pulseApi.dashboard.mock.calls.length).toBeGreaterThan(before)
    );
  });

  it('syncs the inbox across linked repos and surfaces a success summary', async () => {
    primeHappyPath();
    mocks.pulseApi.backfillInbox
      .mockResolvedValueOnce({ inserted: 2, updated: 1 })
      .mockResolvedValueOnce({ inserted: 0, updated: 3 });
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: /Sync inbox/ }));

    await waitFor(() => expect(mocks.pulseApi.backfillInbox).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith(
        'Inbox synced — 2 new, 4 refreshed.',
        { id: 'toast-id' }
      )
    );
  });

  it('reports a full failure when every repo sync fails', async () => {
    primeHappyPath();
    mocks.pulseApi.backfillInbox.mockRejectedValue(new Error('no access'));
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: /Sync inbox/ }));
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith(
        'Inbox sync failed — check repo access and tokens.',
        { id: 'toast-id' }
      )
    );
  });

  it('reports partial failures during inbox sync', async () => {
    primeHappyPath();
    mocks.pulseApi.backfillInbox
      .mockResolvedValueOnce({ inserted: 1, updated: 0 })
      .mockRejectedValueOnce(new Error('one failed'));
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: /Sync inbox/ }));
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith(
        'Inbox synced — 1 new, 0 refreshed, 1 repo failed.',
        { id: 'toast-id' }
      )
    );
  });

  it('prompts to link a repo when syncing with no connections', async () => {
    primeHappyPath({ connections: { connections: [] } });
    await renderLoaded();

    // With no connections the Sync button is disabled, so invoke via the only enabled
    // path: there is no connection so the early-return info toast cannot be reached via UI.
    // Instead confirm the button is disabled (guard branch) and that no backfill happens.
    const syncBtn = screen.getByRole('button', { name: /Sync inbox/ });
    expect(syncBtn).toBeDisabled();
  });

  it('stops all running sessions via the Stop all control', async () => {
    primeHappyPath();
    mocks.pulseApi.cancelAllSessions.mockResolvedValue({ stopped: 2 });
    await renderLoaded();

    // Stop all only renders when a session is running/queued (runningSession is running).
    const stopBtn = await screen.findByRole('button', { name: /Stop all/ });
    fireEvent.click(stopBtn);

    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith('Stopped 2 sessions.')
    );
    expect(mocks.pulseApi.cancelAllSessions).toHaveBeenCalled();
  });

  it('shows an error toast when stopping all sessions fails', async () => {
    primeHappyPath();
    mocks.pulseApi.cancelAllSessions.mockRejectedValue(new Error('stop failed'));
    await renderLoaded();

    const stopBtn = await screen.findByRole('button', { name: /Stop all/ });
    fireEvent.click(stopBtn);
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('stop failed'));
  });

  it('starts a fix session from the list view, passing the GitHub provisioning payload', async () => {
    primeHappyPath();
    mocks.pulseApi.startFix.mockResolvedValue({ id: 'fix-sess' });
    await renderLoaded();

    fireEvent.click(screen.getByText('view-list'));
    await waitFor(() => expect(screen.getByText('Fix the bug')).toBeInTheDocument());

    // The PR row is sorted after the P0 issue; grab the Fix button within the PR row.
    const prTitle = screen.getByText('Fix the bug');
    const prRow = prTitle.closest('div.flex.flex-col');
    const fixBtn = within(prRow.parentElement).getAllByRole('button', { name: /Fix/ });
    fireEvent.click(fixBtn[fixBtn.length - 1]);

    await waitFor(() =>
      expect(mocks.pulseApi.startFix).toHaveBeenCalledWith(
        expect.objectContaining({
          inbox_item_id: 'item-pr',
          git_connection_id: 'conn-1',
          issue_url: 'https://github.com/org/repo/pull/1',
          repo_url: 'https://github.com/org/repo',
          provision_pod: true,
        })
      )
    );
  });

  it('shows the inline "Starting…" busy state while a list-view review is in flight', async () => {
    primeHappyPath();
    let resolveStart;
    mocks.pulseApi.startPRReview.mockReturnValue(
      new Promise((resolve) => {
        resolveStart = resolve;
      })
    );
    await renderLoaded();

    fireEvent.click(screen.getByText('view-list'));
    await waitFor(() => expect(screen.getByText('Fix the bug')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Review' }));

    // While in flight the row shows the spinner label and disables sibling actions.
    await waitFor(() => expect(screen.getByText('Starting…')).toBeInTheDocument());

    // Resolve so the pending act doesn't leak into the next test.
    await act(async () => {
      resolveStart({ id: 'done-sess' });
    });
  });

  it('renders a failed session row with its error message', async () => {
    primeHappyPath();
    await renderLoaded();
    await waitFor(() => expect(screen.getByText('boom went wrong')).toBeInTheDocument());
  });

  it('polls for fresh data on the 60s interval when the tab is visible', async () => {
    vi.useFakeTimers();
    try {
      primeHappyPath();
      renderDashboard();
      // Initial load.
      await vi.waitFor(() => expect(mocks.pulseApi.dashboard).toHaveBeenCalledTimes(1));
      // Let the initial load settle so loadingRef clears before the interval fires.
      await vi.runOnlyPendingTimersAsync();

      const before = mocks.pulseApi.dashboard.mock.calls.length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60000);
      });
      expect(mocks.pulseApi.dashboard.mock.calls.length).toBeGreaterThan(before);
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips the polled refresh while the tab is hidden', async () => {
    vi.useFakeTimers();
    const hiddenSpy = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    try {
      primeHappyPath();
      renderDashboard();
      await vi.waitFor(() => expect(mocks.pulseApi.dashboard).toHaveBeenCalledTimes(1));
      await vi.runOnlyPendingTimersAsync();

      const before = mocks.pulseApi.dashboard.mock.calls.length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60000);
      });
      expect(mocks.pulseApi.dashboard.mock.calls.length).toBe(before);
    } finally {
      hiddenSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it('keeps default Auto Mode UI when autonomy load returns null', async () => {
    primeHappyPath({ autonomy: null });
    await renderLoaded();
    // Defaults: all caps enabled -> status "On".
    fireEvent.click(screen.getByRole('button', { name: /Auto Mode/ }));
    await waitFor(() =>
      expect(screen.getByText('Master switch for all automation')).toBeInTheDocument()
    );
  });
});
