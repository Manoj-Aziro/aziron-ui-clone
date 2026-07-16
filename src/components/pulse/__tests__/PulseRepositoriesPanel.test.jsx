import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient as render } from '../../../../tests/utils/renderWithQueryClient';
import PulseRepositoriesPanel from '../PulseRepositoriesPanel';
import { groupAvailableRepos } from '../usePulseRepos';

const mocks = vi.hoisted(() => ({
  usePulseRepos: vi.fn(),
  startGitHubConnection: vi.fn(),
  pulseApi: {
    gitConnectionBranches: vi.fn(),
    updateGitConnection: vi.fn(),
    gitConnectionSkills: vi.fn(),
    refreshGitConnectionSkills: vi.fn(),
    autonomy: vi.fn(),
    updateAutonomy: vi.fn(),
    bulkUnlinkGitConnections: vi.fn(),
  },
}));

vi.mock('@/components/pulse/usePulseRepos', async (importOriginal) => ({
  ...(await importOriginal()),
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
let mockIsAdmin = true;
vi.mock('@/hooks/use-auth', () => ({
  isAdminUser: () => mockIsAdmin,
  useAuthUser: () => ({ id: 'admin-1', role: 'admin' }),
}));

const makeReposState = (overrides = {}) => {
  const base = {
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
      bulkUnlinking: [],
      indexing: '',
      syncing: '',
    },
    actions: {
      refresh: vi.fn(),
      importRepository: vi.fn(),
      unlinkRepository: vi.fn(),
      bulkUnlinkRepositories: vi.fn(),
      triggerIndex: vi.fn(),
      syncRepo: vi.fn(),
      decideSuggestion: vi.fn(),
      updateConnectionBranch: vi.fn(),
      updateConnectionToggle: vi.fn(),
    },
    ...overrides,
  };
  // Mirrors usePulseRepos: the panel now reads the deduped list straight off the hook rather than
  // computing its own, so the mock has to produce it the same way (unless a test overrides it).
  return {
    ...base,
    availableRepos: overrides.availableRepos ?? groupAvailableRepos(base.githubRepos),
  };
};

const openAddReposTab = async () => {
  await userEvent.setup().click(screen.getByRole('tab', { name: /^Add repos(?:,|$)/i }));
};

describe('PulseRepositoriesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The Linked tab always loads the tenant-wide flow-model defaults for the global card.
    mocks.pulseApi.autonomy.mockResolvedValue({ llm_models: {} });
  });

  it('keeps Add repos search enabled for GitHub App repositories without OAuth accounts', async () => {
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

    await openAddReposTab();

    const search = screen.getByPlaceholderText('Search 2 repositories…');
    expect(search).not.toBeDisabled();

    fireEvent.change(search, { target: { value: 'aziron' } });

    expect(screen.getByText('MsysTechnologiesllc/aziron-ui')).toBeInTheDocument();
    expect(screen.queryByText('MsysTechnologiesllc/frr')).not.toBeInTheDocument();
  });

  it('matches Add repos search by language and default branch', async () => {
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

    await openAddReposTab();
    fireEvent.change(screen.getByPlaceholderText('Search 2 repositories…'), {
      target: { value: 'typescript' },
    });

    expect(screen.getByText('org/web')).toBeInTheDocument();
    expect(screen.queryByText('org/api')).not.toBeInTheDocument();
  });

  it('marks the active Add button as loading while importing a repository', async () => {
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

    await openAddReposTab();

    const addButton = screen.getByRole('button', { name: /^Add$/i });
    expect(addButton).toBeDisabled();
    expect(addButton).toHaveAttribute('data-loading', 'true');
  });

  it('keeps Add repo rows visible during background loading', async () => {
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

    await openAddReposTab();

    expect(screen.getByText('org/web')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Add$/i })).toBeInTheDocument();
  });

  it('provides count-aware accessible names for repository tabs', () => {
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        counts: { linked: 1, indexed: 1, available: 2, pending: 1 },
      })
    );

    render(<PulseRepositoriesPanel />);

    expect(screen.getByRole('tablist', { name: 'Repository views' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Linked, 1 repository' })).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Add repos, 2 repositories available' })
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Signals, 1 pending signal' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /^Add repos\s+2$/i })).not.toBeInTheDocument();
  });

  it('groups duplicate Add repos results without showing source badges', async () => {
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

    await openAddReposTab();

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

  it('pins a per-repo flow model and PATCHes the full llm_models map', async () => {
    mocks.pulseApi.gitConnectionSkills.mockResolvedValue({ skills: [], roles: {}, total: 0 });
    mocks.pulseApi.autonomy.mockResolvedValue({ llm_models: { review: 'gpt-5.5' } });
    mocks.pulseApi.updateGitConnection.mockResolvedValue({
      llm_models: { review: 'claude-opus-4-8', fix: 'claude-sonnet-4-6' },
    });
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
            llm_models: { fix: 'claude-sonnet-4-6' },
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

    // The repo's fix override renders pinned; review inherits the global default.
    const reviewTrigger = screen.getByTestId('flow-model-review');
    expect(reviewTrigger).toHaveTextContent('review: global');
    expect(screen.getByTestId('flow-model-fix')).toHaveTextContent('fix: claude-sonnet-4-6');

    // The inherit option names the global default so the choice is informed.
    fireEvent.click(reviewTrigger);
    await waitFor(() => expect(screen.getByText('Global (gpt-5.5)')).toBeInTheDocument());

    // Picking a model PATCHes the FULL map (existing fix override preserved).
    fireEvent.click(screen.getByRole('button', { name: 'claude-opus-4-8' }));
    await waitFor(() =>
      expect(mocks.pulseApi.updateGitConnection).toHaveBeenCalledWith('conn-1', {
        llm_models: { review: 'claude-opus-4-8', fix: 'claude-sonnet-4-6' },
      })
    );
    // The persisted map from the response is reflected back into panel state.
    expect(updateConnectionToggle).toHaveBeenCalledWith('conn-1', {
      llm_models: { review: 'claude-opus-4-8', fix: 'claude-sonnet-4-6' },
    });
  });

  it('pins a custom per-repo flow model from the picker', async () => {
    mocks.pulseApi.gitConnectionSkills.mockResolvedValue({ skills: [], roles: {}, total: 0 });
    mocks.pulseApi.autonomy.mockResolvedValue({ llm_models: { review: 'claude-opus-4-8' } });
    mocks.pulseApi.updateGitConnection.mockResolvedValue({
      llm_models: { review: 'claude-opus-4-9', fix: 'claude-sonnet-4-6' },
    });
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
            llm_models: { fix: 'claude-sonnet-4-6' },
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

    fireEvent.click(screen.getByTestId('flow-model-review'));
    const customInput = await screen.findByPlaceholderText('Custom model id');
    fireEvent.change(customInput, { target: { value: 'claude-opus-4-9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set' }));

    await waitFor(() =>
      expect(mocks.pulseApi.updateGitConnection).toHaveBeenCalledWith('conn-1', {
        llm_models: { review: 'claude-opus-4-9', fix: 'claude-sonnet-4-6' },
      })
    );
    expect(updateConnectionToggle).toHaveBeenCalledWith('conn-1', {
      llm_models: { review: 'claude-opus-4-9', fix: 'claude-sonnet-4-6' },
    });
  });

  it('saves a global flow-model default from the Flow models card', async () => {
    mocks.pulseApi.autonomy.mockResolvedValue({ llm_models: { fix: 'claude-sonnet-4-6' } });
    mocks.pulseApi.updateAutonomy.mockResolvedValue({
      llm_models: { fix: 'claude-sonnet-4-6', review: 'gpt-5.4' },
    });
    mocks.usePulseRepos.mockReturnValue(makeReposState());

    render(<PulseRepositoriesPanel />);

    // The card loads the persisted defaults (fix pinned, review on the Pulse default).
    await waitFor(() =>
      expect(screen.getByTestId('global-flow-model-fix')).toHaveTextContent('claude-sonnet-4-6')
    );
    const reviewTrigger = screen.getByTestId('global-flow-model-review');
    expect(reviewTrigger).toHaveTextContent('Pulse default');

    // Saving one flow PUTs the FULL map so the other defaults survive.
    fireEvent.click(reviewTrigger);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'gpt-5.4' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'gpt-5.4' }));
    await waitFor(() =>
      expect(mocks.pulseApi.updateAutonomy).toHaveBeenCalledWith({
        llm_models: { fix: 'claude-sonnet-4-6', review: 'gpt-5.4' },
      })
    );
    await waitFor(() =>
      expect(screen.getByTestId('global-flow-model-review')).toHaveTextContent('gpt-5.4')
    );
  });

  it('saves a custom global flow-model default from the Flow models card', async () => {
    mocks.pulseApi.autonomy.mockResolvedValue({ llm_models: { fix: 'claude-sonnet-4-6' } });
    mocks.pulseApi.updateAutonomy.mockResolvedValue({
      llm_models: { fix: 'claude-sonnet-4-6', review: 'claude-opus-4-9' },
    });
    mocks.usePulseRepos.mockReturnValue(makeReposState());

    render(<PulseRepositoriesPanel />);

    const reviewTrigger = await screen.findByTestId('global-flow-model-review');
    fireEvent.click(reviewTrigger);
    const customInput = await screen.findByPlaceholderText('Custom model id');
    fireEvent.change(customInput, { target: { value: 'claude-opus-4-9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set' }));

    await waitFor(() =>
      expect(mocks.pulseApi.updateAutonomy).toHaveBeenCalledWith({
        llm_models: { fix: 'claude-sonnet-4-6', review: 'claude-opus-4-9' },
      })
    );
    await waitFor(() =>
      expect(screen.getByTestId('global-flow-model-review')).toHaveTextContent('claude-opus-4-9')
    );
  });

  it('shows Select button on linked tab for admins with connections', () => {
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        connections: [
          {
            id: 'conn-1',
            provider: 'github',
            repo_full_name: 'org/app',
            default_branch: 'main',
            review_enabled: true,
          },
        ],
        counts: { linked: 1, indexed: 0, available: 0, pending: 0 },
      })
    );

    render(<PulseRepositoriesPanel />);

    expect(screen.getByRole('button', { name: /Select/i })).toBeInTheDocument();
  });

  it('enters bulk select mode showing checkboxes and Cancel button', () => {
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        connections: [
          {
            id: 'conn-1',
            provider: 'github',
            repo_full_name: 'org/app',
            default_branch: 'main',
            review_enabled: true,
          },
        ],
        counts: { linked: 1, indexed: 0, available: 0, pending: 0 },
      })
    );

    render(<PulseRepositoriesPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Select/i }));

    expect(screen.getByRole('button', { name: /Cancel/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Select$/ })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Select org\/app/i })).toBeInTheDocument();
  });

  it('shows Unlink button with count when repos are selected', () => {
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        connections: [
          {
            id: 'conn-1',
            provider: 'github',
            repo_full_name: 'org/app',
            default_branch: 'main',
            review_enabled: true,
          },
          {
            id: 'conn-2',
            provider: 'github',
            repo_full_name: 'org/web',
            default_branch: 'main',
            review_enabled: true,
          },
        ],
        counts: { linked: 2, indexed: 0, available: 0, pending: 0 },
      })
    );

    render(<PulseRepositoriesPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Select/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Select org\/app/i }));

    expect(screen.getByRole('button', { name: /Unlink \(1\)/i })).toBeInTheDocument();
  });

  it('selects all repos with the select all checkbox', () => {
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        connections: [
          {
            id: 'conn-1',
            provider: 'github',
            repo_full_name: 'org/app',
            default_branch: 'main',
            review_enabled: true,
          },
          {
            id: 'conn-2',
            provider: 'github',
            repo_full_name: 'org/web',
            default_branch: 'main',
            review_enabled: true,
          },
        ],
        counts: { linked: 2, indexed: 0, available: 0, pending: 0 },
      })
    );

    render(<PulseRepositoriesPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Select/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Select all repositories/i }));

    expect(screen.getByRole('button', { name: /Unlink \(2\)/i })).toBeInTheDocument();
    expect(screen.getByText('All selected')).toBeInTheDocument();
  });

  it('opens ConfirmDialog and calls bulkUnlinkRepositories on confirm', async () => {
    const bulkUnlinkRepositories = vi.fn().mockResolvedValue(undefined);
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        connections: [
          {
            id: 'conn-1',
            provider: 'github',
            repo_full_name: 'org/app',
            default_branch: 'main',
            review_enabled: true,
          },
        ],
        counts: { linked: 1, indexed: 0, available: 0, pending: 0 },
        actions: {
          ...makeReposState().actions,
          bulkUnlinkRepositories,
        },
      })
    );

    render(<PulseRepositoriesPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Select/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Select org\/app/i }));
    fireEvent.click(screen.getByRole('button', { name: /Unlink \(1\)/i }));

    expect(screen.getByText('Unlink 1 repository?')).toBeInTheDocument();
    expect(screen.getByText(/Remove/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Unlink$/i }));

    await waitFor(() => expect(bulkUnlinkRepositories).toHaveBeenCalledWith(['conn-1']));
  });

  it('does not show Select button for non-admins', () => {
    mockIsAdmin = false;
    mocks.usePulseRepos.mockReturnValue(
      makeReposState({
        connections: [
          {
            id: 'conn-1',
            provider: 'github',
            repo_full_name: 'org/app',
            default_branch: 'main',
            review_enabled: true,
          },
        ],
        counts: { linked: 1, indexed: 0, available: 0, pending: 0 },
      })
    );

    render(<PulseRepositoriesPanel />);

    expect(screen.queryByRole('button', { name: /Select/i })).not.toBeInTheDocument();

    mockIsAdmin = true;
  });
});
