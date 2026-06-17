import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PulseRepoManager from '../PulseRepoManager';

const mocks = vi.hoisted(() => ({
  gitConnections: vi.fn(),
  repoIntelligence: vi.fn(),
  repoSuggestions: vi.fn(),
  packageDependencies: vi.fn(),
  createGitConnectionFromAppConnection: vi.fn(),
  triggerRepoIndex: vi.fn(),
  backfillInbox: vi.fn(),
  unlinkGitConnection: vi.fn(),
  approveRepoSuggestion: vi.fn(),
  rejectRepoSuggestion: vi.fn(),
  pulseIndexEventsUrl: vi.fn(),
  fetchAppConnections: vi.fn(),
  fetchGitHubRepositories: vi.fn(),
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
    backfillInbox: (...a) => mocks.backfillInbox(...a),
    unlinkGitConnection: (...a) => mocks.unlinkGitConnection(...a),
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

// The real Tabs drives tab state via onValueChange. Expose that to the triggers so
// clicking a tab actually switches the rendered tab content.
vi.mock('@/components/ui/tabs', () => {
  const TabsCtx = { onValueChange: null };
  return {
    Tabs: ({ children, onValueChange }) => {
      TabsCtx.onValueChange = onValueChange;
      return <div>{children}</div>;
    },
    TabsList: ({ children }) => <div>{children}</div>,
    TabsTrigger: ({ children, value }) => (
      <button data-value={value} onClick={() => TabsCtx.onValueChange?.(value)}>
        {children}
      </button>
    ),
  };
});

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm, onClose, children }) =>
    open ? (
      <div data-testid="confirm-dialog">
        {children}
        <button onClick={onConfirm}>confirm-unlink</button>
        <button onClick={onClose}>cancel-unlink</button>
      </div>
    ) : null,
}));

// EventSource stub
class FakeEventSource {
  constructor(url) {
    this.url = url;
    this.listeners = {};
    FakeEventSource.instances.push(this);
  }
  addEventListener(type, cb) {
    this.listeners[type] = cb;
  }
  close() {
    this.closed = true;
  }
  emit(type, data) {
    this.listeners[type]?.({ data });
  }
}
FakeEventSource.instances = [];

const CONNECTIONS = [
  {
    id: 'c1',
    repo_full_name: 'org/repo-a',
    default_branch: 'main',
    review_enabled: true,
    fix_enabled: false,
  },
];

const GITHUB_ACCOUNTS = [
  {
    id: 'acc1',
    provider: 'github',
    status: 'active',
    account_email: 'dev@x.com',
    metadata: { login: 'dev' },
  },
];

const GITHUB_REPOS = [
  {
    app_connection_id: 'acc1',
    full_name: 'org/repo-b',
    clone_url: 'https://github.com/org/repo-b.git',
    default_branch: 'main',
    private: false,
    language: 'Go',
    account_email: 'dev@x.com',
    html_url: 'https://github.com/org/repo-b',
  },
  {
    app_connection_id: 'acc1',
    full_name: 'org/repo-a',
    clone_url: 'https://github.com/org/repo-a.git',
    default_branch: 'main',
    private: true,
    account_email: 'dev@x.com',
  },
];

function mockHappyLoad() {
  mocks.gitConnections.mockResolvedValue({ connections: CONNECTIONS });
  mocks.repoIntelligence.mockResolvedValue({
    repositories: [
      {
        repo_full_name: 'org/repo-a',
        status: 'ready',
        file_count: 10,
        symbol_count: 20,
        link_count: 5,
        package_dependency_count: 3,
      },
    ],
  });
  mocks.repoSuggestions.mockResolvedValue({
    suggestions: [
      {
        id: 'sug1',
        source_repo_full_name: 'org/src',
        target_repo_full_name: 'org/tgt',
        manifest_path: 'go.mod',
        confidence: 0.9,
      },
    ],
  });
  mocks.packageDependencies.mockResolvedValue({
    dependencies: [
      {
        repo_snapshot_id: 'snap1',
        manifest_path: 'go.mod',
        ecosystem: 'go',
        package_name: 'github.com/x/y',
        scope: 'direct',
        version_spec: 'v1.2.3',
      },
    ],
  });
  mocks.fetchAppConnections.mockResolvedValue(GITHUB_ACCOUNTS);
  mocks.fetchGitHubRepositories.mockResolvedValue(GITHUB_REPOS);
}

describe('PulseRepoManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FakeEventSource.instances = [];
    window.EventSource = FakeEventSource;
    mocks.pulseIndexEventsUrl.mockResolvedValue('http://stream');
    mockHappyLoad();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads and renders the linked tab with connection details', async () => {
    render(<PulseRepoManager onChanged={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText('org/repo-a')).toBeInTheDocument();
    });
    expect(screen.getByText('Connected as')).toBeInTheDocument();
    expect(screen.getByText('dev@x.com')).toBeInTheDocument();
    // intelligence stats
    expect(screen.getByText('ready')).toBeInTheDocument();
    expect(screen.getByText('review on')).toBeInTheDocument();
    expect(screen.getByText('fix off')).toBeInTheDocument();
  });

  it('shows the no-account message and pulse error banner on failures', async () => {
    mocks.fetchAppConnections.mockRejectedValue(new Error('gh down'));
    mocks.gitConnections.mockRejectedValue(new Error('pulse down'));
    render(<PulseRepoManager />);
    await waitFor(() => {
      expect(screen.getByText('No GitHub account connected.')).toBeInTheDocument();
    });
    expect(screen.getByText('pulse down')).toBeInTheDocument();
  });

  it('refreshes when the refresh button is clicked', async () => {
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    mocks.gitConnections.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));
    await waitFor(() => expect(mocks.gitConnections).toHaveBeenCalled());
  });

  it('switches to the Add repos tab, searches, and imports a repo', async () => {
    const onChanged = vi.fn();
    mocks.createGitConnectionFromAppConnection.mockResolvedValue({ id: 'newconn' });
    render(<PulseRepoManager onChanged={onChanged} />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Add repos/i }));
    expect(screen.getByText('GitHub Repositories')).toBeInTheDocument();

    // repo-b is not connected → has an Add button
    const addButtons = screen.getAllByRole('button', { name: /Add/i });
    // last Add button corresponds to a repo row
    fireEvent.click(addButtons[addButtons.length - 1]);
    await waitFor(() =>
      expect(mocks.createGitConnectionFromAppConnection).toHaveBeenCalled()
    );
    expect(mocks.toastSuccess).toHaveBeenCalled();

    // search filters the list
    const search = screen.getByPlaceholderText('Search repositories');
    fireEvent.change(search, { target: { value: 'repo-b' } });
  });

  it('handles an import failure with an error toast', async () => {
    mocks.createGitConnectionFromAppConnection.mockRejectedValue(new Error('import fail'));
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Add repos/i }));
    const addButtons = screen.getAllByRole('button', { name: /Add/i });
    fireEvent.click(addButtons[addButtons.length - 1]);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('import fail'));
  });

  it('triggers an index, streams a log event, and queues the index', async () => {
    mocks.triggerRepoIndex.mockResolvedValue({});
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());

    // index button is the RefreshCcw icon button in the linked row (title "Index ...")
    const indexBtn = screen.getByTitle(/^Index/);
    fireEvent.click(indexBtn);
    await waitFor(() => expect(mocks.pulseIndexEventsUrl).toHaveBeenCalledWith('c1', { history: false }));

    const src = FakeEventSource.instances.at(-1);
    src.emit('index_log', JSON.stringify({ id: 'log1', step: 'clone', status: 'running', message: 'cloning' }));
    src.emit('index_log', '{bad json');
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Repository index queued'));
    expect(screen.getByText(/Index terminal/)).toBeInTheDocument();
  });

  it('handles an index trigger failure', async () => {
    mocks.triggerRepoIndex.mockRejectedValue(new Error('index boom'));
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle(/^Index/));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('index boom'));
  });

  it('syncs a repo inbox', async () => {
    mocks.backfillInbox.mockResolvedValue({
      inserted: 2,
      updated: 1,
      pull_requests: 1,
      issues: 1,
    });
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle(/^Sync/));
    await waitFor(() => expect(mocks.backfillInbox).toHaveBeenCalledWith('c1'));
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it('handles a sync failure', async () => {
    mocks.backfillInbox.mockRejectedValue(new Error('sync boom'));
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle(/^Sync/));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('sync boom'));
  });

  it('unlinks a repo via the confirm dialog', async () => {
    const onChanged = vi.fn();
    mocks.unlinkGitConnection.mockResolvedValue({});
    render(<PulseRepoManager onChanged={onChanged} />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle('Unlink from Pulse'));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByText('confirm-unlink'));
    await waitFor(() => expect(mocks.unlinkGitConnection).toHaveBeenCalledWith('c1'));
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it('handles an unlink failure', async () => {
    mocks.unlinkGitConnection.mockRejectedValue(new Error('unlink boom'));
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle('Unlink from Pulse'));
    fireEvent.click(screen.getByText('confirm-unlink'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('unlink boom'));
  });

  it('approves and rejects suggestions on the Signals tab', async () => {
    mocks.approveRepoSuggestion.mockResolvedValue({});
    mocks.rejectRepoSuggestion.mockResolvedValue({});
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Signals/i }));

    expect(screen.getByText(/Suggested Internal Repo Links/)).toBeInTheDocument();
    expect(screen.getByText(/External Dependencies/)).toBeInTheDocument();
    expect(screen.getByText('github.com/x/y')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Approve/i }));
    await waitFor(() => expect(mocks.approveRepoSuggestion).toHaveBeenCalledWith('sug1'));

    fireEvent.click(screen.getByRole('button', { name: /Reject/i }));
    await waitFor(() => expect(mocks.rejectRepoSuggestion).toHaveBeenCalledWith('sug1'));
  });

  it('handles a suggestion decision failure', async () => {
    mocks.approveRepoSuggestion.mockRejectedValue(new Error('decide boom'));
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Signals/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('decide boom'));
  });

  it('follows the automatic index stream after importing a repo', async () => {
    vi.useFakeTimers();
    mocks.createGitConnectionFromAppConnection.mockResolvedValue({ id: 'auto1' });
    render(<PulseRepoManager />);
    await vi.waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Add repos/i }));
    const addButtons = screen.getAllByRole('button', { name: /Add/i });
    fireEvent.click(addButtons[addButtons.length - 1]);

    // wait for createGitConnection + pulseIndexEventsUrl to resolve and the source to open
    await vi.waitFor(() => expect(mocks.createGitConnectionFromAppConnection).toHaveBeenCalled());
    await vi.waitFor(() => {
      const src = FakeEventSource.instances.find((s) => s.url === 'http://stream' && s.listeners.index_log);
      expect(src).toBeTruthy();
    });

    const autoSrc = FakeEventSource.instances.at(-1);
    // a normal log event with metadata (hidden + tmp paths filtered out, plus a visible key)
    autoSrc.emit(
      'index_log',
      JSON.stringify({
        id: 'm1',
        step: 'parse',
        status: 'success',
        message: 'parsed',
        metadata: { repo_path: '/tmp/x', files: 5, tmpish: '/var/log', visible: 'yes' },
      })
    );
    // a malformed event
    autoSrc.emit('index_log', 'not-json');
    // a completion event closes the stream
    autoSrc.emit(
      'index_log',
      JSON.stringify({ id: 'm2', step: 'complete', status: 'success', message: 'done' })
    );
    // trigger the onerror handler too
    autoSrc.onerror?.();

    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('handles a GitHub repo fetch failure and an unexpected load error', async () => {
    mocks.fetchGitHubRepositories.mockRejectedValue(new Error('gh repos down'));
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    // repo list is empty on the add tab
    fireEvent.click(screen.getByRole('button', { name: /Add repos/i }));
    expect(screen.getByText(/No GitHub repositories found/)).toBeInTheDocument();
  });

  it('toggles the index terminal log panel open and closed', async () => {
    mocks.triggerRepoIndex.mockResolvedValue({});
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByTitle(/^Index/));
    await waitFor(() => expect(mocks.pulseIndexEventsUrl).toHaveBeenCalled());
    const src = FakeEventSource.instances.at(-1);
    src.emit(
      'index_log',
      JSON.stringify({
        id: 'log1',
        step: 'clone',
        status: 'warning',
        message: 'cloning',
        metadata: { visible: 'v', repo_url: 'secret' },
        occurred_at: '2026-06-09T10:00:00Z',
      })
    );
    await waitFor(() => expect(screen.getByText(/Index terminal/)).toBeInTheDocument());
    // collapse then expand the terminal
    const toggle = screen.getByText(/Index terminal/).closest('button');
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(screen.getByText(/cloning/)).toBeInTheDocument();
  });

  it('renders empty states when nothing is connected or suggested', async () => {
    mocks.gitConnections.mockResolvedValue({ connections: [] });
    mocks.repoSuggestions.mockResolvedValue({ suggestions: [] });
    mocks.packageDependencies.mockResolvedValue({ dependencies: [] });
    mocks.fetchAppConnections.mockResolvedValue([]);
    render(<PulseRepoManager />);
    await waitFor(() =>
      expect(screen.getByText(/No repositories linked yet/)).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', { name: /Add repos/i }));
    expect(
      screen.getByText(/Connect a GitHub account to browse repositories/)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Signals/i }));
    expect(
      screen.getByText(/No internal repo-link suggestions pending approval/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Index a repository to extract manifest dependencies/)
    ).toBeInTheDocument();
  });

  it('renders failed/indexing/pending status dots and review-off/fix-on flags', async () => {
    mocks.gitConnections.mockResolvedValue({
      connections: [
        {
          id: 'c-failed',
          repo_full_name: 'org/failed-repo',
          default_branch: 'trunk',
          review_enabled: false,
          fix_enabled: true,
        },
        {
          id: 'c-pending',
          repo_full_name: 'org/pending-repo',
          default_branch: 'main',
          review_enabled: true,
          fix_enabled: false,
        },
      ],
    });
    mocks.repoIntelligence.mockResolvedValue({
      repositories: [{ repo_full_name: 'org/failed-repo', status: 'failed' }],
    });
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/failed-repo')).toBeInTheDocument());
    expect(screen.getByText('failed')).toBeInTheDocument();
    expect(screen.getByText('pending')).toBeInTheDocument();
    expect(screen.getByText('review off')).toBeInTheDocument();
    expect(screen.getByText('fix on')).toBeInTheDocument();
  });

  it('renders an already-connected repo on the Add tab and opens the unlink confirm', async () => {
    // a github repo that is already linked → shows Unlink instead of Add
    mocks.fetchGitHubRepositories.mockResolvedValue([
      {
        app_connection_id: 'acc1',
        full_name: 'org/repo-a', // matches the linked connection
        clone_url: 'https://github.com/org/repo-a.git',
        default_branch: 'main',
        private: true,
        account_email: 'dev@x.com',
        // no html_url, no language → exercises those falsy branches
      },
    ]);
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Add repos/i }));
    const unlinkBtn = screen.getByRole('button', { name: /Unlink/i });
    fireEvent.click(unlinkBtn);
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
  });

  it('renders a suggestion without a target and a dependency without a version spec', async () => {
    mocks.repoSuggestions.mockResolvedValue({
      suggestions: [
        {
          id: 'sug2',
          source_repo_full_name: 'org/src',
          target_repo_full_name: null,
          discovered_ref: 'github.com/org/ref',
          manifest_path: 'pom.xml',
          confidence: 0.5,
        },
      ],
    });
    mocks.packageDependencies.mockResolvedValue({
      dependencies: [
        {
          repo_snapshot_id: 'snap2',
          manifest_path: 'pom.xml',
          ecosystem: 'maven',
          package_name: 'com.example:lib',
          scope: 'compile',
          // no version_spec
        },
      ],
    });
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Signals/i }));
    expect(screen.getByText(/github.com\/org\/ref/)).toBeInTheDocument();
    expect(screen.getByText('com.example:lib')).toBeInTheDocument();
  });

  it('tolerates null-shaped load responses and errors without messages', async () => {
    mocks.gitConnections.mockResolvedValue(null);
    mocks.repoIntelligence.mockResolvedValue(null);
    mocks.repoSuggestions.mockResolvedValue(null);
    mocks.packageDependencies.mockResolvedValue(null);
    mocks.fetchAppConnections.mockResolvedValue([
      { id: 'acc1', provider: 'github', status: 'active', account_email: 'dev@x.com' },
    ]);
    mocks.fetchGitHubRepositories.mockResolvedValue([]);
    render(<PulseRepoManager />);
    await waitFor(() =>
      expect(screen.getByText(/No repositories linked yet/)).toBeInTheDocument()
    );
  });

  it('surfaces the GitHub error banner on the Add tab when repos fail to load', async () => {
    // fetchGitHubRepositories itself rejects inside the inner Promise.all wrapper
    mocks.fetchGitHubRepositories.mockImplementation(() => {
      throw new Error('boom');
    });
    render(<PulseRepoManager />);
    await waitFor(() => expect(screen.getByText('org/repo-a')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Add repos/i }));
    // when the GitHub fetch throws synchronously the catch sets githubError
    await waitFor(() =>
      expect(
        screen.getByText(/Unable to load repositories from the connected GitHub account/)
      ).toBeInTheDocument()
    );
  });
});
