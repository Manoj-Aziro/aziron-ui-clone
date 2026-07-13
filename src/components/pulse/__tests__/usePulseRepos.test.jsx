import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { usePulseRepos } from '../usePulseRepos';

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

    const { result } = renderHook(() => usePulseRepos());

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
});
