import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { groupAvailableRepos, repoIdentity, usePulseRepos } from '../usePulseRepos';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

const mocks = vi.hoisted(() => ({
  appConnections: {
    fetchAppConnections: vi.fn(),
    fetchGitHubAppRepositories: vi.fn(),
    fetchGitHubRepositories: vi.fn(),
    getGitHubAppConfigs: vi.fn(),
  },
  pulseApi: {
    gitConnections: vi.fn(),
    repoIntelligence: vi.fn(),
    repoSuggestions: vi.fn(),
    packageDependencies: vi.fn(),
    createGitConnectionFromAppConnection: vi.fn(),
    createGitConnectionFromGitHubApp: vi.fn(),
    createGitConnectionFromGerrit: vi.fn(),
    gerritProjects: vi.fn(),
    syncGerritProjects: vi.fn(),
    syncGitConnectionsFromGitHubApp: vi.fn(),
  },
  pulseIndexEventsUrl: vi.fn(),
}));

vi.mock('@/lib/appConnections', () => mocks.appConnections);

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
  pulseIndexEventsUrl: mocks.pulseIndexEventsUrl,
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe('usePulseRepos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.EventSource = vi.fn(() => ({
      addEventListener: vi.fn(),
      close: vi.fn(),
    }));

    mocks.appConnections.fetchAppConnections.mockResolvedValue([
      {
        id: 'gh-1',
        provider: 'github',
        status: 'active',
        account_email: 'dev@example.com',
      },
    ]);
    mocks.appConnections.fetchGitHubRepositories.mockResolvedValue([
      {
        full_name: 'org/web',
        app_connection_id: 'gh-1',
        default_branch: 'main',
        private: true,
        language: 'TypeScript',
      },
    ]);
    mocks.appConnections.getGitHubAppConfigs.mockResolvedValue([]);
    // fetchGitHubAppRepositories returns { repositories, githubConnectionRequired } (not a bare
    // array); usePulseRepos destructures .repositories from it.
    mocks.appConnections.fetchGitHubAppRepositories.mockResolvedValue({
      repositories: [],
      githubConnectionRequired: false,
    });

    mocks.pulseApi.gitConnections.mockResolvedValue({ connections: [] });
    mocks.pulseApi.repoIntelligence.mockResolvedValue({ repositories: [] });
    mocks.pulseApi.repoSuggestions.mockResolvedValue({ suggestions: [] });
    mocks.pulseApi.packageDependencies.mockResolvedValue({ dependencies: [] });
    // No Gerrit server configured in these tests: the picker call returns no projects (and no
    // `count`), so gerritConfigured stays false and no Gerrit sync runs.
    mocks.pulseApi.gerritProjects.mockResolvedValue({ repositories: [] });
    mocks.pulseApi.syncGerritProjects.mockResolvedValue({});
    mocks.pulseApi.syncGitConnectionsFromGitHubApp.mockResolvedValue({});
    mocks.pulseIndexEventsUrl.mockResolvedValue('/pulse-index-events');
  });

  it('marks an imported repository linked without refreshing the full repo list', async () => {
    mocks.pulseApi.createGitConnectionFromAppConnection.mockResolvedValue({
      id: 'conn-1',
      repo_full_name: 'org/web',
      default_branch: 'main',
      review_enabled: true,
      fix_enabled: false,
    });

    const { result } = renderHook(() => usePulseRepos(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.githubRepos).toHaveLength(1);

    await act(async () => {
      await result.current.actions.importRepository(result.current.githubRepos[0]);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.connections).toEqual([
      expect.objectContaining({
        id: 'conn-1',
        repo_full_name: 'org/web',
      }),
    ]);
    expect(mocks.pulseApi.gitConnections).toHaveBeenCalledTimes(1);
  });

  it('auto-syncs a newly discoverable GitHub App repo once, and does not re-link it on a later refetch', async () => {
    mocks.appConnections.fetchAppConnections.mockResolvedValue([]);
    mocks.appConnections.fetchGitHubRepositories.mockResolvedValue([]);
    mocks.appConnections.getGitHubAppConfigs.mockResolvedValue([
      { app_id: 'app-1', installed: true, app_name: 'MyApp' },
    ]);
    mocks.appConnections.fetchGitHubAppRepositories.mockResolvedValue({
      repositories: [
        {
          full_name: 'org/app-repo',
          clone_url: 'https://github.com/org/app-repo.git',
          default_branch: 'main',
        },
      ],
      githubConnectionRequired: false,
    });

    // First call is the queryFn's read; every call after the sync mutation reflects the repo
    // as already linked (what the real backend would return once the link exists).
    mocks.pulseApi.gitConnections.mockResolvedValueOnce({ connections: [] }).mockResolvedValue({
      connections: [{ id: 'conn-1', repo_full_name: 'org/app-repo', default_branch: 'main' }],
    });

    const { result } = renderHook(() => usePulseRepos(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() =>
      expect(mocks.pulseApi.syncGitConnectionsFromGitHubApp).toHaveBeenCalledTimes(1)
    );
    expect(mocks.pulseApi.syncGitConnectionsFromGitHubApp).toHaveBeenCalledWith([
      expect.objectContaining({ github_app_id: 'app-1', repo_full_name: 'org/app-repo' }),
    ]);
    await waitFor(() =>
      expect(result.current.connections).toEqual([
        expect.objectContaining({ id: 'conn-1', repo_full_name: 'org/app-repo' }),
      ])
    );

    // An explicit refetch re-runs the (read-only) queryFn, but the repo is already linked, so
    // auto-sync must not fire the link mutation again.
    await act(async () => {
      await result.current.actions.refresh();
    });

    expect(mocks.pulseApi.syncGitConnectionsFromGitHubApp).toHaveBeenCalledTimes(1);
  });

  it('dedupes the available-repo count across GitHub App, OAuth, and Gerrit sources', async () => {
    mocks.appConnections.fetchGitHubRepositories.mockResolvedValue([
      // Same repo as the GitHub App install below, reachable a second way — must not double count.
      { full_name: 'org/web', app_connection_id: 'gh-1' },
      { full_name: 'org/mobile', app_connection_id: 'gh-1' },
    ]);
    mocks.appConnections.getGitHubAppConfigs.mockResolvedValue([
      { app_id: 'app-1', installed: true, app_name: 'MyApp' },
    ]);
    mocks.appConnections.fetchGitHubAppRepositories.mockResolvedValue({
      repositories: [{ full_name: 'org/web' }, { full_name: 'org/api' }],
      githubConnectionRequired: false,
    });
    // Case differs from the GitHub App entry ("org/api" vs "ORG/API"); identity is case-insensitive.
    mocks.pulseApi.gerritProjects.mockResolvedValue({
      repositories: [{ full_name: 'ORG/API' }, { full_name: 'org/gerrit-only' }],
      count: 2,
    });

    const { result } = renderHook(() => usePulseRepos(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    // Unique identities: org/web, org/mobile, org/api, org/gerrit-only.
    expect(result.current.counts.available).toBe(4);
    expect(result.current.availableRepos).toHaveLength(4);
  });

  it('still counts repos from the sources that succeed when the GitHub App source fails entirely', async () => {
    mocks.appConnections.getGitHubAppConfigs.mockRejectedValue(new Error('GitHub App API down'));
    mocks.appConnections.fetchGitHubRepositories.mockResolvedValue([
      { full_name: 'org/web', app_connection_id: 'gh-1' },
    ]);
    mocks.pulseApi.gerritProjects.mockResolvedValue({
      repositories: [{ full_name: 'org/gerrit-only' }],
      count: 1,
    });

    const { result } = renderHook(() => usePulseRepos(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    // GitHub App source contributed nothing, but OAuth + Gerrit still contribute — not zero.
    expect(result.current.counts.available).toBe(2);
  });
});

describe('groupAvailableRepos', () => {
  it('collapses the same repo identity seen through multiple sources into one entry', () => {
    const grouped = groupAvailableRepos([
      { full_name: 'org/web', source: 'oauth' },
      { full_name: 'ORG/WEB', source: 'github_app', github_app_id: 'app-1' },
      { full_name: 'org/api', source: 'gerrit' },
    ]);

    expect(grouped).toHaveLength(2);
    // The github_app copy wins when the same repo is also reachable another way — it carries the
    // app_id linking needs.
    expect(grouped.find((r) => repoIdentity(r) === 'org/web').source).toBe('github_app');
  });

  it('drops entries with no usable identity instead of counting them', () => {
    const grouped = groupAvailableRepos([{ full_name: '' }, { full_name: '  ' }, {}]);
    expect(grouped).toHaveLength(0);
  });
});
