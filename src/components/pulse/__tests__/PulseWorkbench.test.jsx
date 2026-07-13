import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseWorkbench from '../PulseWorkbench';

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  sessionEvents: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    session: (...a) => mocks.session(...a),
    sessionEvents: (...a) => mocks.sessionEvents(...a),
  },
}));

vi.mock('react-router-dom', () => ({
  Link: ({ children, to }) => <a href={to}>{children}</a>,
}));

vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ children }) => <div data-testid="sheet">{children}</div>,
  SheetContent: ({ children }) => <div>{children}</div>,
  SheetHeader: ({ children }) => <div>{children}</div>,
  SheetTitle: ({ children }) => <div>{children}</div>,
  SheetDescription: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children }) => <div>{children}</div>,
  TabsList: ({ children }) => <div>{children}</div>,
  TabsTrigger: ({ children }) => <button>{children}</button>,
  TabsContent: ({ children }) => <div>{children}</div>,
}));

// jsdom has no real layout, so let the virtualizer render every row unconditionally —
// matches the same workaround used by VaultTable's tests.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count, getScrollElement, estimateSize }) => {
    getScrollElement?.();
    estimateSize?.();
    return {
      getTotalSize: () => count * 56,
      getVirtualItems: () =>
        Array.from({ length: count }, (_, index) => ({ index, start: index * 56 })),
      measureElement: vi.fn(),
    };
  },
}));

const INBOX_CONFIG = {
  kind: 'inbox',
  title: 'Inbox',
  description: 'Open items',
  empty: 'Nothing in the inbox',
};

const SESSION_CONFIG = {
  kind: 'session',
  title: 'Sessions',
  description: 'Recent sessions',
};

const INBOX_ROWS = [
  {
    id: 'i1',
    title: 'Fix auth',
    status: 'new',
    item_type: 'pull_request',
    repo_full_name: 'org/repo',
    assignee: 'alice',
    created_at: '2026-06-09T10:00:00Z',
    body: 'Some description',
    html_url: 'https://github.com/x/y/pull/1',
    labels: ['p0'],
  },
  {
    id: 'i2',
    title: 'Investigate',
    status: 'queued',
    item_type: 'issue',
    author: 'bob',
    labels: [],
  },
];

const SESSION_ROWS = [
  {
    id: 's1',
    title: 'PR review',
    status: 'running',
    session_type: 'pr_review',
    repo_full_name: 'org/repo',
    created_at: '2026-06-09T10:00:00Z',
  },
];

describe('PulseWorkbench', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session.mockResolvedValue(null);
    mocks.sessionEvents.mockResolvedValue({ events: [] });
  });

  it('renders the loading skeletons', () => {
    render(
      <PulseWorkbench
        open
        onOpenChange={vi.fn()}
        config={INBOX_CONFIG}
        rows={[]}
        loading
        onStart={vi.fn()}
      />
    );
    expect(screen.getByText('Inbox')).toBeInTheDocument();
  });

  it('renders the empty state with config.empty', () => {
    render(
      <PulseWorkbench
        open
        onOpenChange={vi.fn()}
        config={INBOX_CONFIG}
        rows={[]}
        loading={false}
        onStart={vi.fn()}
      />
    );
    expect(screen.getByText('Nothing in the inbox')).toBeInTheDocument();
  });

  it('renders the default empty fallback when config has none', () => {
    render(
      <PulseWorkbench
        open
        onOpenChange={vi.fn()}
        config={{ kind: 'inbox', title: 'X' }}
        rows={[]}
        loading={false}
        onStart={vi.fn()}
      />
    );
    expect(screen.getByText(/No items in this view right now/)).toBeInTheDocument();
  });

  it('renders an inbox master list + detail and fires onStart actions', () => {
    const onStart = vi.fn();
    render(
      <PulseWorkbench
        open
        onOpenChange={vi.fn()}
        config={INBOX_CONFIG}
        rows={INBOX_ROWS}
        loading={false}
        onStart={onStart}
      />
    );
    // first row is selected by default → its detail body shows
    expect(screen.getByText('Some description')).toBeInTheDocument();
    // PR detail action buttons (exact names to avoid matching item titles)
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    fireEvent.click(screen.getByRole('button', { name: 'RCA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fix' }));
    expect(onStart).toHaveBeenCalledWith(INBOX_ROWS[0], 'pr_review');
    expect(onStart).toHaveBeenCalledWith(INBOX_ROWS[0], 'rca');
    expect(onStart).toHaveBeenCalledWith(INBOX_ROWS[0], 'fix');
    // "Open source" link present for the item with html_url
    expect(screen.getByText(/Open source/)).toBeInTheDocument();
  });

  it('switches the selected inbox item via the master list', () => {
    render(
      <PulseWorkbench
        open
        onOpenChange={vi.fn()}
        config={INBOX_CONFIG}
        rows={INBOX_ROWS}
        loading={false}
        onStart={vi.fn()}
      />
    );
    // click the second row in the master list
    fireEvent.click(screen.getByText('Investigate'));
    // a non-PR item shows no Review button in detail
    expect(screen.queryByRole('button', { name: /^Review$/ })).not.toBeInTheDocument();
  });

  it('marks an inbox action as busy when startingItem matches', () => {
    render(
      <PulseWorkbench
        open
        onOpenChange={vi.fn()}
        config={INBOX_CONFIG}
        rows={INBOX_ROWS}
        loading={false}
        startingItem="i1:rca"
        onStart={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /RCA/i })).toBeDisabled();
  });

  it('loads a session detail with events and renders live + timeline', async () => {
    mocks.session.mockResolvedValue({
      id: 's1',
      title: 'PR review (detailed)',
      status: 'running',
      session_type: 'pr_review',
      repo_full_name: 'org/repo',
      created_at: '2026-06-09T10:00:00Z',
      summary: 'Looks good',
      pr_url: 'https://github.com/x/y/pull/9',
    });
    mocks.sessionEvents.mockResolvedValue({
      events: [
        {
          id: 'e1',
          event_type: 'agent.say',
          title: 'Started',
          message: 'go',
          occurred_at: '2026-06-09T10:01:00Z',
        },
      ],
    });
    render(
      <PulseWorkbench
        open
        onOpenChange={vi.fn()}
        config={SESSION_CONFIG}
        rows={SESSION_ROWS}
        loading={false}
        onStart={vi.fn()}
      />
    );
    await waitFor(() => {
      expect(screen.getByText('PR review (detailed)')).toBeInTheDocument();
    });
    expect(screen.getByText('Looks good')).toBeInTheDocument();
    // both overview (live latest event) and timeline tab render the event title
    expect(screen.getAllByText('Started').length).toBeGreaterThan(0);
    // full-session link
    expect(screen.getByText(/Open full session/)).toBeInTheDocument();
  });

  it('renders a completed session with no events (no output recorded)', async () => {
    mocks.session.mockResolvedValue({
      id: 's1',
      title: 'Done session',
      status: 'completed',
      session_type: 'fix',
      created_at: '2026-06-09T10:00:00Z',
      completed_at: '2026-06-09T11:00:00Z',
    });
    mocks.sessionEvents.mockResolvedValue([]);
    render(
      <PulseWorkbench
        open
        onOpenChange={vi.fn()}
        config={SESSION_CONFIG}
        rows={SESSION_ROWS}
        loading={false}
        onStart={vi.fn()}
      />
    );
    await waitFor(() => {
      expect(screen.getByText('Done session')).toBeInTheDocument();
    });
    expect(screen.getByText(/No output recorded/)).toBeInTheDocument();
    expect(screen.getByText(/No timeline events/)).toBeInTheDocument();
  });

  it('renders a failed session error message', async () => {
    mocks.session.mockResolvedValue({
      id: 's1',
      title: 'Broken',
      status: 'failed',
      session_type: 'fix',
      error_message: 'boom',
    });
    mocks.sessionEvents.mockResolvedValue({ events: [] });
    render(
      <PulseWorkbench
        open
        onOpenChange={vi.fn()}
        config={SESSION_CONFIG}
        rows={SESSION_ROWS}
        loading={false}
        onStart={vi.fn()}
      />
    );
    await waitFor(() => {
      expect(screen.getByText('boom')).toBeInTheDocument();
    });
  });

  it('falls back to the passed session when the detail fetch fails', async () => {
    mocks.session.mockRejectedValue(new Error('nope'));
    mocks.sessionEvents.mockRejectedValue(new Error('nope'));
    render(
      <PulseWorkbench
        open
        onOpenChange={vi.fn()}
        config={SESSION_CONFIG}
        rows={SESSION_ROWS}
        loading={false}
        onStart={vi.fn()}
      />
    );
    await waitFor(() => {
      // master list title + detail both show the fallback session title
      expect(screen.getAllByText('PR review').length).toBeGreaterThan(0);
    });
  });
});
