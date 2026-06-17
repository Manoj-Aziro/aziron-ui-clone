import { render, screen, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationPanel } from '../panel';

// --- Hoisted mocks -----------------------------------------------------------
const h = vi.hoisted(() => {
  // Unique selector marker functions so useAppSelector can dispatch on identity.
  const selectActiveTab = vi.fn(() => 'all');
  const selectFilteredNotifications = vi.fn(() => []);
  const selectLoading = vi.fn(() => false);
  const selectError = vi.fn(() => null);
  const selectUnreadCount = vi.fn(() => 0);
  const selectTotalCount = vi.fn(() => 0);

  const fetchNotifications = vi.fn((args) => ({
    type: 'notifications/fetch',
    payload: args,
  }));
  const markAllRead = vi.fn(() => ({ type: 'notifications/markAllRead' }));

  const dispatch = vi.fn();
  const navigate = vi.fn();

  // Mutable store of values keyed by the selector function reference.
  const values = new Map();

  return {
    selectActiveTab,
    selectFilteredNotifications,
    selectLoading,
    selectError,
    selectUnreadCount,
    selectTotalCount,
    fetchNotifications,
    markAllRead,
    dispatch,
    navigate,
    values,
  };
});

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => h.dispatch,
  // The component calls useAppSelector(selectFn). We look up the value provided
  // for that exact selector reference.
  useAppSelector: (selector) => h.values.get(selector),
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  selectActiveTab: h.selectActiveTab,
  selectFilteredNotifications: h.selectFilteredNotifications,
  selectLoading: h.selectLoading,
  selectError: h.selectError,
  selectUnreadCount: h.selectUnreadCount,
  selectTotalCount: h.selectTotalCount,
  fetchNotifications: h.fetchNotifications,
  markAllRead: h.markAllRead,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => h.navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => {
      if (key === 'notifications:panel.summary') {
        return `total:${options.total} unread:${options.unread}`;
      }
      return options?.defaultValue ?? key;
    },
  }),
}));

// Child components stubbed so we can assert what the panel renders/passes.
vi.mock('@/components/notification/item', () => ({
  NotificationItem: ({ notification, selected, onSelect }) => (
    <button
      type="button"
      data-testid="notification-item"
      data-id={notification.id}
      data-selected={selected ? 'true' : 'false'}
      onClick={() => onSelect(notification.id)}
    >
      {notification.title || notification.id}
    </button>
  ),
}));

vi.mock('@/components/notification/tabs', () => ({
  NotificationTabs: () => <div data-testid="notification-tabs">Tabs</div>,
}));

vi.mock('@/components/notification/error-state', () => ({
  NotificationFetchErrorState: ({ title, message, retryLabel, onRetry }) => (
    <div data-testid="error-state">
      <span>{title}</span>
      <span>{message}</span>
      <button type="button" onClick={onRetry}>
        {retryLabel}
      </button>
    </div>
  ),
  NotificationFetchErrorBanner: ({ message, retryLabel, onRetry }) => (
    <div data-testid="error-banner">
      <span>{message}</span>
      <button type="button" onClick={onRetry}>
        {retryLabel}-banner
      </button>
    </div>
  ),
}));

// --- Helpers -----------------------------------------------------------------
function setState({
  activeTab = 'all',
  filtered = [],
  loading = false,
  error = null,
  unreadCount = 0,
  totalCount = 0,
} = {}) {
  h.values.set(h.selectActiveTab, activeTab);
  h.values.set(h.selectFilteredNotifications, filtered);
  h.values.set(h.selectLoading, loading);
  h.values.set(h.selectError, error);
  h.values.set(h.selectUnreadCount, unreadCount);
  h.values.set(h.selectTotalCount, totalCount);
}

const notif = (over = {}) => ({
  id: 'n1',
  title: 'Title',
  created_at: '2026-01-01T00:00:00Z',
  is_read: false,
  ...over,
});

afterEach(() => {
  vi.clearAllMocks();
  h.values.clear();
});

beforeEach(() => {
  setState();
});

describe('NotificationPanel', () => {
  it('renders nothing when isOpen is false and does not fetch', () => {
    setState();
    const { container } = render(<NotificationPanel isOpen={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    expect(h.fetchNotifications).not.toHaveBeenCalled();
  });

  it('fetches notifications on open and shows empty state when there are none', () => {
    setState({ filtered: [] });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    expect(h.fetchNotifications).toHaveBeenCalledWith({ limit: 20, offset: 0 });
    expect(h.dispatch).toHaveBeenCalledWith({
      type: 'notifications/fetch',
      payload: { limit: 20, offset: 0 },
    });
    expect(screen.getByText('notifications:panel.empty.title')).toBeInTheDocument();
    expect(screen.getByText('notifications:panel.empty.description')).toBeInTheDocument();
  });

  it('shows loading state', () => {
    setState({ loading: true });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);
    expect(screen.getByText('notifications:panel.loading')).toBeInTheDocument();
    expect(screen.queryByTestId('notification-item')).not.toBeInTheDocument();
  });

  it('shows full error state when error and no notifications, and retry re-fetches', () => {
    setState({ error: 'boom', filtered: [] });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    const errorState = screen.getByTestId('error-state');
    expect(errorState).toBeInTheDocument();
    expect(within(errorState).getByText('notifications:error.title')).toBeInTheDocument();

    h.fetchNotifications.mockClear();
    fireEvent.click(within(errorState).getByText('notifications:retry'));
    expect(h.fetchNotifications).toHaveBeenCalledWith({ limit: 20, offset: 0 });
  });

  it('shows error banner above the list when error AND notifications exist', () => {
    setState({
      error: 'boom',
      filtered: [notif({ id: 'a' }), notif({ id: 'b' })],
    });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    const banner = screen.getByTestId('error-banner');
    expect(banner).toBeInTheDocument();
    expect(screen.getAllByTestId('notification-item')).toHaveLength(2);

    h.fetchNotifications.mockClear();
    fireEvent.click(within(banner).getByText('notifications:retry-banner'));
    expect(h.fetchNotifications).toHaveBeenCalledWith({ limit: 20, offset: 0 });
  });

  it('renders and sorts notifications newest-first on the "all" tab', () => {
    setState({
      activeTab: 'all',
      filtered: [
        notif({ id: 'old', title: 'Old', created_at: '2026-01-01T00:00:00Z' }),
        notif({ id: 'new', title: 'New', created_at: '2026-06-01T00:00:00Z' }),
      ],
    });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    const items = screen.getAllByTestId('notification-item');
    expect(items).toHaveLength(2);
    // Newest (new) should appear first after descending sort.
    expect(items[0]).toHaveAttribute('data-id', 'new');
    expect(items[1]).toHaveAttribute('data-id', 'old');
  });

  it('renders notifications in original order (no sort) on a non-all tab', () => {
    setState({
      activeTab: 'approvals',
      filtered: [
        notif({ id: 'first', title: 'First', created_at: '2026-01-01T00:00:00Z' }),
        notif({ id: 'second', title: 'Second', created_at: '2026-06-01T00:00:00Z' }),
      ],
      totalCount: 99,
    });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    const items = screen.getAllByTestId('notification-item');
    expect(items[0]).toHaveAttribute('data-id', 'first');
    expect(items[1]).toHaveAttribute('data-id', 'second');
  });

  it('selecting an item marks it selected via onSelect callback', () => {
    setState({
      filtered: [notif({ id: 'sel', title: 'Selectable' })],
    });
    const { rerender } = render(<NotificationPanel isOpen onClose={vi.fn()} />);

    const item = screen.getByTestId('notification-item');
    expect(item).toHaveAttribute('data-selected', 'false');
    fireEvent.click(item);
    // After internal state update the item should be marked selected.
    rerender(<NotificationPanel isOpen onClose={vi.fn()} />);
    expect(screen.getByTestId('notification-item')).toHaveAttribute('data-selected', 'true');
  });

  it('shows unread count badge and Mark all read button only when unreadCount > 0', () => {
    setState({
      unreadCount: 3,
      filtered: [notif({ id: 'a', is_read: false })],
    });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    expect(screen.getByText('3')).toBeInTheDocument();
    const markAllBtn = screen.getByText('notifications:panel.markAllRead');
    fireEvent.click(markAllBtn);
    expect(h.markAllRead).toHaveBeenCalled();
    expect(h.dispatch).toHaveBeenCalledWith({ type: 'notifications/markAllRead' });
  });

  it('hides unread badge and Mark all read button when unreadCount is 0', () => {
    setState({ unreadCount: 0, filtered: [notif({ id: 'a' })] });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);
    expect(screen.queryByText('notifications:panel.markAllRead')).not.toBeInTheDocument();
  });

  it('close button invokes onClose', () => {
    const onClose = vi.fn();
    setState();
    render(<NotificationPanel isOpen onClose={onClose} />);
    fireEvent.click(screen.getByLabelText('notifications:panel.closeAriaLabel'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicking the backdrop overlay invokes onClose', () => {
    const onClose = vi.fn();
    setState();
    const { container } = render(<NotificationPanel isOpen onClose={onClose} />);
    const overlay = container.querySelector('[aria-hidden="true"]');
    expect(overlay).toBeTruthy();
    fireEvent.click(overlay);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('View all navigates to settings and closes the panel', () => {
    const onClose = vi.fn();
    setState();
    render(<NotificationPanel isOpen onClose={onClose} />);

    fireEvent.click(screen.getByText('notifications:panel.viewAll'));
    expect(h.navigate).toHaveBeenCalledWith('/settings/notification');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('summary uses totalCount on the "all" tab and counts visible unread', () => {
    setState({
      activeTab: 'all',
      totalCount: 42,
      filtered: [
        notif({ id: 'u1', is_read: false }),
        notif({ id: 'r1', is_read: true }),
      ],
    });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);
    expect(screen.getByText('total:42 unread:1')).toBeInTheDocument();
  });

  it('summary uses filtered length (not totalCount) on a non-all tab', () => {
    setState({
      activeTab: 'security',
      totalCount: 42,
      filtered: [
        notif({ id: 's1', is_read: false }),
        { id: 's2', title: 'S2', read_at: '2026-01-01T00:00:00Z' }, // read via read_at
        { id: 's3', title: 'S3', readAt: null }, // unread fallback path
      ],
    });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);
    // 3 filtered notifications; unread = s1 (is_read false) + s3 (no read marker) = 2
    expect(screen.getByText('total:3 unread:2')).toBeInTheDocument();
  });

  it('counts unread via read_at fallbacks correctly (isUnreadNotification branches)', () => {
    setState({
      activeTab: 'all',
      totalCount: 5,
      filtered: [
        notif({ id: 'a', is_read: true }), // read via boolean
        notif({ id: 'b', is_read: false }), // unread via boolean
        { id: 'c', title: 'C', read_at: '2026-01-01T00:00:00Z' }, // read via read_at
        { id: 'd', title: 'D' }, // unread (no markers)
      ],
    });
    render(<NotificationPanel isOpen onClose={vi.fn()} />);
    // unread = b + d = 2
    expect(screen.getByText('total:5 unread:2')).toBeInTheDocument();
  });
});
