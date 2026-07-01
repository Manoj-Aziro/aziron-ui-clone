import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseRepositoriesPanel from '../PulseRepositoriesPanel';

const mocks = vi.hoisted(() => ({
  usePulseRepos: vi.fn(),
  startGitHubConnection: vi.fn(),
  pulseApi: {
    gitConnectionBranches: vi.fn(),
    updateGitConnection: vi.fn(),
  },
}));

vi.mock('@/components/pulse/usePulseRepos', () => ({
  usePulseRepos: () => mocks.usePulseRepos(),
}));

vi.mock('@/lib/appConnections', () => ({
  startGitHubConnection: (...args) => mocks.startGitHubConnection(...args),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const makeReposState = (overrides = {}) => ({
  loading: false,
  connections: [],
  githubAccounts: [],
  githubRepos: [],
  repoIntelligence: [],
  suggestions: [],
  packageDependencies: [],
  errors: { pulse: '', github: '' },
  counts: { linked: 0, indexed: 0, available: 0, pending: 0 },
  intelligenceByRepo: new Map(),
  connectionByRepo: new Map(),
  indexLog: {},
  busy: {
    importing: '',
    unlinking: '',
    indexing: '',
    syncing: '',
  },
  actions: {
    refresh: vi.fn(),
    importRepository: vi.fn(),
    unlinkRepository: vi.fn(),
    triggerIndex: vi.fn(),
    syncRepo: vi.fn(),
    decideSuggestion: vi.fn(),
    updateConnectionBranch: vi.fn(),
    updateConnectionToggle: vi.fn(),
  },
  ...overrides,
});

describe('PulseRepositoriesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps Add repos search enabled for GitHub App repositories without OAuth accounts', () => {
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        githubAccounts: [],
        githubRepos: [
          {
            full_name: 'MsysTechnologiesllc/aziron-ui',
            name: 'aziron-ui',
            source: 'github_app',
            github_app_name: 'Aziron Pulse',
            default_branch: 'develop',
            language: 'JavaScript',
            private: true,
          },
          {
            full_name: 'MsysTechnologiesllc/frr',
            name: 'frr',
            source: 'github_app',
            github_app_name: 'Aziron Pulse',
            default_branch: 'main',
            language: 'Python',
            private: true,
          },
        ],
        counts: { linked: 0, indexed: 0, available: 2, pending: 0 },
      })
    );

    render(<PulseRepositoriesPanel />);

    fireEvent.click(screen.getAllByRole('button', { name: /Add repos/i })[0]);

    const search = screen.getByPlaceholderText('Search 2 repositories…');
    expect(search).not.toBeDisabled();

    fireEvent.change(search, { target: { value: 'aziron' } });

    expect(screen.getByText('MsysTechnologiesllc/aziron-ui')).toBeInTheDocument();
    expect(screen.queryByText('MsysTechnologiesllc/frr')).not.toBeInTheDocument();
  });

  it('matches Add repos search by language and default branch', () => {
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        githubAccounts: [{ id: 'gh-1', provider: 'github', account_email: 'dev@example.com' }],
        githubRepos: [
          {
            full_name: 'org/web',
            default_branch: 'develop',
            language: 'TypeScript',
            private: false,
          },
          {
            full_name: 'org/api',
            default_branch: 'main',
            language: 'Go',
            private: false,
          },
        ],
        counts: { linked: 0, indexed: 0, available: 2, pending: 0 },
      })
    );

    render(<PulseRepositoriesPanel />);

    fireEvent.click(screen.getAllByRole('button', { name: /Add repos/i })[0]);
    fireEvent.change(screen.getByPlaceholderText('Search 2 repositories…'), {
      target: { value: 'typescript' },
    });

    expect(screen.getByText('org/web')).toBeInTheDocument();
    expect(screen.queryByText('org/api')).not.toBeInTheDocument();
  });
});
