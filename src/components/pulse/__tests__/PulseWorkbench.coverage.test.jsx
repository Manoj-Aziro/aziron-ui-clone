import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PulseWorkbench from '../PulseWorkbench';

// Pulse API used only by SessionDetail's effect (session + sessionEvents). Default mocks
// resolve to empty so the effect settles deterministically; individual tests override.
vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    session: vi.fn(() => Promise.resolve(null)),
    sessionEvents: vi.fn(() => Promise.resolve({ events: [] })),
  },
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

// Lucide icons -> tiny name-keyed stubs so we don't depend on real SVGs.
vi.mock('lucide-react', () => {
  const make = (name) => (props) => <svg data-icon={name} {...props} />;
  return {
    ArrowUpRight: make('ArrowUpRight'),
    GitPullRequest: make('GitPullRequest'),
    ShieldCheck: make('ShieldCheck'),
    Wrench: make('Wrench'),
    ChevronRight: make('ChevronRight'),
    Loader2: make('Loader2'),
    X: make('X'),
  };
});

import { pulseApi } from '@/services/pulseApiService';

const renderWB = (props) => render(<PulseWorkbench {...props} />, { wrapper: MemoryRouter });

const inboxItem = (over = {}) => ({
  id: 'i1',
  title: 'Fix the login bug',
  status: 'new',
  item_type: 'issue',
  repo_full_name: 'acme/web',
  author: 'octocat',
  created_at: '2026-06-16T00:00:00Z',
  body: 'Steps to reproduce…',
  ...over,
});

const sessionRow = (over = {}) => ({
  id: 's1',
  title: 'PR review session',
  status: 'completed',
  session_type: 'pr_review',
  repo_full_name: 'acme/web',
  created_at: '2026-06-16T00:00:00Z',
  ...over,
});

const baseInboxConfig = {
  kind: 'inbox',
  title: 'Inbox',
  description: 'Things needing attention',
  empty: 'Nothing here',
};

describe('PulseWorkbench', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pulseApi.session.mockResolvedValue(null);
    pulseApi.sessionEvents.mockResolvedValue({ events: [] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders nothing visible when closed', () => {
    renderWB({
      open: false,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [inboxItem()],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    expect(screen.queryByText('Inbox')).not.toBeInTheDocument();
  });

  it('shows the loading skeletons and hides the count badge while loading', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [],
      loading: true,
      startingItem: null,
      onStart: vi.fn(),
    });
    expect(screen.getByText('Inbox')).toBeInTheDocument();
    expect(screen.getByText('Things needing attention')).toBeInTheDocument();
    // The count Badge is not rendered while loading.
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('shows the configured empty state when there are no rows', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    // Count badge shows 0.
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('falls back to the default empty copy when config.empty is missing', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: { kind: 'inbox', title: 'Inbox' },
      rows: [],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    expect(screen.getByText('No items in this view right now.')).toBeInTheDocument();
  });

  it('renders the inbox master list and auto-selects the first row in the detail pane', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [inboxItem(), inboxItem({ id: 'i2', title: 'Second item', item_type: 'issue' })],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    // Count badge reflects number of rows.
    expect(screen.getByText('2')).toBeInTheDocument();
    // Both master items render their titles.
    expect(screen.getAllByText('Fix the login bug').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Second item')).toBeInTheDocument();
    // Detail pane (InboxDetail) shows the body of the first row.
    expect(screen.getByText('Steps to reproduce…')).toBeInTheDocument();
  });

  it('switches the selected detail when a different master item is clicked', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [
        inboxItem({ id: 'i1', body: 'first body' }),
        inboxItem({ id: 'i2', title: 'Second item', body: 'second body' }),
      ],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    // First row selected by default.
    expect(screen.getByText('first body')).toBeInTheDocument();
    // Click the second master item button.
    fireEvent.click(screen.getByRole('button', { name: /Second item/i }));
    expect(screen.getByText('second body')).toBeInTheDocument();
    expect(screen.queryByText('first body')).not.toBeInTheDocument();
  });

  it('shows the Review button only for pull_request items and triggers onStart', () => {
    const onStart = vi.fn();
    const pr = inboxItem({ item_type: 'pull_request', html_url: 'https://gh/pr/1' });
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [pr],
      loading: false,
      startingItem: null,
      onStart,
    });
    const review = screen.getByRole('button', { name: 'Review' });
    fireEvent.click(review);
    expect(onStart).toHaveBeenCalledWith(pr, 'pr_review');

    fireEvent.click(screen.getByRole('button', { name: 'RCA' }));
    expect(onStart).toHaveBeenCalledWith(pr, 'rca');

    fireEvent.click(screen.getByRole('button', { name: 'Fix' }));
    expect(onStart).toHaveBeenCalledWith(pr, 'fix');

    // "item_type pull_request" replaces the underscore for the small label.
    expect(screen.getByText('pull request')).toBeInTheDocument();
    // Open source link points at html_url.
    const link = screen.getByRole('link', { name: /Open source/i });
    expect(link).toHaveAttribute('href', 'https://gh/pr/1');
  });

  it('hides the Review button and Open-source link for a non-PR item with no html_url', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [inboxItem({ item_type: 'issue', html_url: undefined })],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open source/i })).not.toBeInTheDocument();
    // RCA + Fix are always available.
    expect(screen.getByRole('button', { name: 'RCA' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fix' })).toBeInTheDocument();
  });

  it('disables the action buttons while the matching item is starting', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [inboxItem({ id: 'i1', item_type: 'pull_request' })],
      loading: false,
      startingItem: 'i1:rca',
      onStart: vi.fn(),
    });
    expect(screen.getByRole('button', { name: 'Review' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'RCA' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Fix' })).toBeDisabled();
  });

  it('keeps action buttons enabled when a different item is starting', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [inboxItem({ id: 'i1', item_type: 'pull_request' })],
      loading: false,
      startingItem: 'other:rca',
      onStart: vi.fn(),
    });
    expect(screen.getByRole('button', { name: 'RCA' })).not.toBeDisabled();
  });

  it('renders an inbox item that has no body, owner falls back to "unassigned"', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [
        inboxItem({
          body: undefined,
          author: undefined,
          assignee: undefined,
          repo_full_name: undefined,
          created_at: undefined,
        }),
      ],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    expect(screen.getByText('unassigned')).toBeInTheDocument();
    expect(screen.queryByText('Steps to reproduce…')).not.toBeInTheDocument();
  });

  it('uses item_type default "item" label when item_type is absent', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [inboxItem({ item_type: undefined })],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    expect(screen.getByText('item')).toBeInTheDocument();
  });

  it('renders the MasterItem meta as repo for inbox kind', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [inboxItem({ repo_full_name: 'acme/api' })],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    // repo_full_name shows in both master meta and detail.
    expect(screen.getAllByText('acme/api').length).toBeGreaterThanOrEqual(1);
  });

  it('falls back to row.id as the master title when title is missing', () => {
    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: baseInboxConfig,
      rows: [inboxItem({ id: 'no-title', title: undefined })],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    expect(screen.getByRole('button', { name: /no-title/ })).toBeInTheDocument();
  });

  it('calls onOpenChange when the sheet requests to close (Escape)', () => {
    const onOpenChange = vi.fn();
    renderWB({
      open: true,
      onOpenChange,
      config: baseInboxConfig,
      rows: [inboxItem()],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });
    fireEvent.keyDown(document.body, { key: 'Escape', code: 'Escape' });
    expect(onOpenChange).toHaveBeenCalled();
  });

  // --- Session kind / SessionDetail ---

  it('renders SessionDetail for session kind and loads detail + events', async () => {
    pulseApi.session.mockResolvedValue(
      sessionRow({ summary: 'Reviewed all the files.', pr_url: 'https://gh/pr/2' })
    );
    pulseApi.sessionEvents.mockResolvedValue({
      events: [
        {
          id: 'e1',
          event_type: 'started',
          title: 'Session started',
          message: 'kicking off',
          occurred_at: '2026-06-16T01:00:00Z',
        },
      ],
    });

    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: { kind: 'session', title: 'Sessions' },
      rows: [sessionRow()],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });

    await waitFor(() => expect(pulseApi.session).toHaveBeenCalledWith('s1'));
    // Overview shows the summary + PR link.
    expect(await screen.findByText('Reviewed all the files.')).toBeInTheDocument();
    const prLink = screen.getByRole('link', { name: 'https://gh/pr/2' });
    expect(prLink).toHaveAttribute('href', 'https://gh/pr/2');

    // Switch to the Timeline tab and see the loaded event.
    await userEvent.click(screen.getByRole('tab', { name: /Timeline/i }));
    expect(await screen.findByText('Session started')).toBeInTheDocument();
    expect(screen.getByText('kicking off')).toBeInTheDocument();

    // Full session link points at the route.
    const fullLink = screen.getByRole('link', { name: /Open full session/i });
    expect(fullLink).toHaveAttribute('href', '/pulse/sessions/s1');
  });

  it('shows the live indicator with the latest event for a running session', async () => {
    pulseApi.session.mockResolvedValue(sessionRow({ status: 'running', summary: undefined }));
    pulseApi.sessionEvents.mockResolvedValue({
      events: [
        { id: 'e1', event_type: 'step', title: 'First' },
        { id: 'e2', event_type: 'analyzing', message: 'crunching' },
      ],
    });

    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: { kind: 'session', title: 'Sessions' },
      rows: [sessionRow({ status: 'running' })],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });

    // Latest event (no title -> event_type) plus its message appended.
    expect(await screen.findByText('analyzing')).toBeInTheDocument();
    expect(screen.getByText(/crunching/)).toBeInTheDocument();
  });

  it('renders a live latest event that has a title but no message (no em-dash suffix)', async () => {
    pulseApi.session.mockResolvedValue(
      sessionRow({ status: 'running', summary: undefined, created_at: undefined })
    );
    pulseApi.sessionEvents.mockResolvedValue({
      events: [{ id: 'e1', event_type: 'building', title: 'Building patch' }],
    });

    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: { kind: 'session', title: 'Sessions' },
      rows: [sessionRow({ status: 'running', created_at: undefined })],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });

    expect(await screen.findByText('Building patch')).toBeInTheDocument();
    // No message means no " — ..." suffix is appended.
    expect(screen.queryByText(/—/)).not.toBeInTheDocument();
  });

  it('shows the generic working copy for a live session with no events', async () => {
    pulseApi.session.mockResolvedValue(sessionRow({ status: 'pending', summary: undefined }));
    pulseApi.sessionEvents.mockResolvedValue({ events: [] });

    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: { kind: 'session', title: 'Sessions' },
      rows: [sessionRow({ status: 'pending' })],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });

    expect(await screen.findByText(/Working… open the Timeline tab/i)).toBeInTheDocument();
  });

  it('shows "No output recorded" for a finished session with no summary or PR', async () => {
    pulseApi.session.mockResolvedValue(
      sessionRow({ status: 'completed', summary: undefined, pr_url: undefined })
    );
    pulseApi.sessionEvents.mockResolvedValue({ events: [] });

    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: { kind: 'session', title: 'Sessions' },
      rows: [sessionRow({ status: 'completed' })],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });

    expect(await screen.findByText('No output recorded for this session.')).toBeInTheDocument();
  });

  it('renders the error message for a failed session and the timeline empty state', async () => {
    pulseApi.session.mockResolvedValue(
      sessionRow({ status: 'failed', error_message: 'boom went wrong', summary: undefined })
    );
    pulseApi.sessionEvents.mockResolvedValue({ events: [] });

    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: { kind: 'session', title: 'Sessions' },
      rows: [sessionRow({ status: 'failed' })],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });

    expect(await screen.findByText('boom went wrong')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Timeline/i }));
    expect(await screen.findByText('No timeline events.')).toBeInTheDocument();
  });

  it('handles an array (non-wrapped) events response and a completed_at field', async () => {
    pulseApi.session.mockResolvedValue(
      sessionRow({ completed_at: '2026-06-16T02:00:00Z', summary: 'done' })
    );
    // events as a raw array, not { events: [...] }.
    pulseApi.sessionEvents.mockResolvedValue([
      { event_type: 'wrap', title: 'Wrapped up', occurred_at: '2026-06-16T02:00:00Z' },
    ]);

    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: { kind: 'session', title: 'Sessions' },
      rows: [sessionRow()],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });

    expect(await screen.findByText('done')).toBeInTheDocument();
    // "Finished" row present because completed_at is set.
    expect(screen.getByText('Finished')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Timeline/i }));
    expect(await screen.findByText('Wrapped up')).toBeInTheDocument();
  });

  it('falls back to the passed-in session when the detail request fails (catch -> null)', async () => {
    pulseApi.session.mockRejectedValue(new Error('network'));
    pulseApi.sessionEvents.mockRejectedValue(new Error('network'));

    renderWB({
      open: true,
      onOpenChange: vi.fn(),
      config: { kind: 'session', title: 'Sessions' },
      rows: [
        sessionRow({
          title: 'Resilient session',
          status: 'completed',
          summary: 'fallback summary',
        }),
      ],
      loading: false,
      startingItem: null,
      onStart: vi.fn(),
    });

    // The row data is used when the request rejects: the fallback summary from the
    // passed-in session renders in the overview pane.
    expect(await screen.findByText('fallback summary')).toBeInTheDocument();
    // Title appears in both the master list and the detail header.
    expect(screen.getAllByText('Resilient session').length).toBeGreaterThanOrEqual(2);
  });
});
