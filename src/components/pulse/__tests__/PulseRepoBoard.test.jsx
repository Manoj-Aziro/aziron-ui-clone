import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PulseRepoBoard from '../PulseRepoBoard';

const PR_ITEM = {
  id: 'i1',
  title: 'Fix auth bug',
  item_type: 'pull_request',
  status: 'new',
  assignee: 'alice',
  created_at: '2026-06-09T10:00:00Z',
  html_url: 'https://github.com/x/y/pull/1',
  labels: ['p0'],
};

const ISSUE_ITEM = {
  id: 'i2',
  title: 'Investigate flake',
  item_type: 'issue',
  status: 'queued',
  author: 'bob',
  created_at: '2026-06-08T10:00:00Z',
  labels: [],
};

const GROUPS = [
  { repo: 'org/repo-a', items: [PR_ITEM, ISSUE_ITEM] },
  { repo: 'org/repo-b', items: [{ ...ISSUE_ITEM, id: 'i3', html_url: undefined }] },
];

describe('PulseRepoBoard', () => {
  it('renders the empty state when there are no groups', () => {
    render(<PulseRepoBoard groups={[]} onStart={vi.fn()} />);
    expect(screen.getByText(/No items match your filters/i)).toBeInTheDocument();
  });

  it('renders lanes, item cards, and repo status dots', () => {
    const repoStatusByName = new Map([
      ['org/repo-a', { status: 'ready' }],
      ['org/repo-b', { status: 'indexing' }],
    ]);
    render(
      <PulseRepoBoard
        groups={GROUPS}
        onStart={vi.fn()}
        repoStatusByName={repoStatusByName}
        sessionByItemId={new Map()}
      />
    );
    expect(screen.getByText('org/repo-a')).toBeInTheDocument();
    expect(screen.getByText('org/repo-b')).toBeInTheDocument();
    expect(screen.getByText('Fix auth bug')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Review/i })).toBeInTheDocument();
  });

  it('stretches small repo sets across the board width', () => {
    render(
      <PulseRepoBoard
        groups={[
          { repo: 'MsysTechnologiesllc/aziron-ui', items: [] },
          { repo: 'MsysTechnologiesllc/Aziron', items: [] },
          { repo: 'MsysTechnologiesllc/frr', items: [] },
        ]}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );

    expect(screen.getByTestId('pulse-repo-board-lanes')).toHaveClass('overflow-x-auto');
    expect(screen.getByTestId('pulse-repo-board-lane-track')).toHaveClass('xl:grid-cols-3');
    expect(screen.getByText('MsysTechnologiesllc/aziron-ui')).toBeInTheDocument();
    expect(screen.getByText('MsysTechnologiesllc/Aziron')).toBeInTheDocument();
    expect(screen.getByText('MsysTechnologiesllc/frr')).toBeInTheDocument();
  });

  it('uses horizontal lanes when more than three repos are visible', () => {
    render(
      <PulseRepoBoard
        groups={Array.from({ length: 4 }, (_, index) => ({
          repo: `MsysTechnologiesllc/repo-${index + 1}`,
          items: [],
        }))}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );

    expect(screen.getByTestId('pulse-repo-board-lanes')).toHaveClass('overflow-x-auto');
    expect(screen.getByTestId('pulse-repo-board-lane-track')).toHaveClass('flex');
    expect(screen.getByTestId('pulse-repo-board-lane-track')).toHaveClass('w-max');
  });

  it('switches large repo sets into an accordion board', () => {
    render(
      <PulseRepoBoard
        groups={Array.from({ length: 11 }, (_, index) => ({
          repo: `MsysTechnologiesllc/repo-${index + 1}`,
          items: [],
        }))}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );

    expect(screen.getByTestId('pulse-repo-board-accordion')).toBeInTheDocument();
    expect(screen.queryByTestId('pulse-repo-board-lanes')).not.toBeInTheDocument();
    expect(screen.getByTestId('pulse-repo-board-toolbar-mask')).toHaveClass('sticky');
    expect(screen.getByTestId('pulse-repo-board-toolbar-mask')).toHaveClass('-top-3');
    expect(screen.getByTestId('pulse-repo-board-toolbar-mask')).toHaveClass('bg-card');
    expect(screen.getByTestId('pulse-repo-board-toolbar')).toHaveClass('bg-card');
    expect(screen.getByTestId('pulse-repo-board-toolbar')).not.toHaveClass('backdrop-blur');
    expect(screen.getByText('11 repos · accordion view for large inboxes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /expand visible/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /collapse visible/i })).toBeInTheDocument();
  });

  it('fires Review for pull requests and RCA/Fix for non-PR items', () => {
    const onStart = vi.fn();
    render(
      <PulseRepoBoard
        groups={[{ repo: 'org/r', items: [PR_ITEM, ISSUE_ITEM] }]}
        onStart={onStart}
        sessionByItemId={new Map()}
      />
    );

    const prCard = screen.getByTitle(PR_ITEM.title).closest('.rounded-lg');
    expect(within(prCard).getByRole('button', { name: /Review/i })).toBeInTheDocument();
    expect(within(prCard).queryByRole('button', { name: /^RCA$/i })).not.toBeInTheDocument();
    expect(within(prCard).queryByRole('button', { name: /^Fix$/i })).not.toBeInTheDocument();

    const issueCard = screen.getByTitle(ISSUE_ITEM.title).closest('.rounded-lg');
    expect(within(issueCard).queryByRole('button', { name: /Review/i })).not.toBeInTheDocument();
    expect(within(issueCard).getByRole('button', { name: /^RCA$/i })).toBeInTheDocument();
    expect(within(issueCard).getByRole('button', { name: /^Fix$/i })).toBeInTheDocument();

    fireEvent.click(within(prCard).getByRole('button', { name: /Review/i }));
    fireEvent.click(within(issueCard).getByRole('button', { name: /^RCA$/i }));
    fireEvent.click(within(issueCard).getByRole('button', { name: /^Fix$/i }));

    expect(onStart).toHaveBeenCalledWith(PR_ITEM, 'pr_review');
    expect(onStart).toHaveBeenCalledWith(ISSUE_ITEM, 'rca');
    expect(onStart).toHaveBeenCalledWith(ISSUE_ITEM, 'fix');
  });

  it('shows starting spinners while an item action is busy', () => {
    render(
      <PulseRepoBoard
        groups={[{ repo: 'org/r', items: [PR_ITEM] }]}
        startingItem="i1:pr_review"
        onStart={vi.fn()}
      />
    );
    expect(screen.getByText(/Starting…/)).toBeInTheDocument();
    expect(document.querySelector('.animate-spin')).toBeTruthy();
  });

  it('renders a linked session and fires onViewSession', () => {
    const onViewSession = vi.fn();
    const session = { id: 's1', session_type: 'fix', status: 'running' };
    render(
      <PulseRepoBoard
        groups={[{ repo: 'org/r', items: [ISSUE_ITEM] }]}
        onStart={vi.fn()}
        sessionByItemId={new Map([['i2', session]])}
        onViewSession={onViewSession}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /View fix session/i }));
    expect(onViewSession).toHaveBeenCalledWith(session);
  });

  it('handles items without created_at, html_url, or assignee', () => {
    render(
      <PulseRepoBoard
        groups={[
          {
            repo: 'org/r',
            items: [{ id: 'x', title: 'untitled', item_type: 'issue', status: 'new' }],
          },
        ]}
        onStart={vi.fn()}
      />
    );
    expect(screen.getByText('unassigned')).toBeInTheDocument();
  });
});
