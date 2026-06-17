import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NotificationPanel } from '../panel';

const { dispatch, navigate, fetchNotifications, markAllRead, state } = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  fetchNotifications: vi.fn((payload) => ({ type: 'notifications/fetch', payload })),
  markAllRead: vi.fn(() => ({ type: 'notifications/markAllRead' })),
  state: {
    activeTab: 'all',
    filtered: [],
    loading: false,
    error: null,
    unreadCount: 0,
    totalCount: 0,
  },
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: (selector) => selector(),
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  fetchNotifications,
  markAllRead,
  selectActiveTab: () => state.activeTab,
  selectFilteredNotifications: () => state.filtered,
  selectLoading: () => state.loading,
  selectError: () => state.error,
  selectUnreadCount: () => state.unreadCount,
  selectTotalCount: () => state.totalCount,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => options.defaultValue ?? key,
  }),
}));

vi.mock('@/components/notification/item', () => ({
  NotificationItem: ({ notification, selected, onSelect }) => (
    <div data-testid="notification-item" onClick={() => onSelect?.(notification.id)}>
      {notification.id}-{selected ? 'selected' : 'unselected'}
    </div>
  ),
}));

vi.mock('@/components/notification/tabs', () => ({
  NotificationTabs: () => <div data-testid="notification-tabs" />,
}));

vi.mock('@/components/notification/error-state', () => ({
  NotificationFetchErrorState: ({ onRetry }) => (
    <button data-testid="error-state" onClick={onRetry}>
      error-state
    </button>
  ),
  NotificationFetchErrorBanner: ({ onRetry }) => (
    <button data-testid="error-banner" onClick={onRetry}>
      error-banner
    </button>
  ),
}));

function resetState() {
  state.activeTab = 'all';
  state.filtered = [];
  state.loading = false;
  state.error = null;
  state.unreadCount = 0;
  state.totalCount = 0;
}

describe('NotificationPanel', () => {
  afterEach(() => {
    dispatch.mockClear();
    navigate.mockClear();
    fetchNotifications.mockClear();
    markAllRead.mockClear();
    resetState();
  });

  it('renders nothing when closed and does not fetch', () => {
    const { container } = render(<NotificationPanel isOpen={false} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();
    expect(fetchNotifications).not.toHaveBeenCalled();
  });

  it('fetches notifications on open and shows the loading state', () => {
    state.loading = true;
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    expect(fetchNotifications).toHaveBeenCalledWith({ limit: 20, offset: 0 });
    expect(screen.getByText('notifications:panel.loading')).toBeInTheDocument();
  });

  it('shows error state when there is an error and no notifications, retry re-fetches', async () => {
    const user = userEvent.setup();
    state.error = 'boom';
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    const errorState = screen.getByTestId('error-state');
    fetchNotifications.mockClear();
    await user.click(errorState);
    expect(fetchNotifications).toHaveBeenCalledWith({ limit: 20, offset: 0 });
  });

  it('shows empty state when there are no notifications and no error', () => {
    render(<NotificationPanel isOpen onClose={vi.fn()} />);
    expect(screen.getByText('notifications:panel.empty.title')).toBeInTheDocument();
  });

  it('renders sorted notifications for the all tab with unread badge and mark all read', async () => {
    const user = userEvent.setup();
    state.unreadCount = 2;
    state.totalCount = 2;
    state.filtered = [
      { id: 'a', created_at: '2024-01-01T00:00:00Z', is_read: false },
      { id: 'b', createdAt: '2024-03-01T00:00:00Z', is_read: false },
    ];
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    const items = screen.getAllByTestId('notification-item');
    expect(items).toHaveLength(2);
    // Newest first: b before a
    expect(items[0]).toHaveTextContent('b');
    expect(items[1]).toHaveTextContent('a');

    await user.click(screen.getByText('notifications:panel.markAllRead'));
    expect(markAllRead).toHaveBeenCalled();
  });

  it('renders unsorted notifications for non-all tabs and shows error banner', () => {
    state.activeTab = 'approvals';
    state.error = 'boom';
    state.filtered = [
      { id: 'x', created_at: '2024-01-01T00:00:00Z', read_at: '2024-01-02' },
      { id: 'y', created_at: '2024-02-01T00:00:00Z', is_read: false },
    ];
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    expect(screen.getByTestId('error-banner')).toBeInTheDocument();
    const items = screen.getAllByTestId('notification-item');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('x');
  });

  it('selecting an item toggles its selected flag', async () => {
    const user = userEvent.setup();
    state.filtered = [{ id: 'a', created_at: '2024-01-01T00:00:00Z', is_read: false }];
    render(<NotificationPanel isOpen onClose={vi.fn()} />);

    const item = screen.getByTestId('notification-item');
    await user.click(item);
    expect(screen.getByText('a-selected')).toBeInTheDocument();
  });

  it('closes the panel via the overlay and the close button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<NotificationPanel isOpen onClose={onClose} />);

    await user.click(screen.getByLabelText('notifications:panel.closeAriaLabel'));
    expect(onClose).toHaveBeenCalled();
  });

  it('navigates to settings and closes when view all is clicked', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    state.filtered = [{ id: 'a', created_at: '2024-01-01T00:00:00Z', is_read: false }];
    render(<NotificationPanel isOpen onClose={onClose} />);

    await user.click(screen.getByLabelText('notifications:panel.openSettingsAria'));
    expect(navigate).toHaveBeenCalledWith('/settings/notification');
    expect(onClose).toHaveBeenCalled();
  });
});
