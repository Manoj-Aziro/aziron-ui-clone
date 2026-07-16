import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';
import { RepoSkillsRow } from '../PulseRepositoriesPanel';

const mocks = vi.hoisted(() => ({
  pulseApi: {
    gitConnectionSkills: vi.fn(),
    refreshGitConnectionSkills: vi.fn(),
  },
  usePulseRepos: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({ pulseApi: mocks.pulseApi }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/components/pulse/usePulseRepos', () => ({
  usePulseRepos: () => mocks.usePulseRepos(),
}));
vi.mock('@/lib/appConnections', () => ({ startGitHubConnection: vi.fn() }));
vi.mock('@/hooks/use-auth', () => ({
  isAdminUser: () => false,
  useAuthUser: () => ({ id: 'u-1', role: 'user' }),
}));

const CATALOG = {
  total: 3,
  skills: [],
  roles: {
    qa: {
      slug: 'ut-triage',
      name: 'UT Triage',
      description: 'Coverage triage guidance',
      path: '.agents/skills/ut-triage/SKILL.md',
    },
    rca: {
      slug: 'rca-playbook',
      name: 'RCA Playbook',
      description: '',
      path: '.claude/skills/rca/SKILL.md',
    },
  },
};

describe('RepoSkillsRow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('renders the mapped role→skill chips from the skills catalog', async () => {
    mocks.pulseApi.gitConnectionSkills.mockResolvedValue(CATALOG);
    renderWithQueryClient(<RepoSkillsRow repo={{ id: 'conn-1' }} />);

    expect(screen.getByText('Agent skills')).toBeInTheDocument();
    const qaChip = await screen.findByTestId('repo-skill-qa');
    expect(qaChip).toHaveTextContent('ut-triage');
    expect(screen.getByTestId('repo-skill-rca')).toHaveTextContent('rca-playbook');
    // 3 discovered, 2 mapped → "+1 more"
    expect(screen.getByText('+1 more')).toBeInTheDocument();
    expect(mocks.pulseApi.gitConnectionSkills).toHaveBeenCalledWith('conn-1');
  });

  it('starts PR review unselected and lists the available rulebook files', async () => {
    mocks.pulseApi.gitConnectionSkills.mockResolvedValue({
      ...CATALOG,
      rulebook_files: [
        '.pulse/.rulebook/security.md',
        '.pulse/.rulebook/rules.md',
        '.pulse/.rulebook/frontend.md',
        '.agents/skills/ignored/SKILL.md',
      ],
      roles: {
        ...CATALOG.roles,
        pr_review: {
          slug: 'em-pr-review-throughput',
          name: 'PR Review Throughput',
          description: 'Review throughput guidance',
          path: '.agents/skills/em-pr-review-throughput/SKILL.md',
        },
      },
    });
    renderWithQueryClient(<RepoSkillsRow repo={{ id: 'conn-1' }} />);

    await screen.findByTestId('repo-skill-qa');
    expect(screen.queryByTestId('repo-skill-pr_review')).not.toBeInTheDocument();

    const rulebookSelect = screen.getByTestId('pr-review-rulebook-select');
    expect(rulebookSelect).toHaveTextContent('select rules');
    expect(rulebookSelect).not.toHaveTextContent('em-pr-review-throughput');
    expect(rulebookSelect.querySelector('svg')).toHaveClass('group-data-[state=open]:rotate-180');

    fireEvent.click(rulebookSelect);
    expect(await screen.findByRole('button', { name: 'rules.md' })).toBeInTheDocument();
    expect(rulebookSelect).toHaveAttribute('data-state', 'open');
    const rulebookSearch = screen.getByRole('textbox', { name: 'Search rulebooks' });
    expect(rulebookSearch).toHaveFocus();
    expect(screen.getByRole('button', { name: 'rules.md' })).toHaveClass('min-h-9');
    expect(screen.getByRole('button', { name: 'frontend.md' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'security.md' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'SKILL.md' })).not.toBeInTheDocument();

    fireEvent.change(rulebookSearch, { target: { value: 'security' } });
    expect(screen.queryByRole('button', { name: 'rules.md' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'frontend.md' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'security.md' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'security.md' }));

    expect(rulebookSelect).toHaveTextContent('security.md');
    expect(screen.getByTitle('.pulse/.rulebook/security.md')).toHaveTextContent('security.md');
    expect(mocks.pulseApi.refreshGitConnectionSkills).not.toHaveBeenCalled();

    fireEvent.click(rulebookSelect);
    expect(screen.queryByRole('button', { name: 'security.md' })).not.toBeInTheDocument();
    const selectedOption = screen.getByTestId('selected-rulebook-option');
    expect(selectedOption).toHaveClass('bg-muted/70');
    expect(selectedOption).toHaveClass('min-h-9');
    expect(within(selectedOption).getByText('security.md')).toBeInTheDocument();
    fireEvent.click(
      within(selectedOption).getByRole('button', { name: 'Clear selected rulebook' })
    );
    expect(rulebookSelect).toHaveTextContent('select rules');

    fireEvent.click(rulebookSelect);
    expect(await screen.findByRole('button', { name: 'security.md' })).toBeInTheDocument();
  });

  it('only shows rulebook search when the folder contains multiple files', async () => {
    mocks.pulseApi.gitConnectionSkills.mockResolvedValue({
      ...CATALOG,
      rulebook_files: ['.pulse/.rulebook/rules.md'],
    });
    renderWithQueryClient(<RepoSkillsRow repo={{ id: 'conn-1' }} />);

    const rulebookSelect = await screen.findByTestId('pr-review-rulebook-select');
    fireEvent.click(rulebookSelect);

    expect(screen.getByRole('button', { name: 'rules.md' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Search rulebooks' })).not.toBeInTheDocument();
  });

  it('serves the cached catalog on remount instead of refetching (e.g. switching Settings tabs)', async () => {
    mocks.pulseApi.gitConnectionSkills.mockResolvedValue(CATALOG);
    const { unmount, queryClient } = renderWithQueryClient(
      <RepoSkillsRow repo={{ id: 'conn-1' }} />
    );
    await screen.findByTestId('repo-skill-qa');
    unmount();

    renderWithQueryClient(<RepoSkillsRow repo={{ id: 'conn-1' }} />, { client: queryClient });
    expect(await screen.findByTestId('repo-skill-qa')).toHaveTextContent('ut-triage');

    expect(mocks.pulseApi.gitConnectionSkills).toHaveBeenCalledTimes(1);
  });

  it('shows an honest empty state and rescans on demand', async () => {
    mocks.pulseApi.gitConnectionSkills.mockResolvedValue({ skills: [], roles: {}, total: 0 });
    mocks.pulseApi.refreshGitConnectionSkills.mockResolvedValue(CATALOG);
    renderWithQueryClient(<RepoSkillsRow repo={{ id: 'conn-1' }} />);

    expect(await screen.findByText('none detected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /rescan agent skills/i }));
    await waitFor(() => {
      expect(screen.getByTestId('repo-skill-qa')).toHaveTextContent('ut-triage');
    });
    expect(mocks.pulseApi.refreshGitConnectionSkills).toHaveBeenCalledWith('conn-1');
  });

  it('degrades to the empty catalog when the fetch fails', async () => {
    mocks.pulseApi.gitConnectionSkills.mockRejectedValue(new Error('boom'));
    renderWithQueryClient(<RepoSkillsRow repo={{ id: 'conn-1' }} />);
    expect(await screen.findByText('none detected')).toBeInTheDocument();
  });
});
