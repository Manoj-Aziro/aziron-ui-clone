import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseChangesDiff from '../PulseChangesDiff';

const mocks = vi.hoisted(() => ({
  getChanges: vi.fn(),
  getBranches: vi.fn(),
  raiseFixPR: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    getChanges: (...a) => mocks.getChanges(...a),
    getBranches: (...a) => mocks.getBranches(...a),
    raiseFixPR: (...a) => mocks.raiseFixPR(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...a) => mocks.toastSuccess(...a),
    error: (...a) => mocks.toastError(...a),
  },
}));

// Render the popover content inline so the branch combobox list is exercised.
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

describe('PulseChangesDiff', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBranches.mockResolvedValue({
      branches: [
        { name: 'main', sha: 'abc1234', committed_at: '2026-06-09T10:00:00Z', is_default: true },
        { name: 'develop', sha: 'def5678', committed_at: '2026-06-08T10:00:00Z' },
      ],
    });
  });

  it('renders the file list and unified diff from getChanges', async () => {
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [
        { path: 'internal/auth/registry.go', status: 'modified', additions: 5, deletions: 2 },
      ],
      diffs: [
        {
          path: 'internal/auth/registry.go',
          unified: '@@ -41,3 +41,4 @@\n-  old line\n+  new line\n   ctx',
        },
      ],
    });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => {
      expect(screen.getAllByText('internal/auth/registry.go').length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/new line/)).toBeInTheDocument();
    expect(screen.getByText(/read straight from GitHub/i)).toBeInTheDocument();
  });

  it('shows an empty state when there are no changes yet', async () => {
    mocks.getChanges.mockResolvedValue({ base: 'main', head: 'ai/fix-1', files: [], diffs: [] });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => {
      expect(screen.getByText(/No changes vs this branch/i)).toBeInTheDocument();
    });
  });

  it('shows an error pane when loading the diff fails', async () => {
    mocks.getChanges.mockRejectedValue(new Error('compare failed'));
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => {
      expect(screen.getByText("Couldn't load changes")).toBeInTheDocument();
    });
    expect(screen.getByText('compare failed')).toBeInTheDocument();
  });

  it('renders diff line types (hunk header, additions, deletions) and switches files', async () => {
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [
        { path: 'a.go', status: 'modified', additions: 3, deletions: 1 },
        { path: 'b.go', status: 'modified', additions: 0, deletions: 0 },
      ],
      diffs: [
        {
          path: 'a.go',
          unified: '@@ -1,2 +1,3 @@\n+added line\n-removed line\n+++ b/a.go\n--- a/a.go\n context',
        },
        { path: 'b.go', unified: '' },
      ],
    });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => {
      expect(screen.getAllByText('a.go').length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/added line/)).toBeInTheDocument();
    expect(screen.getByText(/removed line/)).toBeInTheDocument();

    // switch to the second file → empty-diff fallback inside DiffBody
    fireEvent.click(screen.getByRole('button', { name: /b\.go/ }));
    expect(screen.getByText(/No diff for this file/i)).toBeInTheDocument();
  });

  it('renders the branch combobox, filters it, and re-targets the base', async () => {
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [{ path: 'a.go', status: 'modified', additions: 1, deletions: 0 }],
      diffs: [{ path: 'a.go', unified: '@@\n+x' }],
    });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => {
      expect(screen.getAllByText('a.go').length).toBeGreaterThan(0);
    });
    // search box filters branches (the list item for develop survives the filter)
    const search = screen.getByPlaceholderText(/Search branches/i);
    fireEvent.change(search, { target: { value: 'develop' } });
    expect(screen.getByText('develop')).toBeInTheDocument();

    // no-match branch
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByText(/No branches match/i)).toBeInTheDocument();

    // selecting a branch re-runs getChanges with the new base
    fireEvent.change(search, { target: { value: '' } });
    mocks.getChanges.mockClear();
    fireEvent.click(screen.getByText('develop'));
    await waitFor(() => {
      expect(mocks.getChanges).toHaveBeenCalledWith('s1', 'develop');
    });
  });

  it('tolerates a names-only branches shape', async () => {
    mocks.getBranches.mockResolvedValue({ branches: ['main', 'feature'] });
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [{ path: 'a.go', additions: 1, deletions: 0 }],
      diffs: [{ path: 'a.go', unified: '@@\n+x' }],
    });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => {
      expect(screen.getByText('feature')).toBeInTheDocument();
    });
  });

  it('handles a getBranches failure (empty picker)', async () => {
    mocks.getBranches.mockRejectedValue(new Error('no branches'));
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [{ path: 'a.go', additions: 1, deletions: 0 }],
      diffs: [{ path: 'a.go', unified: '@@\n+x' }],
    });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => {
      expect(screen.getAllByText('a.go').length).toBeGreaterThan(0);
    });
  });

  it('raises a PR successfully and opens the URL', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    mocks.raiseFixPR.mockResolvedValue({ pr_url: 'https://github.com/x/y/pull/9' });
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [{ path: 'a.go', additions: 1, deletions: 0 }],
      diffs: [{ path: 'a.go', unified: '@@\n+x' }],
    });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Raise PR/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Raise PR/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Pull request opened'));
    expect(openSpy).toHaveBeenCalledWith('https://github.com/x/y/pull/9', '_blank', 'noopener');
    openSpy.mockRestore();
  });

  it('reports when the PR was not opened', async () => {
    mocks.raiseFixPR.mockResolvedValue({ pr_opened: false, reason: 'no remote' });
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [{ path: 'a.go', additions: 1, deletions: 0 }],
      diffs: [{ path: 'a.go', unified: '@@\n+x' }],
    });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Raise PR/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Raise PR/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('PR not opened — no remote')
    );
  });

  it('falls back to a generic success when no pr_url is returned', async () => {
    mocks.raiseFixPR.mockResolvedValue({});
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [{ path: 'a.go', additions: 1, deletions: 0 }],
      diffs: [{ path: 'a.go', unified: '@@\n+x' }],
    });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Raise PR/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Raise PR/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Pull request requested')
    );
  });

  it('reports a raise-PR failure', async () => {
    mocks.raiseFixPR.mockRejectedValue(new Error('pr boom'));
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [{ path: 'a.go', additions: 1, deletions: 0 }],
      diffs: [{ path: 'a.go', unified: '@@\n+x' }],
    });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Raise PR/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Raise PR/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('pr boom'));
  });

  it('hides the PR button, branch picker, and uses a custom source label', async () => {
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [{ path: 'a.go', additions: 1, deletions: 0 }],
      diffs: [{ path: 'a.go', unified: '@@\n+x' }],
    });
    render(
      <PulseChangesDiff
        sessionId="s1"
        hidePR
        hideBranchPicker
        sourceLabel="Local runner diff"
      />
    );
    await waitFor(() => {
      expect(screen.getAllByText('a.go').length).toBeGreaterThan(0);
    });
    expect(screen.queryByRole('button', { name: /Raise PR/i })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Search branches/i)).not.toBeInTheDocument();
    expect(screen.getByText('Local runner diff')).toBeInTheDocument();
  });
});
