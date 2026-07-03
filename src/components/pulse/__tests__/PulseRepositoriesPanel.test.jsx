import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseRepositoriesPanel from '../PulseRepositoriesPanel';

const mocks = vi.hoisted(() => ({
  usePulseRepos: vi.fn(),
  startGitHubConnection: vi.fn(),
  pulseApi: {
    gitConnectionBranches: vi.fn(),
    updateGitConnection: vi.fn(),
    gitConnectionSkills: vi.fn(),
    refreshGitConnectionSkills: vi.fn(),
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

// The panel reads the auth user to gate admin-only affordances (the manual "Add repo" button; a
// non-admin's accessible repos link automatically). These repo-management tests exercise that admin
// Add flow, so render as an admin.
vi.mock('@/hooks/use-auth', () => ({
  isAdminUser: () => true,
  useAuthUser: () => ({ id: 'admin-1', role: 'admin' }),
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

  it('marks the active Add button as loading while importing a repository', () => {
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        githubAccounts: [{ id: 'gh-1', provider: 'github', account_email: 'dev@example.com' }],
        githubRepos: [
          {
            full_name: 'org/web',
            app_connection_id: 'gh-1',
            source: 'oauth',
            default_branch: 'main',
            language: 'TypeScript',
            private: true,
          },
        ],
        counts: { linked: 0, indexed: 0, available: 1, pending: 0 },
        busy: {
          importing: 'org/web',
          unlinking: '',
          indexing: '',
          syncing: '',
        },
      })
    );

    render(<PulseRepositoriesPanel />);

    fireEvent.click(screen.getAllByRole('button', { name: /Add repos/i })[0]);

    const addButton = screen.getByRole('button', { name: /^Add$/i });
    expect(addButton).toBeDisabled();
    expect(addButton).toHaveAttribute('data-loading', 'true');
  });

  it('keeps Add repo rows visible during background loading', () => {
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        loading: true,
        githubAccounts: [{ id: 'gh-1', provider: 'github', account_email: 'dev@example.com' }],
        githubRepos: [
          {
            full_name: 'org/web',
            app_connection_id: 'gh-1',
            source: 'oauth',
            default_branch: 'main',
            language: 'TypeScript',
            private: true,
          },
        ],
        counts: { linked: 0, indexed: 0, available: 1, pending: 0 },
      })
    );

    render(<PulseRepositoriesPanel />);

    fireEvent.click(screen.getAllByRole('button', { name: /Add repos/i })[0]);

    expect(screen.getByText('org/web')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Add$/i })).toBeInTheDocument();
  });

  it('groups duplicate Add repos results without showing source badges', () => {
    const importRepository = vi.fn();
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        githubAccounts: [
          { id: 'gh-1', provider: 'github', account_email: 'dev-one@example.com' },
          { id: 'gh-2', provider: 'github', account_email: 'dev-two@example.com' },
        ],
        githubRepos: [
          {
            full_name: 'MsysTechnologiesllc/aziron-invoice',
            app_connection_id: 'gh-1',
            github_account_email: 'dev-one@example.com',
            source: 'oauth',
            default_branch: 'main',
            language: 'JavaScript',
            private: true,
          },
          {
            full_name: 'msystechnologiesllc/aziron-invoice',
            app_connection_id: 'gh-2',
            github_account_email: 'dev-two@example.com',
            source: 'oauth',
            default_branch: 'main',
            language: 'JavaScript',
            private: true,
          },
          {
            full_name: 'MsysTechnologiesllc/aziron-invoice',
            source: 'github_app',
            github_app_id: 'app-1',
            github_app_name: 'Aziron Pulse',
            default_branch: 'main',
            language: 'JavaScript',
            private: true,
          },
          {
            full_name: 'MsysTechnologiesllc/aziron-ui',
            source: 'github_app',
            github_app_id: 'app-1',
            github_app_name: 'Aziron Pulse',
            default_branch: 'develop',
            language: 'JavaScript',
            private: true,
          },
        ],
        counts: { linked: 0, indexed: 0, available: 4, pending: 0 },
        actions: {
          ...makeReposState().actions,
          importRepository,
        },
      })
    );

    render(<PulseRepositoriesPanel />);

    fireEvent.click(screen.getAllByRole('button', { name: /Add repos/i })[0]);

    const search = screen.getByPlaceholderText('Search 2 repositories…');
    fireEvent.change(search, { target: { value: 'MsysTechnologiesllc/aziron-invoice' } });

    expect(screen.getAllByText('MsysTechnologiesllc/aziron-invoice')).toHaveLength(1);
    expect(screen.queryByText('MsysTechnologiesllc/aziron-ui')).not.toBeInTheDocument();
    expect(screen.getAllByText('dev-one@example.com')).toHaveLength(1);
    expect(screen.getAllByText('dev-two@example.com')).toHaveLength(1);
    expect(screen.queryByText('GitHub App · Aziron Pulse')).not.toBeInTheDocument();
    expect(screen.queryByText('+2')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Add$/i }));

    expect(importRepository).toHaveBeenCalledWith(
      expect.objectContaining({
        full_name: 'MsysTechnologiesllc/aziron-invoice',
        github_app_id: 'app-1',
        source: 'github_app',
      })
    );
  });

  it('toggles the per-repo risk auto-calibration chip', async () => {
    mocks.pulseApi.updateGitConnection.mockResolvedValue({});
    mocks.pulseApi.gitConnectionSkills.mockResolvedValue({ skills: [], roles: {}, total: 0 });
    const updateConnectionToggle = vi.fn();
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        connections: [
          {
            id: 'conn-1',
            provider: 'github',
            repo_full_name: 'org/app',
            repo_url: 'https://github.com/org/app',
            default_branch: 'develop',
            review_enabled: true,
            rca_enabled: true,
            fix_enabled: false,
            risk_autocalibrate_enabled: false,
          },
        ],
        counts: { linked: 1, indexed: 0, available: 0, pending: 0 },
        actions: {
          ...makeReposState().actions,
          updateConnectionToggle,
        },
      })
    );

    render(<PulseRepositoriesPanel />);

    // Renders off by default alongside the review/rca/fix chips…
    const chip = screen.getByRole('button', { name: /auto-cal off/i });
    fireEvent.click(chip);

    // …and a click PATCHes the per-repo flag and reflects it back into panel state.
    await waitFor(() =>
      expect(mocks.pulseApi.updateGitConnection).toHaveBeenCalledWith('conn-1', {
        risk_autocalibrate_enabled: true,
      })
    );
    expect(updateConnectionToggle).toHaveBeenCalledWith('conn-1', {
      risk_autocalibrate_enabled: true,
    });
  });
});
