import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PulseRepoBoard from '../PulseRepoBoard';

// PulseRepoBoard composes only real, pure helpers (atoms.jsx + lib/pulse/format.js)
// and UI primitives, so no module mocking is required — render it directly.

const baseItem = (overrides = {}) => ({
  id: 'i1',
  title: 'Fix the login bug',
  item_type: 'issue',
  status: 'new',
  created_at: '2026-06-16T10:00:00Z',
  labels: ['bug'],
  author: 'octocat',
  ...overrides,
});

const makeGroups = (items) => [{ repo: 'org/repo-a', items }];

describe('PulseRepoBoard', () => {
  it('renders the empty state when there are no groups', () => {
    render(
      <PulseRepoBoard
        groups={[]}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    expect(screen.getByText('No items match your filters.')).toBeInTheDocument();
  });

  it('renders a lane with its repo name, item count badge, and an item card', () => {
    const groups = makeGroups([baseItem()]);
    render(
      <PulseRepoBoard
        groups={groups}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    // Lane header repo name (appears as title text)
    expect(screen.getByText('org/repo-a')).toBeInTheDocument();
    // The Badge with item count
    expect(screen.getByText('1')).toBeInTheDocument();
    // Item title (no html_url -> rendered as plain div, not link)
    expect(screen.getByText('Fix the login bug')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Fix the login bug' })).toBeNull();
    // item_type label "issue"
    expect(screen.getByText('issue')).toBeInTheDocument();
  });

  it('renders the title as a link when html_url is present', () => {
    const groups = makeGroups([
      baseItem({ html_url: 'https://github.com/org/repo-a/issues/1' }),
    ]);
    render(
      <PulseRepoBoard
        groups={groups}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    const link = screen.getByRole('link', { name: 'Fix the login bug' });
    expect(link).toHaveAttribute('href', 'https://github.com/org/repo-a/issues/1');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('shows the indexed (ready) repo status indicator', () => {
    const groups = makeGroups([baseItem()]);
    const repoStatusByName = new Map([['org/repo-a', { status: 'ready' }]]);
    const { container } = render(
      <PulseRepoBoard
        groups={groups}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={repoStatusByName}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    const dot = container.querySelector('[title="indexed"]');
    expect(dot).toBeInTheDocument();
    expect(dot.className).toContain('bg-emerald-500');
  });

  it('shows the not-indexed repo status indicator using the raw status text', () => {
    const groups = makeGroups([baseItem()]);
    const repoStatusByName = new Map([['org/repo-a', { status: 'indexing' }]]);
    const { container } = render(
      <PulseRepoBoard
        groups={groups}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={repoStatusByName}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    const dot = container.querySelector('[title="indexing"]');
    expect(dot).toBeInTheDocument();
    expect(dot.className).toContain('bg-amber-500');
  });

  it('falls back to the default "indexing" title when status has no value', () => {
    const groups = makeGroups([baseItem()]);
    // repoStatus exists but status is falsy -> indexed=false, title falls back to 'indexing'
    const repoStatusByName = new Map([['org/repo-a', { status: '' }]]);
    const { container } = render(
      <PulseRepoBoard
        groups={groups}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={repoStatusByName}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    expect(container.querySelector('[title="indexing"]')).toBeInTheDocument();
  });

  it('handles a missing repoStatusByName map (no status dot)', () => {
    const groups = makeGroups([baseItem()]);
    const { container } = render(
      <PulseRepoBoard
        groups={groups}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={undefined}
        sessionByItemId={undefined}
        onViewSession={undefined}
      />
    );
    // No status indicator dots present
    expect(container.querySelector('[title="indexed"]')).toBeNull();
    expect(container.querySelector('[title="indexing"]')).toBeNull();
    expect(screen.getByText('Fix the login bug')).toBeInTheDocument();
  });

  it('shows a Review button only for pull_request items and fires onStart', () => {
    const onStart = vi.fn();
    const pr = baseItem({ id: 'pr1', item_type: 'pull_request', title: 'Add feature' });
    render(
      <PulseRepoBoard
        groups={makeGroups([pr])}
        startingItem={null}
        onStart={onStart}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    const reviewBtn = screen.getByRole('button', { name: /Review/i });
    fireEvent.click(reviewBtn);
    expect(onStart).toHaveBeenCalledWith(pr, 'pr_review');
    // item_type label normalises underscore to space
    expect(screen.getByText('pull request')).toBeInTheDocument();
  });

  it('does not show a Review button for non-PR items but shows RCA and Fix', () => {
    const onStart = vi.fn();
    render(
      <PulseRepoBoard
        groups={makeGroups([baseItem()])}
        startingItem={null}
        onStart={onStart}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: /Review/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'RCA' }));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ id: 'i1' }), 'rca');
    fireEvent.click(screen.getByRole('button', { name: 'Fix' }));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ id: 'i1' }), 'fix');
  });

  it('shows the reviewing spinner/label and disables all actions while a PR review starts', () => {
    const pr = baseItem({ id: 'pr1', item_type: 'pull_request' });
    render(
      <PulseRepoBoard
        groups={makeGroups([pr])}
        startingItem={'pr1:pr_review'}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    expect(screen.getByText('Starting…')).toBeInTheDocument();
    // All buttons are disabled because busy is true for this item
    screen.getAllByRole('button').forEach((btn) => expect(btn).toBeDisabled());
  });

  it('shows the rca-in-progress label when starting an RCA', () => {
    render(
      <PulseRepoBoard
        groups={makeGroups([baseItem({ id: 'x1' })])}
        startingItem={'x1:rca'}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    // RCA button text becomes the ellipsis, Fix keeps its label
    const rcaBtn = screen.getAllByRole('button').find((b) => b.textContent.trim() === '…');
    expect(rcaBtn).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fix' })).toBeDisabled();
  });

  it('shows the fix-in-progress label when starting a Fix', () => {
    render(
      <PulseRepoBoard
        groups={makeGroups([baseItem({ id: 'x2' })])}
        startingItem={'x2:fix'}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'RCA' })).toBeDisabled();
    const fixBtn = screen.getAllByRole('button').find((b) => b.textContent.trim() === '…');
    expect(fixBtn).toBeTruthy();
    expect(fixBtn).toBeDisabled();
  });

  it('renders a "View session" button that fires onViewSession when a session exists', () => {
    const onViewSession = vi.fn();
    const session = { session_type: 'rca', status: 'running' };
    render(
      <PulseRepoBoard
        groups={makeGroups([baseItem({ id: 's-item' })])}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map([['s-item', session]])}
        onViewSession={onViewSession}
      />
    );
    const viewBtn = screen.getByRole('button', { name: /View rca session/i });
    expect(viewBtn).toBeInTheDocument();
    expect(screen.getByText(/running/)).toBeInTheDocument();
    fireEvent.click(viewBtn);
    expect(onViewSession).toHaveBeenCalledWith(session);
  });

  it('falls back to "unassigned" and a generic item type when fields are missing', () => {
    const item = {
      id: 'bare',
      title: 'No owner item',
      // no item_type, no author, no assignee, no created_at, no labels
    };
    render(
      <PulseRepoBoard
        groups={makeGroups([item])}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    expect(screen.getByText('unassigned')).toBeInTheDocument();
    // item_type falls back to 'item'
    expect(screen.getByText('item')).toBeInTheDocument();
  });

  it('prefers assignee over author for the owner label', () => {
    render(
      <PulseRepoBoard
        groups={makeGroups([
          baseItem({ id: 'a1', assignee: 'alice', author: 'bob' }),
        ])}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    expect(screen.getByText('alice')).toBeInTheDocument();
  });

  it('renders multiple lanes each with their own item cards', () => {
    const groups = [
      { repo: 'org/repo-a', items: [baseItem({ id: 'a' })] },
      {
        repo: 'org/repo-b',
        items: [baseItem({ id: 'b', title: 'Second repo item' })],
      },
    ];
    render(
      <PulseRepoBoard
        groups={groups}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map([['org/repo-b', { status: 'ready' }]])}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    expect(screen.getByText('org/repo-a')).toBeInTheDocument();
    expect(screen.getByText('org/repo-b')).toBeInTheDocument();
    expect(screen.getByText('Second repo item')).toBeInTheDocument();
  });

  it('handles a lane whose repo name is undefined without crashing', () => {
    // lane.repo undefined exercises lane.repo?.toLowerCase() optional chaining
    const groups = [{ repo: undefined, items: [baseItem({ id: 'u1' })] }];
    const { container } = render(
      <PulseRepoBoard
        groups={groups}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );
    // The lane still renders its item card
    expect(within(container).getByText('Fix the login bug')).toBeInTheDocument();
  });
});
