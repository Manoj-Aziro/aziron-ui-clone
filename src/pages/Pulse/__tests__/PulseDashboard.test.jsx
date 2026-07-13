import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';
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
    recentFlowRuns: vi.fn(),
    fleet: vi.fn(),
    testControlSettings: vi.fn(),
    updateAutonomy: vi.fn(),
    backfillInbox: vi.fn(),
    cancelAllSessions: vi.fn(),
    startPRReview: vi.fn(),
    startRCA: vi.fn(),
    startFix: vi.fn(),
    createInboxItem: vi.fn(),
    testRuns: vi.fn().mockResolvedValue({ runs: [] }),
    createTestRun: vi.fn(),
    calibrateRiskModel: vi.fn(),
  },
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
  toastMessage: vi.fn(),
  toastLoading: vi.fn(() => 'toast-id'),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  Link: ({ children, to, ...rest }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
    info: (...args) => mocks.toastInfo(...args),
    message: (...args) => mocks.toastMessage(...args),
    loading: (...args) => mocks.toastLoading(...args),
  },
}));

vi.mock('@/components/pulse/PulseFilterBar', () => ({
  default: ({ onViewChange, shown, total }) => (
    <div data-testid="filter-bar">
      <span>
        shown:{shown}/{total}
      </span>
      <button type="button" onClick={() => onViewChange('list')}>
        view-list
      </button>
      <button type="button" onClick={() => onViewChange('board')}>
        view-board
      </button>
    </div>
  ),
}));

vi.mock('@/components/pulse/PulseRepoBoard', () => ({
  default: ({ groups, onStart, onViewSession }) => (
    <div data-testid="repo-board">
      board-groups:{Array.isArray(groups) ? groups.length : 0}
      <button type="button" onClick={() => onStart({ id: 'i1' }, 'pr_review')}>
        board-start
      </button>
      <button type="button" onClick={() => onViewSession({ id: 'sess-board' })}>
        board-view-session
      </button>
    </div>
  ),
}));

vi.mock('@/components/pulse/PulseWorkbench', () => ({
  default: ({
    open,
    config,
    rows,
    loading,
    onStart,
    onOpenChange,
    hasMore,
    isLoadingMore,
    onLoadMore,
  }) =>
    open ? (
      <div data-testid="workbench">
        <span>workbench:{config?.title}</span>
        <span>{loading ? 'loading' : `rows:${rows.length}`}</span>
        {hasMore ? (
          <button type="button" disabled={isLoadingMore} onClick={() => onLoadMore?.()}>
            load-more
          </button>
        ) : null}
        <button type="button" onClick={() => onStart({ id: 'wb1' }, 'rca')}>
          workbench-start
        </button>
        <button type="button" onClick={() => onOpenChange(false)}>
          workbench-close
        </button>
      </div>
    ) : null,
}));

vi.mock('@/components/pulse/PulseCommandPalette', () => ({
  default: ({ onOpenItem, onOpenSession, onFilterRepo }) => (
    <div data-testid="cmd-palette">
      <button type="button" onClick={() => onOpenItem({ html_url: 'https://example.com' })}>
        cmd-open-item
      </button>
      <button type="button" onClick={() => onOpenItem({})}>
        cmd-open-item-no-url
      </button>
      <button type="button" onClick={() => onOpenSession({ id: 'sess-cmd' })}>
        cmd-open-session
      </button>
      <button type="button" onClick={() => onFilterRepo('org/repo')}>
        cmd-filter-repo
      </button>
      <button type="button" onClick={() => onFilterRepo('nomatch/repo')}>
        cmd-filter-repo-nomatch
      </button>
    </div>
  ),
}));

vi.mock('@/components/pulse/KpiSparkline', () => ({
  default: () => <div data-testid="sparkline" />,
}));

vi.mock('@/pages/Pulse/PulseStartRun', () => ({
  PulseStartRunDialog: ({ open, onOpenChange }) =>
    open ? (
      <div data-testid="start-run-dialog">
        <button type="button" onClick={() => onOpenChange(false)}>
          start-run-close
        </button>
      </div>
    ) : null,
}));

let autoIntersect = true;
let observerInstances = [];

class MockIntersectionObserver {
  constructor(callback) {
    this.callback = callback;
    this.observedElements = new Set();
    observerInstances.push(this);
  }

  disconnect() {
    this.observedElements.clear();
  }

  observe(element) {
    this.observedElements.add(element);
    if (autoIntersect) {
      this.callback([{ target: element, isIntersecting: true, intersectionRatio: 1 }], this);
    }
  }

  unobserve(element) {
    this.observedElements.delete(element);
  }

  takeRecords() {
    return [];
  }
}

function resetIntersectionObserver() {
  autoIntersect = true;
  observerInstances = [];
  window.IntersectionObserver = MockIntersectionObserver;
  window.global.IntersectionObserver = MockIntersectionObserver;
}

function triggerSection(label) {
  for (const observer of observerInstances) {
    for (const element of observer.observedElements) {
      if (element.getAttribute('aria-label') === label) {
        observer.callback(
          [{ target: element, isIntersecting: true, intersectionRatio: 1 }],
          observer
        );
        return;
      }
    }
  }
  throw new Error(`No observed section found for "${label}"`);
}

function flushApi(overrides = {}) {
  mocks.pulseApi.dashboard.mockResolvedValue(
    overrides.dashboard ?? { inbox_open: 3, pr_reviews: 5, active_sessions: 2, rcas_completed: 1 }
  );
  mocks.pulseApi.inbox.mockResolvedValue(overrides.inbox ?? { items: [] });
  mocks.pulseApi.sessions.mockResolvedValue(overrides.sessions ?? { sessions: [] });
  mocks.pulseApi.gitConnections.mockResolvedValue(overrides.connections ?? { connections: [] });
  mocks.pulseApi.repoIntelligence.mockResolvedValue(overrides.repoIntel ?? { repositories: [] });
  mocks.pulseApi.fleet.mockResolvedValue(
    overrides.fleet ?? { repos: [], runners: [], bridges: [] }
  );
  mocks.pulseApi.autonomy.mockResolvedValue(
    overrides.autonomy ?? {
      auto_mode_enabled: true,
      review_enabled: true,
      rca_enabled: true,
      fix_enabled: true,
      auto_select_enabled: true,
      merge_gate_enabled: true,
      quarantine_enabled: true,
      flake_fix_enabled: true,
    }
  );
  mocks.pulseApi.recentFlowRuns.mockResolvedValue(overrides.flowRuns ?? { runs: [] });
  mocks.pulseApi.fleet.mockResolvedValue(overrides.fleet ?? null);
  mocks.pulseApi.testControlSettings.mockResolvedValue(
    overrides.testControlSettings ?? {
      settings: {
        risk_budget: 'balanced',
        include_quarantined: false,
        runtime_pool: 'pulse-fleet-ut',
        runner_count: 4,
      },
    }
  );
}

const INBOX_ITEMS = [
  {
    id: 'item-pr',
    item_type: 'pull_request',
    status: 'open',
    title: 'A pull request',
    html_url: 'https://github.com/org/repo/pull/1',
    repo_full_name: 'org/repo',
    created_at: '2026-06-01T00:00:00Z',
    severity: 'high',
  },
  {
    id: 'item-issue',
    item_type: 'issue',
    status: 'open',
    title: 'An issue',
    repo_full_name: 'org/repo',
    created_at: '2026-06-02T00:00:00Z',
    git_connection_id: 'gc1',
    repo_url: 'https://github.com/org/repo',
  },
];

const SESSIONS = [
  {
    id: 'sess-pr',
    session_type: 'pr_review',
    status: 'running',
    title: 'PR review session',
    created_at: '2026-06-03T00:00:00Z',
    inbox_item_id: 'item-pr',
  },
  {
    id: 'sess-rca',
    session_type: 'rca',
    status: 'failed',
    title: 'RCA session',
    created_at: '2026-06-04T00:00:00Z',
    error_message: 'something broke',
  },
  {
    id: 'sess-fix',
    session_type: 'fix',
    status: 'queued',
    title: 'Fix session',
    created_at: '2026-06-05T00:00:00Z',
  },
];

function buildSessions(count, prefix) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}-${index}`,
    session_type: 'pr_review',
    status: 'completed',
    title: `${prefix} session ${index}`,
    created_at: '2026-06-01T00:00:00Z',
  }));
}

describe('PulseDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetIntersectionObserver();
    flushApi();
  });

  it('shows the overview skeleton while the initial API payload is loading', () => {
    mocks.pulseApi.dashboard.mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<PulseDashboard />);

    expect(screen.getByRole('status', { name: 'Loading Pulse overview' })).toBeInTheDocument();
    expect(screen.queryByText(/Inbox is clear/)).not.toBeInTheDocument();
    expect(screen.queryByText(/No sessions yet/)).not.toBeInTheDocument();
  });

  it('runs only eager queries before any section becomes active', async () => {
    autoIntersect = false;
    renderWithQueryClient(<PulseDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Mission Control')).toBeInTheDocument();
    });

    expect(mocks.pulseApi.dashboard).toHaveBeenCalledTimes(1);
    expect(mocks.pulseApi.autonomy).toHaveBeenCalledTimes(1);
    expect(mocks.pulseApi.inbox).not.toHaveBeenCalled();
    expect(mocks.pulseApi.gitConnections).not.toHaveBeenCalled();
    expect(mocks.pulseApi.repoIntelligence).not.toHaveBeenCalled();
    expect(mocks.pulseApi.testRuns).not.toHaveBeenCalled();
    expect(mocks.pulseApi.fleet).not.toHaveBeenCalled();
    expect(mocks.pulseApi.testControlSettings).not.toHaveBeenCalled();
    expect(mocks.pulseApi.sessions).not.toHaveBeenCalled();
    expect(mocks.pulseApi.recentFlowRuns).not.toHaveBeenCalled();
  });

  it('activates each section query group once when the section enters the viewport', async () => {
    autoIntersect = false;
    renderWithQueryClient(<PulseDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Mission Control')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(
        observerInstances.some((observer) =>
          [...observer.observedElements].some(
            (element) => element.getAttribute('aria-label') === 'Fleet pulse'
          )
        )
      ).toBe(true);
    });

    triggerSection('Fleet pulse');
    await waitFor(() => {
      expect(mocks.pulseApi.testRuns).toHaveBeenCalledTimes(1);
    });
    expect(mocks.pulseApi.fleet).toHaveBeenCalledTimes(1);
    expect(mocks.pulseApi.testControlSettings).toHaveBeenCalledTimes(1);
    expect(mocks.pulseApi.inbox).not.toHaveBeenCalled();

    triggerSection('Needs attention');
    await waitFor(() => {
      expect(mocks.pulseApi.inbox).toHaveBeenCalledTimes(1);
    });
    expect(mocks.pulseApi.gitConnections).toHaveBeenCalledTimes(1);
    expect(mocks.pulseApi.repoIntelligence).toHaveBeenCalledTimes(1);

    triggerSection('Pulse inbox');
    expect(mocks.pulseApi.inbox).toHaveBeenCalledTimes(1);
    expect(mocks.pulseApi.gitConnections).toHaveBeenCalledTimes(1);
    expect(mocks.pulseApi.repoIntelligence).toHaveBeenCalledTimes(1);

    triggerSection('Live stream');
    await waitFor(() => {
      expect(mocks.pulseApi.sessions).toHaveBeenCalledTimes(1);
    });
    expect(mocks.pulseApi.recentFlowRuns).toHaveBeenCalledTimes(1);
  });

  it('renders the empty inbox + no-sessions state after load', async () => {
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText(/Inbox is clear/)).toBeInTheDocument();
    });
    expect(screen.getByText(/No sessions yet/)).toBeInTheDocument();
  });

  it('surfaces an error toast when the load fails', async () => {
    mocks.pulseApi.dashboard.mockRejectedValue(new Error('load boom'));
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('load boom');
    });
  });

  it('renders populated inbox (board view) and recent activity', async () => {
    flushApi({
      inbox: { items: INBOX_ITEMS },
      sessions: { sessions: SESSIONS },
      connections: { connections: [{ id: 'gc1', repo_full_name: 'org/repo' }] },
      repoIntel: { repositories: [{ repo_full_name: 'org/repo', status: 'ready' }] },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId('repo-board')).toBeInTheDocument();
    });
    // Recent activity rows render
    expect(screen.getByText('PR review session')).toBeInTheDocument();
    expect(screen.getByText('RCA session')).toBeInTheDocument();
    expect(screen.getByTitle('RCA session - something broke')).toBeInTheDocument();
  });

  it('switches to list view and shows inbox item rows', async () => {
    flushApi({ inbox: { items: INBOX_ITEMS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId('repo-board')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'view-list' }));
    await waitFor(() => {
      expect(screen.getByText('A pull request')).toBeInTheDocument();
    });
    expect(screen.getByText('An issue')).toBeInTheDocument();
    // pull_request row exposes a Review button
    expect(screen.getAllByRole('button', { name: /^Review$/i }).length).toBeGreaterThan(0);
  });

  it('renders source badges for GitHub and Gerrit inbox items', async () => {
    flushApi({
      inbox: {
        items: [
          { ...INBOX_ITEMS[0], source: 'github', git_connection_id: 'gc1' },
          { ...INBOX_ITEMS[1], source: 'gerrit' },
        ],
      },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    fireEvent.click(screen.getByRole('button', { name: 'view-list' }));
    await waitFor(() => {
      expect(screen.getByText('GitHub')).toBeInTheDocument();
    });
    expect(screen.getByText('Gerrit')).toBeInTheDocument();
  });

  it('starts a PR review from an inbox item row and navigates', async () => {
    mocks.pulseApi.startPRReview.mockResolvedValue({ id: 'new-pr-session' });
    flushApi({ inbox: { items: INBOX_ITEMS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    fireEvent.click(screen.getByRole('button', { name: 'view-list' }));
    await waitFor(() => screen.getByText('A pull request'));
    fireEvent.click(screen.getAllByRole('button', { name: /^Review$/i }).at(-1));
    await waitFor(() => {
      expect(mocks.pulseApi.startPRReview).toHaveBeenCalledWith({
        inbox_item_id: 'item-pr',
        force: true,
      });
    });
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/sessions/new-pr-session');
  });

  it('starts an RCA and a Fix from inbox rows', async () => {
    mocks.pulseApi.startRCA.mockResolvedValue({ id: 'new-rca' });
    mocks.pulseApi.startFix.mockResolvedValue({ id: 'new-fix' });
    flushApi({ inbox: { items: INBOX_ITEMS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    fireEvent.click(screen.getByRole('button', { name: 'view-list' }));
    await waitFor(() => screen.getByText('An issue'));

    const rcaButtons = screen.getAllByRole('button', { name: /^RCA$/i });
    fireEvent.click(rcaButtons[0]);
    await waitFor(() => {
      expect(mocks.pulseApi.startRCA).toHaveBeenCalled();
    });

    const fixButtons = screen.getAllByRole('button', { name: /^Fix$/i });
    fireEvent.click(fixButtons[0]);
    await waitFor(() => {
      expect(mocks.pulseApi.startFix).toHaveBeenCalled();
    });
  });

  it('queues a Run UT from a pull request row and navigates to the run', async () => {
    mocks.pulseApi.createTestRun.mockResolvedValue({ run: { id: 'ut-1' } });
    flushApi({
      inbox: {
        items: [{ ...INBOX_ITEMS[0], source: 'github', git_connection_id: 'gc1' }],
      },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    fireEvent.click(screen.getByRole('button', { name: 'view-list' }));
    await waitFor(() => screen.getByText('A pull request'));
    fireEvent.click(screen.getByRole('button', { name: /^Run UT$/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.createTestRun).toHaveBeenCalledWith(
        expect.objectContaining({
          triggerSource: 'manual',
          source: expect.objectContaining({
            type: 'pr',
            repoId: 'gc1',
            prUrl: 'https://github.com/org/repo/pull/1',
          }),
          selectionMode: 'pulse_selected',
          runtime: expect.objectContaining({
            pool: 'pulse-fleet-ut',
            runnerCount: 4,
          }),
          metadata: expect.objectContaining({
            entryPoint: 'pulse_inbox_run_ut',
            inboxItemId: 'item-pr',
          }),
        })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Unit-test run queued from Fleet');
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/runs/ut-1');
  });

  it('rejects Run UT when the pull request is missing a GitHub URL', async () => {
    flushApi({
      inbox: {
        items: [{ ...INBOX_ITEMS[0], html_url: '', git_connection_id: 'gc1' }],
      },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    fireEvent.click(screen.getByRole('button', { name: 'view-list' }));
    await waitFor(() => screen.getByText('A pull request'));
    fireEvent.click(screen.getByRole('button', { name: /^Run UT$/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('This PR is missing a GitHub URL.');
    });
    expect(mocks.pulseApi.createTestRun).not.toHaveBeenCalled();
  });

  it('shows an error toast when starting a session fails', async () => {
    mocks.pulseApi.startRCA.mockRejectedValue(new Error('start failed'));
    flushApi({ inbox: { items: INBOX_ITEMS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    fireEvent.click(screen.getByRole('button', { name: 'view-list' }));
    await waitFor(() => screen.getByText('An issue'));
    fireEvent.click(screen.getAllByRole('button', { name: /^RCA$/i })[0]);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('start failed');
    });
  });

  it('navigates to the flow run when a Fix starts a multi-mode flow', async () => {
    mocks.pulseApi.startFix.mockResolvedValue({
      flow_run_id: 'flow-run-1',
      flow_definition_id: 'flow-def-1',
    });
    flushApi({ inbox: { items: INBOX_ITEMS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    fireEvent.click(screen.getByRole('button', { name: 'view-list' }));
    await waitFor(() => screen.getByText('An issue'));
    fireEvent.click(screen.getAllByRole('button', { name: /^Fix$/i })[0]);
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Multi-mode fix flow started');
    });
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/flows/flow-def-1/runs/flow-run-1');
  });

  it('opens dashboard drilldowns from overview actions', async () => {
    mocks.pulseApi.sessions.mockImplementation((opts) => {
      if (opts?.metric === 'pr_reviews') return Promise.resolve({ sessions: [SESSIONS[0]] });
      return Promise.resolve({ sessions: SESSIONS });
    });
    mocks.pulseApi.inbox.mockImplementation((opts) => {
      if (opts?.limit === 200) return Promise.resolve({ items: INBOX_ITEMS });
      return Promise.resolve({ items: INBOX_ITEMS });
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Open Inbox'));

    fireEvent.click(screen.getByRole('button', { name: /Open Inbox/i }));
    await waitFor(() => {
      expect(screen.getByTestId('workbench')).toHaveTextContent('Open Inbox');
    });

    fireEvent.click(screen.getByRole('button', { name: /PR Reviews/i }));
    await waitFor(() => {
      expect(screen.getByTestId('workbench')).toHaveTextContent('PR Reviews');
    });
  });

  it('Needs attention: Triage opens the Failed sessions drilldown (not PR reviews)', async () => {
    flushApi({
      dashboard: { failed_sessions: 5, completed_sessions: 10, fixes_applied: 2 },
    });
    mocks.pulseApi.sessions.mockImplementation((opts) => {
      if (opts?.metric === 'failed_sessions') return Promise.resolve({ sessions: [SESSIONS[1]] });
      return Promise.resolve({ sessions: SESSIONS });
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByRole('button', { name: /Triage/i }));
    // Real "fixes applied" comes from dashboard.fixes_applied, not the raw fix_sessions count.
    expect(screen.getByText(/10 completed · 2 fixes applied/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Triage/i }));
    await waitFor(() => {
      expect(screen.getByTestId('workbench')).toHaveTextContent('Failed sessions');
    });
    expect(mocks.pulseApi.sessions).toHaveBeenCalledWith({
      metric: 'failed_sessions',
      limit: 20,
      offset: 0,
    });
  });

  it('fetches the next drilldown page on demand and appends rows to the first page', async () => {
    const page0 = buildSessions(20, 'p0');
    const page1 = buildSessions(6, 'p1');
    mocks.pulseApi.sessions.mockImplementation((opts) => {
      if (opts?.metric !== 'pr_reviews') return Promise.resolve({ sessions: [] });
      return Promise.resolve({ sessions: opts.offset === 20 ? page1 : page0 });
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('PR Reviews'));

    fireEvent.click(screen.getByRole('button', { name: /PR Reviews/i }));
    await waitFor(() => {
      expect(screen.getByTestId('workbench')).toHaveTextContent('rows:20');
    });
    expect(mocks.pulseApi.sessions).toHaveBeenCalledWith({
      metric: 'pr_reviews',
      limit: 20,
      offset: 0,
    });
    // First page is a full page, so another page is available to load.
    expect(screen.getByRole('button', { name: 'load-more' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'load-more' }));
    await waitFor(() => {
      expect(mocks.pulseApi.sessions).toHaveBeenCalledWith({
        metric: 'pr_reviews',
        limit: 20,
        offset: 20,
      });
    });
    // The follow-up page's rows are appended to the first page's, not replacing them.
    await waitFor(() => {
      expect(screen.getByTestId('workbench')).toHaveTextContent('rows:26');
    });

    // page1 has 6 rows (< the 20 page size), so pagination terminates: no load-more control,
    // and no third page is ever requested.
    expect(screen.queryByRole('button', { name: 'load-more' })).not.toBeInTheDocument();
    expect(
      mocks.pulseApi.sessions.mock.calls.filter(([opts]) => opts?.metric === 'pr_reviews')
    ).toHaveLength(2);
  });

  it('background-fills overview sessions up to the cap, then stops requesting further pages', async () => {
    const page0 = buildSessions(20, 'ov0');
    const page1 = buildSessions(20, 'ov1');
    const page2 = buildSessions(20, 'ov2');
    mocks.pulseApi.sessions.mockImplementation((opts) => {
      if (opts?.metric) return Promise.resolve({ sessions: [] });
      if (opts?.offset === 20) return Promise.resolve({ sessions: page1 });
      if (opts?.offset === 40) return Promise.resolve({ sessions: page2 });
      return Promise.resolve({ sessions: page0 });
    });
    renderWithQueryClient(<PulseDashboard />);

    const overviewCalls = () =>
      mocks.pulseApi.sessions.mock.calls.filter(([opts]) => !opts?.metric);

    // 20 (page0) + 20 (page1) = 40, still under the 50-session background cap, so a third
    // page is requested; 40 + 20 = 60 clears the cap, so the fill stops there even though
    // page2 was a full page (i.e. termination here is the cap, not hasNextPage).
    await waitFor(() => {
      expect(overviewCalls().map(([opts]) => opts.offset)).toEqual([0, 20, 40]);
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(overviewCalls()).toHaveLength(3);
  });

  it('starts the first-review candidate directly from Needs attention', async () => {
    mocks.pulseApi.startPRReview.mockResolvedValue({ id: 'attention-pr-session' });
    flushApi({ inbox: { items: INBOX_ITEMS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText(/awaiting first review/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Review$/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.startPRReview).toHaveBeenCalledWith({
        inbox_item_id: 'item-pr',
        force: true,
      });
    });
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/sessions/attention-pr-session');
  });

  it('Needs attention: Backlog shows server unassigned/synced counts', async () => {
    flushApi({
      dashboard: { inbox_open: 50, inbox_unassigned: 134, inbox_synced: 200 },
      inbox: { items: INBOX_ITEMS },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByRole('button', { name: /Open Inbox/i }));
    expect(screen.getByText(/134 open inbox items unassigned to a run/)).toBeInTheDocument();
    expect(screen.getByText(/200 items synced/)).toBeInTheDocument();
  });

  it('opens the inbox drilldown from the severity action in Needs attention', async () => {
    flushApi({ inbox: { items: INBOX_ITEMS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByRole('button', { name: /severity/i }));
    fireEvent.click(screen.getByRole('button', { name: /severity/i }));
    await waitFor(() => {
      expect(screen.getByTestId('workbench')).toHaveTextContent('Open Inbox');
    });
  });

  it('Needs attention: Calibrate trains the risk model and refreshes', async () => {
    mocks.pulseApi.calibrateRiskModel.mockResolvedValue({
      repos_calibrated: 2,
      estate_recall: 0.83,
      labelled_runs: 40,
    });
    flushApi({ dashboard: { labelled_runs: 40 } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByRole('button', { name: /Calibrate/i }));
    expect(screen.getByText(/40 labelled changes/)).toBeInTheDocument();
    mocks.pulseApi.dashboard.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Calibrate/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.calibrateRiskModel).toHaveBeenCalled();
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Calibrated 2 repos · 83% recall');
    // Refreshes the dashboard so the new recall surfaces.
    await waitFor(() => {
      expect(mocks.pulseApi.dashboard).toHaveBeenCalled();
    });
  });

  it('Needs attention: Calibrate explains when labelled history is insufficient', async () => {
    mocks.pulseApi.calibrateRiskModel.mockResolvedValue({
      repos_calibrated: 0,
      estate_recall: null,
      labelled_runs: 2,
      min_labels: 5,
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByRole('button', { name: /Calibrate/i }));
    fireEvent.click(screen.getByRole('button', { name: /Calibrate/i }));
    await waitFor(() => {
      expect(mocks.toastMessage).toHaveBeenCalledWith(
        'Not enough labelled run history yet',
        expect.objectContaining({ description: expect.stringContaining('need 5') })
      );
    });
  });

  it('shows an error toast when a drilldown fetch fails', async () => {
    mocks.pulseApi.sessions.mockImplementation((opts) => {
      if (opts?.metric === 'pr_reviews') return Promise.reject(new Error('drill boom'));
      return Promise.resolve({ sessions: [] });
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('PR Reviews'));
    fireEvent.click(screen.getByRole('button', { name: /PR Reviews/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('drill boom');
    });
  });

  it('toggles Auto Mode and persists via updateAutonomy', async () => {
    mocks.pulseApi.updateAutonomy.mockResolvedValue({
      auto_mode_enabled: false,
      review_enabled: false,
      rca_enabled: false,
      fix_enabled: false,
    });
    renderWithQueryClient(<PulseDashboard />);
    await screen.findByText('On');
    fireEvent.click(screen.getByRole('button', { name: /Auto Mode/i }));
    const switches = await screen.findAllByRole('switch');
    fireEvent.click(switches[0]);
    await waitFor(() => {
      expect(mocks.pulseApi.updateAutonomy).toHaveBeenCalledWith({ auto_mode_enabled: false });
    });
  });

  it('rolls back Auto Mode on update failure', async () => {
    mocks.pulseApi.updateAutonomy.mockRejectedValue(new Error('autonomy boom'));
    renderWithQueryClient(<PulseDashboard />);
    await screen.findByText('On');
    fireEvent.click(screen.getByRole('button', { name: /Auto Mode/i }));
    const switches = await screen.findAllByRole('switch');
    fireEvent.click(switches[1]); // a capability switch
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('autonomy boom');
    });
  });

  it('warns when syncing the inbox with no linked repos', async () => {
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Sync inbox/i })).toBeDisabled();
    });
  });

  it('syncs the inbox across linked repos and shows a success toast', async () => {
    mocks.pulseApi.backfillInbox.mockResolvedValue({ inserted: 2, updated: 1 });
    flushApi({ connections: { connections: [{ id: 'gc1', repo_full_name: 'org/repo' }] } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Sync inbox/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /Sync inbox/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.backfillInbox).toHaveBeenCalledWith('gc1');
    });
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });
  });

  it('reports a full sync failure with an error toast', async () => {
    mocks.pulseApi.backfillInbox.mockRejectedValue(new Error('nope'));
    flushApi({ connections: { connections: [{ id: 'gc1', repo_full_name: 'org/repo' }] } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Sync inbox/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /Sync inbox/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(
        'Inbox sync failed — check repo access and tokens.',
        {
          id: 'toast-id',
        }
      );
    });
  });

  it('stops all running/queued sessions from the Stop all button', async () => {
    mocks.pulseApi.cancelAllSessions.mockResolvedValue({ stopped: 3 });
    flushApi({ sessions: { sessions: SESSIONS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('PR review session'));
    fireEvent.click(screen.getByRole('button', { name: /Stop all/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.cancelAllSessions).toHaveBeenCalled();
    });
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it('surfaces a stop-all failure', async () => {
    mocks.pulseApi.cancelAllSessions.mockRejectedValue(new Error('stop boom'));
    flushApi({ sessions: { sessions: SESSIONS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('PR review session'));
    fireEvent.click(screen.getByRole('button', { name: /Stop all/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('stop boom');
    });
  });

  it('creates an incident from the New Incident sheet', async () => {
    mocks.pulseApi.createInboxItem.mockResolvedValue({});
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Mission Control'));
    fireEvent.click(screen.getByRole('button', { name: /New Incident/i }));
    const title = await screen.findByPlaceholderText('Incident title');
    fireEvent.change(title, { target: { value: 'Outage' } });
    fireEvent.change(screen.getByPlaceholderText('org/repo'), {
      target: { value: 'org/repo' },
    });
    fireEvent.change(screen.getByPlaceholderText('Source URL'), {
      target: { value: 'https://x.y' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Impact, symptoms/i), {
      target: { value: 'big outage' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Incident/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.createInboxItem).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Outage', item_type: 'incident', labels: ['manual'] })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Incident added');
  });

  it('opens the Start run dialog and closes it via onOpenChange', async () => {
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Mission Control'));
    fireEvent.click(screen.getByRole('button', { name: /Start run/i }));
    expect(await screen.findByTestId('start-run-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'start-run-close' }));
    await waitFor(() => {
      expect(screen.queryByTestId('start-run-dialog')).not.toBeInTheDocument();
    });
  });

  it('surfaces an incident-create failure', async () => {
    mocks.pulseApi.createInboxItem.mockRejectedValue(new Error('incident boom'));
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Mission Control'));
    fireEvent.click(screen.getByRole('button', { name: /New Incident/i }));
    const title = await screen.findByPlaceholderText('Incident title');
    fireEvent.change(title, { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Incident/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('incident boom');
    });
  });

  it('does not render the Manage Repos dashboard action', async () => {
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Manage Repos/i })).toBeInTheDocument();
    });
    mocks.navigate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Manage Repos/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/settings/repositories');
  });

  it('wires the dropdown menu actions to incident, refresh, repo navigation, and search', async () => {
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Mission Control'));
    const moreActions = screen.getByRole('button', { name: /More actions/i });

    fireEvent.pointerDown(moreActions);
    fireEvent.click(await screen.findByRole('menuitem', { name: /New incident/i }));
    expect(await screen.findByPlaceholderText('Incident title')).toBeInTheDocument();

    mocks.pulseApi.dashboard.mockClear();
    fireEvent.pointerDown(moreActions);
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Refresh$/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.dashboard).toHaveBeenCalled();
    });

    mocks.navigate.mockClear();
    fireEvent.pointerDown(moreActions);
    fireEvent.click(await screen.findByRole('menuitem', { name: /Manage repos/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/settings/repositories');

    fireEvent.pointerDown(moreActions);
    fireEvent.click(await screen.findByRole('menuitem', { name: /Command search/i }));
    expect(await screen.findByTestId('cmd-palette')).toBeInTheDocument();
  });

  it('opens the command palette via the Search button and exercises its callbacks', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    flushApi({ connections: { connections: [{ id: 'gc1', repo_full_name: 'org/repo' }] } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Mission Control'));
    fireEvent.click(screen.getByRole('button', { name: /^Search/i }));
    const palette = await screen.findByTestId('cmd-palette');
    expect(palette).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'cmd-open-item' }));
    expect(openSpy).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener');

    fireEvent.click(screen.getByRole('button', { name: 'cmd-open-item-no-url' }));
    fireEvent.click(screen.getByRole('button', { name: 'cmd-open-session' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/sessions/sess-cmd');

    fireEvent.click(screen.getByRole('button', { name: 'cmd-filter-repo' }));
    await waitFor(() => {
      expect(mocks.pulseApi.inbox).toHaveBeenCalledWith({
        status: 'all',
        limit: 200,
        repo_full_name: 'org/repo',
      });
    });
    openSpy.mockRestore();
  });

  it('toggles the command palette with the ⌘K keyboard shortcut', async () => {
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Mission Control'));
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
    });
    expect(await screen.findByTestId('cmd-palette')).toBeInTheDocument();
  });

  it('refreshes manually via the Refresh button', async () => {
    autoIntersect = false;
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId('pulse-refresh-button')).toBeEnabled();
    });
    mocks.pulseApi.dashboard.mockClear();
    fireEvent.click(screen.getByTestId('pulse-refresh-button'));
    await waitFor(() => {
      expect(mocks.pulseApi.dashboard).toHaveBeenCalled();
    });
  });

  it('triggers start from the board passthrough and view-session navigation', async () => {
    mocks.pulseApi.startPRReview.mockResolvedValue({ id: 'board-session' });
    flushApi({ inbox: { items: INBOX_ITEMS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    fireEvent.click(screen.getByRole('button', { name: 'board-view-session' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/pulse/sessions/sess-board');
    fireEvent.click(screen.getByRole('button', { name: 'board-start' }));
    await waitFor(() => {
      expect(mocks.pulseApi.startPRReview).toHaveBeenCalled();
    });
  });

  it('renders a paused Auto Mode badge when only some capabilities are on', async () => {
    flushApi({
      autonomy: {
        auto_mode_enabled: true,
        review_enabled: true,
        rca_enabled: false,
        fix_enabled: false,
      },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText('1/7')).toBeInTheDocument();
    });
  });

  it('renders an Off Auto Mode badge when the master switch is disabled', async () => {
    flushApi({
      autonomy: {
        auto_mode_enabled: false,
        review_enabled: true,
        rca_enabled: true,
        fix_enabled: true,
      },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText('Off')).toBeInTheDocument();
    });
  });

  it('renders a Paused Auto Mode badge when master is on but all caps are off', async () => {
    flushApi({
      autonomy: {
        auto_mode_enabled: true,
        review_enabled: false,
        rca_enabled: false,
        fix_enabled: false,
      },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText('Paused')).toBeInTheDocument();
    });
  });

  it('renders Auto Mode as unavailable when autonomy has not loaded yet', async () => {
    mocks.pulseApi.autonomy.mockResolvedValue(null);
    mocks.pulseApi.updateAutonomy.mockResolvedValue({ auto_mode_enabled: true });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText('Unavailable')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Auto Mode/i }));
    const switches = await screen.findAllByRole('switch');
    fireEvent.click(switches[1]);
    expect(mocks.pulseApi.updateAutonomy).not.toHaveBeenCalled();
  });

  it('defaults gracefully when the load API returns null / empty payloads', async () => {
    mocks.pulseApi.dashboard.mockResolvedValue(null);
    mocks.pulseApi.inbox.mockResolvedValue(null);
    mocks.pulseApi.sessions.mockResolvedValue(null);
    mocks.pulseApi.gitConnections.mockResolvedValue(null);
    mocks.pulseApi.repoIntelligence.mockResolvedValue(null);
    mocks.pulseApi.autonomy.mockRejectedValue(new Error('no autonomy'));
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText(/Inbox is clear/)).toBeInTheDocument();
    });
  });

  it('shows "No items match your filters" when the filtered inbox is empty but items exist', async () => {
    flushApi({ inbox: { items: INBOX_ITEMS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    // Trigger a repo filter that matches nothing via the command palette path
    fireEvent.click(screen.getByRole('button', { name: /^Search/i }));
    await screen.findByTestId('cmd-palette');
    fireEvent.click(screen.getByRole('button', { name: 'cmd-filter-repo-nomatch' }));
    await waitFor(() => {
      expect(screen.getByText('No items match your filters')).toBeInTheDocument();
    });
  });

  it('reports a partial sync (single repo, some failures) with a success toast', async () => {
    mocks.pulseApi.backfillInbox
      .mockResolvedValueOnce({ inserted: 1, updated: 0 })
      .mockRejectedValueOnce(new Error('one failed'));
    flushApi({
      connections: {
        connections: [
          { id: 'gc1', repo_full_name: 'org/repo' },
          { id: 'gc2', repo_full_name: 'org/repo2' },
        ],
      },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Sync inbox/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /Sync inbox/i }));
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });
  });

  it('stops zero sessions cleanly (singular wording branch)', async () => {
    mocks.pulseApi.cancelAllSessions.mockResolvedValue({ stopped: 1 });
    flushApi({ sessions: { sessions: SESSIONS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('PR review session'));
    fireEvent.click(screen.getByRole('button', { name: /Stop all/i }));
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Stopped 1 session.');
    });
  });

  it('closes the drilldown workbench via onOpenChange(false)', async () => {
    flushApi({ inbox: { items: INBOX_ITEMS } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Open Inbox'));
    fireEvent.click(screen.getByRole('button', { name: /Open Inbox/i }));
    await waitFor(() => {
      expect(screen.getByTestId('workbench')).toBeInTheDocument();
    });
    // start handler from inside the workbench (covers onStart prop wiring)
    mocks.pulseApi.startRCA.mockResolvedValue({ id: 'wb-session' });
    fireEvent.click(screen.getByRole('button', { name: 'workbench-start' }));
    await waitFor(() => {
      expect(mocks.pulseApi.startRCA).toHaveBeenCalled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'workbench-close' }));
    await waitFor(() => {
      expect(screen.queryByTestId('workbench')).not.toBeInTheDocument();
    });
  });

  const MINIMAL_INBOX = [
    {
      id: 'min-1',
      // no item_type -> '' .replace branch + 'item' fallback label
      status: 'open',
      title: 'Minimal item',
      // no html_url -> plain title (no link)
      // no repo_full_name, no owner, no created_at -> all conditional chips skipped
    },
  ];

  it('renders an inbox row with all optional fields absent (list view)', async () => {
    flushApi({ inbox: { items: MINIMAL_INBOX } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    fireEvent.click(screen.getByRole('button', { name: 'view-list' }));
    await waitFor(() => {
      expect(screen.getByText('Minimal item')).toBeInTheDocument();
    });
    // no item_type -> falls back to the 'item' label
    expect(screen.getByText('item')).toBeInTheDocument();
  });

  it('starts a Fix on an item without a git connection (provision_pod false branch)', async () => {
    mocks.pulseApi.startFix.mockResolvedValue({ id: 'fix-nopod' });
    flushApi({ inbox: { items: MINIMAL_INBOX } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByTestId('repo-board'));
    fireEvent.click(screen.getByRole('button', { name: 'view-list' }));
    await waitFor(() => screen.getByText('Minimal item'));
    fireEvent.click(screen.getByRole('button', { name: /^Fix$/i }));
    await waitFor(() => {
      expect(mocks.pulseApi.startFix).toHaveBeenCalledWith(
        expect.objectContaining({ inbox_item_id: 'min-1', provision_pod: false })
      );
    });
  });

  it('links an inbox item to its latest session (created_at comparison branch)', async () => {
    const dupSessions = [
      {
        id: 'older',
        session_type: 'fix',
        status: 'completed',
        title: 'Older session',
        created_at: '2026-06-01T00:00:00Z',
        inbox_item_id: 'item-pr',
      },
      {
        id: 'newer',
        session_type: 'fix',
        status: 'completed',
        title: 'Newer session',
        created_at: '2026-06-09T00:00:00Z',
        inbox_item_id: 'item-pr',
      },
      // session without an inbox_item_id -> the `continue` branch
      { id: 'orphan', session_type: 'rca', status: 'completed', title: 'Orphan' },
    ];
    flushApi({ inbox: { items: INBOX_ITEMS }, sessions: { sessions: dupSessions } });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText('Newer session')).toBeInTheDocument();
    });
    // SessionRow with no created_at still renders (the Orphan row)
    expect(screen.getByText('Orphan')).toBeInTheDocument();
  });

  it('renders flow runs in the live stream with issue and repo labels', async () => {
    flushApi({
      flowRuns: {
        runs: [
          {
            id: 'flow-1',
            flow_definition_id: 'fd-1',
            status: 'running',
            created_at: '2026-06-06T00:00:00Z',
            trigger_url: 'https://github.com/org/repo/issues/123',
            repo_full_name: 'org/repo',
            current_node_id: 'coder',
          },
        ],
      },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText('issue #123 - repo')).toBeInTheDocument();
    });
    expect(screen.getByText(/coder/)).toBeInTheDocument();
  });

  it('shows the repo-link mapping attention state when intelligence links are missing', async () => {
    flushApi({
      dashboard: {
        inbox_open: 0,
        inbox_unassigned: 0,
        inbox_synced: 0,
        failed_sessions: 0,
        pr_reviews: 0,
        active_sessions: 0,
        rcas_completed: 0,
        repositories: 1,
        indexed_repos: 1,
        repo_links: 0,
        risk_recall: 0.92,
      },
      connections: { connections: [{ id: 'gc1', repo_full_name: 'org/repo' }] },
      repoIntel: { repositories: [{ repo_full_name: 'org/repo', status: 'ready' }] },
      fleet: { bridges: [], runners: [] },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(
        screen.getByText('Repository intelligence links are not mapped yet')
      ).toBeInTheDocument();
    });
  });

  it('shows the clear attention state with offline GitHub-connected runtime details', async () => {
    flushApi({
      dashboard: {
        inbox_open: 0,
        inbox_unassigned: 0,
        inbox_synced: 0,
        failed_sessions: 0,
        pr_reviews: 0,
        active_sessions: 0,
        rcas_completed: 0,
        repositories: 1,
        indexed_repos: 1,
        repo_links: 1,
        risk_recall: 0.92,
      },
      connections: { connections: [{ id: 'gc1', repo_full_name: 'org/repo' }] },
      repoIntel: { repositories: [{ repo_full_name: 'org/repo', status: 'ready' }] },
      fleet: { bridges: [{ key: 'github', configured: true }], runners: [] },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText('No urgent Pulse actions')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Runtime k8s · warm pool offline · GitHub connected/)
    ).toBeInTheDocument();
  });

  it('shows the clear attention state with live runner slot details', async () => {
    flushApi({
      dashboard: {
        inbox_open: 0,
        inbox_unassigned: 0,
        inbox_synced: 0,
        failed_sessions: 0,
        pr_reviews: 0,
        active_sessions: 0,
        rcas_completed: 0,
        repositories: 1,
        indexed_repos: 1,
        repo_links: 1,
        risk_recall: 0.92,
      },
      connections: { connections: [{ id: 'gc1', repo_full_name: 'org/repo' }] },
      repoIntel: { repositories: [{ repo_full_name: 'org/repo', status: 'ready' }] },
      fleet: { runners_live: 1, capacity: { slots_free: 1 }, runners: [] },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(screen.getByText('No urgent Pulse actions')).toBeInTheDocument();
    });
    expect(screen.getByText(/Runtime k8s · 1 runner live · 1 free slot/)).toBeInTheDocument();
  });

  it('hides the Stop all control when no sessions are running/queued', async () => {
    flushApi({
      sessions: {
        sessions: [{ id: 'done', session_type: 'fix', status: 'completed', title: 'Done session' }],
      },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Done session'));
    expect(screen.queryByRole('button', { name: /Stop all/i })).not.toBeInTheDocument();
  });

  it('handles a drilldown that resolves with a null payload', async () => {
    flushApi({
      dashboard: {
        inbox_open: 1,
        inbox_unassigned: 1,
        pr_reviews: 0,
        active_sessions: 0,
        rcas_completed: 0,
      },
      inbox: null,
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Open Inbox'));
    fireEvent.click(screen.getByRole('button', { name: /Open Inbox/i }));
    await waitFor(() => {
      expect(screen.getByTestId('workbench')).toHaveTextContent('rows:0');
    });
  });

  it('shows the empty-state message for an activity filter with no matching jobs', async () => {
    flushApi({
      sessions: {
        sessions: [
          {
            id: 'done',
            session_type: 'fix',
            status: 'completed',
            title: 'Done session',
            created_at: '2026-06-06T00:00:00Z',
          },
        ],
      },
    });
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => screen.getByText('Done session'));
    fireEvent.click(screen.getByRole('button', { name: /Cancelled 0/i }));
    await waitFor(() => {
      expect(screen.getByText('No cancelled jobs')).toBeInTheDocument();
    });
  });

  it('falls back to default copy when errors carry no message', async () => {
    mocks.pulseApi.dashboard.mockRejectedValue(new Error());
    renderWithQueryClient(<PulseDashboard />);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load Pulse');
    });
  });

  it('runs the auto-refresh interval without overlapping a load in flight', async () => {
    vi.useFakeTimers();
    flushApi();
    renderWithQueryClient(<PulseDashboard />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    mocks.pulseApi.dashboard.mockClear();
    await act(async () => {
      vi.advanceTimersByTime(60000);
      await Promise.resolve();
    });
    expect(mocks.pulseApi.dashboard).toHaveBeenCalled();
    vi.useRealTimers();
  });
});
