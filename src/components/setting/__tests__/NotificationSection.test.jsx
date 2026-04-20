import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import NotificationSection from '../NotificationSection';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  state: {
    notifications: [],
    loading: false,
    error: null,
    unreadCount: 0,
    totalCount: 0,
  },
  fetchNotifications: vi.fn(() => ({ type: 'fetchNotifications' })),
  fetchUnreadCount: vi.fn(() => ({ type: 'fetchUnreadCount' })),
  markAllRead: vi.fn(() => ({ type: 'markAllRead' })),
}));

vi.mock('react-i18next', () => ({
  Trans: ({ i18nKey, values, components }) => (
    <span>
      {i18nKey}:{values?.count}
      {components?.strong}
    </span>
  ),
  useTranslation: () => ({ t: (key) => key }),
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: (selector) => selector(mocks.state),
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  fetchNotifications: (...args) => mocks.fetchNotifications(...args),
  fetchUnreadCount: (...args) => mocks.fetchUnreadCount(...args),
  markAllRead: (...args) => mocks.markAllRead(...args),
  selectNotifications: (state) => state.notifications,
  selectLoading: (state) => state.loading,
  selectError: (state) => state.error,
  selectUnreadCount: (state) => state.unreadCount,
  selectTotalCount: (state) => state.totalCount,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardContent: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardDescription: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/notification/item', () => ({
  NotificationItem: ({ notification, onSelect }) => (
    <button
      type="button"
      onClick={() => onSelect(notification.id)}
    >{`item-${notification.id}`}</button>
  ),
}));

vi.mock('@/components/notification/error-state', () => ({
  NotificationFetchErrorBanner: ({ onRetry }) => (
    <button type="button" onClick={onRetry}>
      banner-retry
    </button>
  ),
  NotificationFetchErrorState: ({ onRetry }) => (
    <button type="button" onClick={onRetry}>
      state-retry
    </button>
  ),
}));

describe('NotificationSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state = {
      notifications: [],
      loading: false,
      error: null,
      unreadCount: 0,
      totalCount: 0,
    };
  });

  it('dispatches initial fetch actions', () => {
    render(<NotificationSection />);

    expect(mocks.fetchNotifications).toHaveBeenCalledWith({ limit: 100, offset: 0 });
    expect(mocks.fetchUnreadCount).toHaveBeenCalled();
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('renders loading state', () => {
    mocks.state.loading = true;

    render(<NotificationSection />);

    expect(screen.getByText('section.loading')).toBeInTheDocument();
  });

  it('renders empty state when no notifications exist', () => {
    render(<NotificationSection />);

    expect(screen.getByText('section.empty.title')).toBeInTheDocument();
    expect(screen.getByText('section.empty.description')).toBeInTheDocument();
  });

  it('renders error state when fetch fails with no items and supports retry', () => {
    mocks.state.error = 'failed';

    render(<NotificationSection />);

    fireEvent.click(screen.getByRole('button', { name: 'state-retry' }));
    expect(mocks.fetchNotifications).toHaveBeenCalled();
  });

  it('renders notifications list, supports selection, and mark-all-read', async () => {
    mocks.state.notifications = [
      { id: 'n1', created_at: '2026-01-02T00:00:00Z', is_read: false, type: 'approval' },
      { id: 'n2', created_at: '2026-01-01T00:00:00Z', is_read: true, type: 'security' },
    ];
    mocks.state.unreadCount = 1;
    mocks.state.totalCount = 2;

    render(<NotificationSection />);

    expect(screen.getByText('item-n1')).toBeInTheDocument();
    expect(screen.getByText('item-n2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /toolbar.markAllAsRead/i }));
    expect(mocks.markAllRead).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'item-n1' }));

    await waitFor(() => {
      expect(screen.getByText(/2 section.notification_plural/)).toBeInTheDocument();
    });
  });
});
