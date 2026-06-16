import { fireEvent, render, screen } from '@testing-library/react';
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
    // PR-only Review button present
    expect(screen.getByRole('button', { name: /Review/i })).toBeInTheDocument();
  });

  it('fires onStart for review, rca, and fix actions', () => {
    const onStart = vi.fn();
    render(<PulseRepoBoard groups={[{ repo: 'org/r', items: [PR_ITEM] }]} onStart={onStart} />);
    fireEvent.click(screen.getByRole('button', { name: /Review/i }));
    fireEvent.click(screen.getByRole('button', { name: /RCA/i }));
    fireEvent.click(screen.getByRole('button', { name: /Fix/i }));
    expect(onStart).toHaveBeenCalledWith(PR_ITEM, 'pr_review');
    expect(onStart).toHaveBeenCalledWith(PR_ITEM, 'rca');
    expect(onStart).toHaveBeenCalledWith(PR_ITEM, 'fix');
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
