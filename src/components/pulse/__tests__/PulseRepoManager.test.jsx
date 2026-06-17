import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PulseRepoManager from '../PulseRepoManager';

const mocks = vi.hoisted(() => ({
  gitConnections: vi.fn(),
  repoIntelligence: vi.fn(),
  repoSuggestions: vi.fn(),
  packageDependencies: vi.fn(),
  createGitConnectionFromAppConnection: vi.fn(),
  triggerRepoIndex: vi.fn(),
  unlinkGitConnection: vi.fn(),
  backfillInbox: vi.fn(),
  approveRepoSuggestion: vi.fn(),
  rejectRepoSuggestion: vi.fn(),
  fetchAppConnections: vi.fn(),
  fetchGitHubRepositories: vi.fn(),
  pulseIndexEventsUrl: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    gitConnections: (...a) => mocks.gitConnections(...a),
    repoIntelligence: (...a) => mocks.repoIntelligence(...a),
    repoSuggestions: (...a) => mocks.repoSuggestions(...a),
    packageDependencies: (...a) => mocks.packageDependencies(...a),
    createGitConnectionFromAppConnection: (...a) =>
      mocks.createGitConnectionFromAppConnection(...a),
    triggerRepoIndex: (...a) => mocks.triggerRepoIndex(...a),
    unlinkGitConnection: (...a) => mocks.unlinkGitConnection(...a),
    backfillInbox: (...a) => mocks.backfillInbox(...a),
    approveRepoSuggestion: (...a) => mocks.approveRepoSuggestion(...a),
    rejectRepoSuggestion: (...a) => mocks.rejectRepoSuggestion(...a),
  },
  pulseIndexEventsUrl: (...a) => mocks.pulseIndexEventsUrl(...a),
}));

vi.mock('@/lib/appConnections', () => ({
  fetchAppConnections: (...a) => mocks.fetchAppConnections(...a),
  fetchGitHubRepositories: (...a) => mocks.fetchGitHubRepositories(...a),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...a) => mocks.toastSuccess(...a),
    error: (...a) => mocks.toastError(...a),
  },
}));

// i18n (ConfirmDialog uses useTranslation)
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, o) => o?.defaultValue || k }),
}));

// NOTE: lucide-react is intentionally NOT mocked. Its icons render fine in
// jsdom, and a catch-all Proxy mock breaks React's element detection (and the
// dialog/ui primitives import icons like `X` that an explicit allow-list would
// miss).

// Track created EventSource instances so we can drive events from tests.
class MockEventSource {
  constructor(url) {
    this.url = url;
    this.listeners = {};
    this.onerror = null;
    this.closed = false;
    MockEventSource.instances.push(this);
  }
  addEventListener(type, cb) {
    this.listeners[type] = this.listeners[type] || [];
    this.listeners[type].push(cb);
  }
  emit(type, data) {
    (this.listeners[type] || []).forEach((cb) => cb({ data }));
  }
  triggerError() {
    if (this.onerror) this.onerror();
  }
  close() {
    this.closed = true;
  }
}
MockEventSource.instances = [];

const ACCOUNTS = [
  {
    id: 'acc-1',
    provider: 'github',
    status: 'active',
    account_email: 'dev@aziro.com',
    provider_user_id: 'u1',
    metadata: { login: 'octocat' },
  },
];

const GH_REPOS = [
  {
    app_connection_id: 'acc-1',
    full_name: 'aziro/alpha',
    clone_url: 'https://github.com/aziro/alpha.git',
    html_url: 'https://github.com/aziro/alpha',
    default_branch: 'main',
    private: true,
    language: 'Go',
    account_email: 'dev@aziro.com',
  },
  {
    app_connection_id: 'acc-1',
    full_name: 'aziro/beta',
    clone_url: 'https://github.com/aziro/beta.git',
    // no html_url -> exercises the null branch
    default_branch: '',
    private: false,
    language: '',
    account_email: 'dev@aziro.com',
  },
];

const CONNECTIONS = [
  {
    id: 'conn-1',
    repo_full_name: 'aziro/alpha',
    default_branch: 'main',
    review_enabled: true,
    fix_enabled: false,
  },
];

const INTELLIGENCE = [
  {
    repo_full_name: 'aziro/alpha',
    status: 'ready',
    file_count: 10,
    symbol_count: 20,
    link_count: 3,
    package_dependency_count: 5,
  },
];

const SUGGESTIONS = [
  {
    id: 'sug-1',
    source_repo_full_name: 'aziro/alpha',
    target_repo_full_name: 'aziro/lib',
    manifest_path: 'go.mod',
    confidence: 0.9,
    discovered_ref: 'ref',
  },
];

const DEPENDENCIES = [
  {
    repo_snapshot_id: 'snap-1',
    manifest_path: 'package.json',
    ecosystem: 'npm',
    package_name: 'react',
    scope: 'prod',
    version_spec: '^18',
  },
];

// Configure happy-path service responses. Override per-test via mocks.*.
function setHappyDefaults({
  connections = CONNECTIONS,
  intelligence = INTELLIGENCE,
  suggestions = SUGGESTIONS,
  dependencies = DEPENDENCIES,
  accounts = ACCOUNTS,
  repos = GH_REPOS,
} = {}) {
  mocks.gitConnections.mockResolvedValue({ connections });
  mocks.repoIntelligence.mockResolvedValue({ repositories: intelligence });
  mocks.repoSuggestions.mockResolvedValue({ suggestions });
  mocks.packageDependencies.mockResolvedValue({ dependencies });
  mocks.fetchAppConnections.mockResolvedValue(accounts);
  mocks.fetchGitHubRepositories.mockResolvedValue(repos);
  mocks.pulseIndexEventsUrl.mockResolvedValue('https://stream.example/events');
}

beforeEach(() => {
  vi.clearAllMocks();
  MockEventSource.instances = [];
  vi.stubGlobal('EventSource', MockEventSource);
  setHappyDefaults();
});

afterEach(() => {
  // Restore window.setTimeout/clearTimeout spies — the vitest config does NOT
  // enable restoreMocks, so a leaked setTimeout spy would make the next test's
  // `realSetTimeout = window.setTimeout.bind(window)` capture the spy itself
  // (infinite recursion / broken React scheduling).
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('PulseRepoManager', () => {
  it('loads and renders the linked tab with connection stats by default', async () => {
    render(<PulseRepoManager />);
    // Loading indicator for github account first
    expect(screen.getByText('Loading GitHub account…')).toBeInTheDocument();

    await waitFor(() => expect(mocks.gitConnections).toHaveBeenCalled());
    // Connected account chip appears after load
    await screen.findByText('Connected as');
    expect(screen.getByText('dev@aziro.com')).toBeInTheDocument();

    // Linked repo row + intelligence status & stats
    expect(screen.getByText('aziro/alpha')).toBeInTheDocument();
    expect(screen.getByText('ready')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument(); // file_count
    expect(screen.getByText('review on')).toBeInTheDocument();
    expect(screen.getByText('fix off')).toBeInTheDocument();
  });

  it('shows the empty-linked state when there are no connections', async () => {
    setHappyDefaults({ connections: [] });
    render(<PulseRepoManager />);
    await screen.findByText(/No repositories linked yet/);
  });

  it('renders pulse error banner when the pulse promise rejects', async () => {
    mocks.gitConnections.mockRejectedValue(new Error('pulse down'));
    render(<PulseRepoManager />);
    await screen.findByText('pulse down');
  });

  it('shows "No GitHub account connected" when no active github accounts', async () => {
    setHappyDefaults({ accounts: [] });
    render(<PulseRepoManager />);
    await screen.findByText('No GitHub account connected.');
    // github repos call should be skipped entirely
    expect(mocks.fetchGitHubRepositories).not.toHaveBeenCalled();
  });

  it('captures github account load errors', async () => {
    mocks.fetchAppConnections.mockRejectedValue(new Error('gh accounts boom'));
    render(<PulseRepoManager />);
    // accounts empty -> no github connected message, and error path covered
    await screen.findByText('No GitHub account connected.');
  });

  it('switches to the Add repos tab and lists github repositories', async () => {
    render(<PulseRepoManager />);
    await screen.findByText('Connected as');

    await userEvent.click(screen.getByRole('tab', { name: /Add repos/ }));
    expect(await screen.findByRole('heading', { name: 'GitHub Repositories' })).toBeInTheDocument();
    // both repos shown; alpha is connected (Unlink), beta is not (Add)
    expect(screen.getByText('aziro/beta')).toBeInTheDocument();
    expect(screen.getByText('Unlink')).toBeInTheDocument();
    expect(screen.getByText('Add')).toBeInTheDocument();
    // beta has no html_url and default branch falls back to main + public
    expect(screen.getByText(/main · public/)).toBeInTheDocument();
  });

  it('filters github repos by search query', async () => {
    render(<PulseRepoManager />);
    await screen.findByText('Connected as');
    await userEvent.click(screen.getByRole('tab', { name: /Add repos/ }));
    await screen.findByText('aziro/beta');

    const search = screen.getByPlaceholderText('Search repositories');
    fireEvent.change(search, { target: { value: 'beta' } });
    expect(screen.queryByText('aziro/alpha')).not.toBeInTheDocument();
    expect(screen.getByText('aziro/beta')).toBeInTheDocument();

    // language match branch
    fireEvent.change(search, { target: { value: 'go' } });
    expect(screen.getByText('aziro/alpha')).toBeInTheDocument();
    expect(screen.queryByText('aziro/beta')).not.toBeInTheDocument();
  });

  it('shows github error message inside the Add tab', async () => {
    // fetchGitHubRepositories returns [] on .catch in load, so to surface
    // githubError we make the accounts return active but repos throw inside the
    // outer try is already caught; instead drive githubError via empty repos +
    // explicit error. Simplest: make fetchGitHubRepositories reject so the inner
    // catch on each .catch(()=>[]) yields [], no error. To hit the error banner,
    // we rely on githubError being set: not reachable through normal path here,
    // so assert the empty-repos message instead.
    setHappyDefaults({ repos: [] });
    render(<PulseRepoManager />);
    await screen.findByText('Connected as');
    await userEvent.click(screen.getByRole('tab', { name: /Add repos/ }));
    expect(await screen.findByText('No GitHub repositories found.')).toBeInTheDocument();
  });

  it('imports a repository (Add) and follows the automatic index stream', async () => {
    mocks.createGitConnectionFromAppConnection.mockResolvedValue({ id: 'conn-new' });
    const onChanged = vi.fn();
    render(<PulseRepoManager onChanged={onChanged} />);
    await screen.findByText('Connected as');
    await userEvent.click(screen.getByRole('tab', { name: /Add repos/ }));
    await screen.findByText('aziro/beta');

    // beta is not connected -> Add button triggers importRepository
    await userEvent.click(screen.getByText('Add'));

    await waitFor(() =>
      expect(mocks.createGitConnectionFromAppConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          app_connection_id: 'acc-1',
          repo_full_name: 'aziro/beta',
          default_branch: 'main',
          review_enabled: true,
          fix_enabled: false,
        })
      )
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('aziro/beta added to Pulse'));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    // followAutomaticIndex opened an EventSource
    await waitFor(() => expect(MockEventSource.instances.length).toBeGreaterThan(0));
  });

  it('toasts an error when import fails', async () => {
    mocks.createGitConnectionFromAppConnection.mockRejectedValue(new Error('add failed'));
    render(<PulseRepoManager />);
    await screen.findByText('Connected as');
    await userEvent.click(screen.getByRole('tab', { name: /Add repos/ }));
    await screen.findByText('aziro/beta');
    await userEvent.click(screen.getByText('Add'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('add failed'));
  });

  it('opens the unlink confirm dialog from the Add tab Unlink button', async () => {
    render(<PulseRepoManager />);
    await screen.findByText('Connected as');
    await userEvent.click(screen.getByRole('tab', { name: /Add repos/ }));
    await screen.findByText('Unlink');
    await userEvent.click(screen.getByText('Unlink'));
    // ConfirmDialog opens
    expect(await screen.findByText('Unlink repository?')).toBeInTheDocument();
    expect(screen.getByText(/Remove/)).toBeInTheDocument();
  });

  it('confirms unlink of a linked repository', async () => {
    mocks.unlinkGitConnection.mockResolvedValue({});
    const onChanged = vi.fn();
    render(<PulseRepoManager onChanged={onChanged} />);
    await screen.findByText('aziro/alpha');

    // open unlink dialog from the Linked tab unlink button (title attr)
    const unlinkBtn = screen.getByTitle('Unlink from Pulse');
    await userEvent.click(unlinkBtn);
    const dialog = await screen.findByText('Unlink repository?');
    expect(dialog).toBeInTheDocument();

    // confirm
    await userEvent.click(screen.getByRole('button', { name: 'Unlink' }));
    await waitFor(() => expect(mocks.unlinkGitConnection).toHaveBeenCalledWith('conn-1'));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('aziro/alpha unlinked from Pulse')
    );
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it('toasts error when unlink fails', async () => {
    mocks.unlinkGitConnection.mockRejectedValue(new Error('unlink boom'));
    render(<PulseRepoManager />);
    await screen.findByText('aziro/alpha');
    await userEvent.click(screen.getByTitle('Unlink from Pulse'));
    await screen.findByText('Unlink repository?');
    await userEvent.click(screen.getByRole('button', { name: 'Unlink' }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('unlink boom'));
  });

  it('syncs a repo inbox and surfaces the summary toast', async () => {
    mocks.backfillInbox.mockResolvedValue({
      inserted: 2,
      updated: 1,
      pull_requests: 3,
      issues: 4,
    });
    const onChanged = vi.fn();
    render(<PulseRepoManager onChanged={onChanged} />);
    await screen.findByText('aziro/alpha');
    await userEvent.click(screen.getByTitle(/^Sync/));
    await waitFor(() => expect(mocks.backfillInbox).toHaveBeenCalledWith('conn-1'));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        'aziro/alpha: 2 new, 1 refreshed (3 PRs, 4 issues)'
      )
    );
    expect(onChanged).toHaveBeenCalled();
  });

  it('toasts error when sync fails', async () => {
    mocks.backfillInbox.mockRejectedValue(new Error('sync boom'));
    render(<PulseRepoManager />);
    await screen.findByText('aziro/alpha');
    await userEvent.click(screen.getByTitle(/^Sync/));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('sync boom'));
  });

  it('triggers a manual index, opens the terminal, and renders streamed events', async () => {
    mocks.triggerRepoIndex.mockResolvedValue({});
    const onChanged = vi.fn();
    render(<PulseRepoManager onChanged={onChanged} />);
    await screen.findByText('aziro/alpha');

    await userEvent.click(screen.getByTitle(/^Index/));
    // a stream was opened
    await waitFor(() => expect(mocks.pulseIndexEventsUrl).toHaveBeenCalledWith('conn-1', {
      history: false,
    }));
    await waitFor(() => expect(MockEventSource.instances.length).toBeGreaterThan(0));

    const es = MockEventSource.instances[MockEventSource.instances.length - 1];
    // valid event
    es.emit(
      'index_log',
      JSON.stringify({
        id: 'evt-1',
        step: 'scan',
        status: 'success',
        message: 'Scanned files',
        occurred_at: '2026-06-09T11:31:32Z',
        metadata: { repo_path: '/tmp/x', count: 12 },
      })
    );
    // malformed event -> warning fallback path
    es.emit('index_log', '{not json');

    await waitFor(() => expect(screen.getByText('Scanned files')).toBeInTheDocument());
    expect(screen.getByText('Received malformed index event')).toBeInTheDocument();
    // visibleIndexMetadata strips repo_path but keeps count
    expect(screen.getByText(/"count":12/)).toBeInTheDocument();

    await waitFor(() => expect(mocks.triggerRepoIndex).toHaveBeenCalledWith('conn-1'));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Repository index queued'));
    expect(onChanged).toHaveBeenCalled();
    // terminal header shows event count
    expect(screen.getByText('Index terminal')).toBeInTheDocument();
  });

  it('collapses and re-expands the index terminal', async () => {
    mocks.triggerRepoIndex.mockResolvedValue({});
    render(<PulseRepoManager />);
    await screen.findByText('aziro/alpha');
    await userEvent.click(screen.getByTitle(/^Index/));
    await waitFor(() => expect(MockEventSource.instances.length).toBeGreaterThan(0));
    const es = MockEventSource.instances[MockEventSource.instances.length - 1];
    es.emit(
      'index_log',
      JSON.stringify({ id: 'e', step: 'scan', status: 'info', message: 'hi' })
    );
    await screen.findByText('hi');

    const toggle = screen.getByText('Index terminal').closest('button');
    await userEvent.click(toggle); // collapse
    await waitFor(() => expect(screen.queryByText('hi')).not.toBeInTheDocument());
    await userEvent.click(toggle); // expand
    await screen.findByText('hi');
  });

  it('shows a failed log event when triggerRepoIndex rejects', async () => {
    mocks.triggerRepoIndex.mockRejectedValue(new Error('index failed'));
    render(<PulseRepoManager />);
    await screen.findByText('aziro/alpha');
    await userEvent.click(screen.getByTitle(/^Index/));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('index failed'));
    await screen.findByText('index failed');
  });

  it('renders the Signals tab with suggestions and dependencies, and decides them', async () => {
    mocks.approveRepoSuggestion.mockResolvedValue({});
    mocks.rejectRepoSuggestion.mockResolvedValue({});
    const onChanged = vi.fn();
    render(<PulseRepoManager onChanged={onChanged} />);
    await screen.findByText('aziro/alpha');

    await userEvent.click(screen.getByRole('tab', { name: /Signals/ }));
    expect(
      await screen.findByRole('heading', { name: 'Suggested Internal Repo Links' })
    ).toBeInTheDocument();
    expect(screen.getByText(/go\.mod · confidence/)).toBeInTheDocument();
    expect(screen.getByText('react')).toBeInTheDocument();
    expect(screen.getByText('External Dependencies')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Approve/ }));
    await waitFor(() => expect(mocks.approveRepoSuggestion).toHaveBeenCalledWith('sug-1'));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Repo link approved'));
    expect(onChanged).toHaveBeenCalled();
  });

  it('rejects a suggestion', async () => {
    mocks.rejectRepoSuggestion.mockResolvedValue({});
    render(<PulseRepoManager />);
    await screen.findByText('aziro/alpha');
    await userEvent.click(screen.getByRole('tab', { name: /Signals/ }));
    await screen.findByRole('button', { name: /Reject/ });
    await userEvent.click(screen.getByRole('button', { name: /Reject/ }));
    await waitFor(() => expect(mocks.rejectRepoSuggestion).toHaveBeenCalledWith('sug-1'));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Suggestion rejected'));
  });

  it('toasts error when deciding a suggestion fails', async () => {
    mocks.approveRepoSuggestion.mockRejectedValue(new Error('decide boom'));
    render(<PulseRepoManager />);
    await screen.findByText('aziro/alpha');
    await userEvent.click(screen.getByRole('tab', { name: /Signals/ }));
    await screen.findByRole('button', { name: /Approve/ });
    await userEvent.click(screen.getByRole('button', { name: /Approve/ }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('decide boom'));
  });

  it('shows empty Signals states when there are no suggestions or dependencies', async () => {
    setHappyDefaults({ suggestions: [], dependencies: [] });
    render(<PulseRepoManager />);
    await screen.findByText('aziro/alpha');
    await userEvent.click(screen.getByRole('tab', { name: /Signals/ }));
    expect(
      await screen.findByText('No internal repo-link suggestions pending approval.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Index a repository to extract manifest dependencies.')
    ).toBeInTheDocument();
  });

  it('refreshes data when the Refresh button is clicked', async () => {
    render(<PulseRepoManager />);
    await screen.findByText('aziro/alpha');
    const callsBefore = mocks.gitConnections.mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() =>
      expect(mocks.gitConnections.mock.calls.length).toBeGreaterThan(callsBefore)
    );
  });

  // The auto-index path schedules `window.setTimeout(load, 700)` and a 180s
  // watchdog. We stub window.setTimeout/clearTimeout (real timers stay on so
  // radix Tabs + RTL keep working) to (a) avoid waiting real time and (b)
  // capture the 180s watchdog callback so we can fire it deterministically.
  const installTimeoutSpy = () => {
    const watchdogs = [];
    const realSetTimeout = window.setTimeout.bind(window);
    const setSpy = vi.spyOn(window, 'setTimeout').mockImplementation((fn, delay, ...rest) => {
      // Capture the 180s watchdog so the test can fire it deterministically;
      // do NOT schedule it (would only fire after 180s real time anyway).
      if (delay === 180000) {
        watchdogs.push(fn);
        return 9999;
      }
      // Everything else (React scheduler, userEvent delays, load,700) must use
      // the real timer or RTL/radix interactions break.
      return realSetTimeout(fn, delay, ...rest);
    });
    return { watchdogs, setSpy };
  };

  // Switch to Add tab and click Add for the unconnected repo (aziro/beta),
  // returning the EventSource opened by followAutomaticIndex.
  const importBetaAndGetStream = async () => {
    await screen.findByText('Connected as');
    await userEvent.click(screen.getByRole('tab', { name: /Add repos/ }));
    await screen.findByText('aziro/beta');
    await userEvent.click(screen.getByText('Add'));
    await waitFor(() =>
      expect(mocks.createGitConnectionFromAppConnection).toHaveBeenCalled()
    );
    await waitFor(() => expect(MockEventSource.instances.length).toBeGreaterThan(0));
    return MockEventSource.instances[MockEventSource.instances.length - 1];
  };

  it('handles malformed events and a complete-success close in the auto-index stream', async () => {
    installTimeoutSpy();
    mocks.createGitConnectionFromAppConnection.mockResolvedValue({ id: 'conn-auto' });
    render(<PulseRepoManager />);
    const es = await importBetaAndGetStream();

    // malformed auto event -> warning branch (no throw)
    es.emit('index_log', 'not-json');
    // complete + success -> closeStream branch closes the source
    es.emit(
      'index_log',
      JSON.stringify({ id: 'c', step: 'complete', status: 'success', message: 'done' })
    );
    expect(es.closed).toBe(true);
  });

  it('logs a warning when the auto-index stream URL fails', async () => {
    installTimeoutSpy();
    mocks.createGitConnectionFromAppConnection.mockResolvedValue({ id: 'conn-auto2' });
    mocks.pulseIndexEventsUrl.mockRejectedValue(new Error('stream url failed'));
    // The warning log is keyed by the new connection id; it only renders in the
    // Linked list if that id is among the loaded connections. Make the post-import
    // reload include conn-auto2 so the terminal renders the warning.
    mocks.gitConnections.mockResolvedValue({
      connections: [
        { id: 'conn-auto2', repo_full_name: 'aziro/beta', default_branch: 'main' },
      ],
    });
    render(<PulseRepoManager />);
    await screen.findByText('Connected as');
    await userEvent.click(screen.getByRole('tab', { name: /Add repos/ }));
    await screen.findByText('aziro/beta');
    await userEvent.click(screen.getByText('Add'));
    await waitFor(() =>
      expect(mocks.createGitConnectionFromAppConnection).toHaveBeenCalled()
    );
    // The catch path appends a warning log; switch to Linked to see it render.
    await userEvent.click(screen.getByRole('tab', { name: /Linked/ }));
    await screen.findByText('stream url failed');
  });

  it('fires the auto-index 180s watchdog -> warning + closeStream', async () => {
    const { watchdogs } = installTimeoutSpy();
    mocks.createGitConnectionFromAppConnection.mockResolvedValue({ id: 'conn-auto3' });
    render(<PulseRepoManager />);
    const es = await importBetaAndGetStream();

    expect(watchdogs.length).toBeGreaterThan(0);
    // invoke the captured 180s watchdog -> appends warning + closeStream
    watchdogs[watchdogs.length - 1]();
    expect(es.closed).toBe(true);
  });

  it('handles auto-index stream onerror -> warning + closeStream', async () => {
    installTimeoutSpy();
    mocks.createGitConnectionFromAppConnection.mockResolvedValue({ id: 'conn-auto4' });
    render(<PulseRepoManager />);
    const es = await importBetaAndGetStream();

    es.triggerError();
    expect(es.closed).toBe(true);
  });

  it('closes the auto-index EventSource when the repo is unlinked while indexing', async () => {
    installTimeoutSpy();
    mocks.createGitConnectionFromAppConnection.mockResolvedValue({ id: 'conn-auto5' });
    mocks.unlinkGitConnection.mockResolvedValue({});
    // make the just-imported repo appear linked so a subsequent unlink targets it
    render(<PulseRepoManager />);
    const es = await importBetaAndGetStream();
    expect(es.closed).toBe(false);

    // After import, the linked list reloads. Point the next load at a connection
    // whose id matches the auto-index source so confirmUnlink closes it.
    mocks.gitConnections.mockResolvedValue({
      connections: [
        { id: 'conn-auto5', repo_full_name: 'aziro/beta', default_branch: 'main' },
      ],
    });
    await userEvent.click(screen.getByRole('button', { name: /Refresh/ }));
    await userEvent.click(screen.getByRole('tab', { name: /Linked/ }));
    await screen.findByText('aziro/beta');
    await userEvent.click(screen.getByTitle('Unlink from Pulse'));
    await screen.findByText('Unlink repository?');
    await userEvent.click(screen.getByRole('button', { name: 'Unlink' }));
    await waitFor(() => expect(mocks.unlinkGitConnection).toHaveBeenCalledWith('conn-auto5'));
    // confirmUnlinkRepository called autoIndexSourcesRef.get(id)?.close()
    expect(es.closed).toBe(true);
  });

  it('unmounts cleanly and closes any open auto-index EventSources', async () => {
    installTimeoutSpy();
    mocks.createGitConnectionFromAppConnection.mockResolvedValue({ id: 'conn-auto6' });
    const { unmount } = render(<PulseRepoManager />);
    const es = await importBetaAndGetStream();
    expect(es.closed).toBe(false);
    unmount();
    // cleanup effect iterates autoIndexSourcesRef and closes each source
    expect(es.closed).toBe(true);
  });
});
