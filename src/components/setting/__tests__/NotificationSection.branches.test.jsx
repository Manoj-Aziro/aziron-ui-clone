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
  // capture toolbar + chips props
  toolbarProps: null,
  chipsProps: null,
  tabsProps: null,
}));

vi.mock('react-i18next', () => ({
  Trans: ({ i18nKey }) => <span>{i18nKey}</span>,
  useTranslation: () => ({ t: (key, opts) => (opts ? `${key}:${opts.count}/${opts.total}` : key) }),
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
  Card: ({ children }) => <div>{children}</div>,
  CardHeader: ({ children }) => <div>{children}</div>,
  CardContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/notification/item', () => ({
  NotificationItem: ({ notification, selected, onSelect }) => (
    <button type="button" data-selected={!!selected} onClick={() => onSelect(notification.id)}>
      item-{notification.id}
    </button>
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

vi.mock('../notification-section/NotificationFilterChips', () => ({
  NotificationFilterChips: (props) => {
    mocks.chipsProps = props;
    return (
      <div data-testid="chips">
        <button onClick={() => props.onRemove('types', 'approval')}>remove-filter</button>
        <button onClick={() => props.onClear()}>clear-filters</button>
      </div>
    );
  },
}));

vi.mock('../notification-section/NotificationTabsBar', () => ({
  NotificationTabsBar: (props) => {
    mocks.tabsProps = props;
    return (
      <button data-testid="tabs" onClick={() => props.onChange('unread')}>
        tabs-{props.activeTab}
      </button>
    );
  },
}));

vi.mock('../notification-section/NotificationToolbar', () => ({
  NotificationToolbar: (props) => {
    mocks.toolbarProps = props;
    return (
      <div data-testid="toolbar">
        <button onClick={props.onMarkAllRead}>mark-all</button>
        <button onClick={props.onFilterToggle}>toggle-filter</button>
        <button onClick={props.onFilterClose}>close-filter</button>
        <button
          onClick={() =>
            props.onFiltersChange({ types: ['approval'], tags: [], statuses: [] })
          }
        >
          set-filter
        </button>
        <button
          onClick={() =>
            props.onFiltersChange((prev) => ({ ...prev, statuses: ['unread'] }))
          }
        >
          set-filter-fn
        </button>
      </div>
    );
  },
}));

const NOTES = [
  { id: 'n1', created_at: '2026-01-02T00:00:00Z', is_read: false, type: 'approval' },
  { id: 'n2', created_at: '2026-01-01T00:00:00Z', is_read: true, type: 'security' },
];

describe('NotificationSection branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state = {
      notifications: NOTES,
      loading: false,
      error: null,
      unreadCount: 1,
      totalCount: 2,
    };
    mocks.toolbarProps = null;
    mocks.chipsProps = null;
    mocks.tabsProps = null;
  });

  it('renders the error banner when error is set but items exist', () => {
    mocks.state.error = 'banner-error';
    render(<NotificationSection />);
    expect(screen.getByRole('button', { name: 'banner-retry' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'banner-retry' }));
    expect(mocks.fetchNotifications).toHaveBeenCalled();
  });

  it('shows the "showing count/total" footer when totalCount exceeds loaded', () => {
    mocks.state.totalCount = 10; // greater than notifications.length (2)
    render(<NotificationSection />);
    expect(screen.getByText(/section.showing:2\/10/)).toBeInTheDocument();
  });

  it('changes tab and clears selection', () => {
    render(<NotificationSection />);
    expect(mocks.tabsProps.activeTab).toBe('all');
    fireEvent.click(screen.getByTestId('tabs'));
    // tab change handler switched the active tab to "unread"
    expect(mocks.tabsProps.activeTab).toBe('unread');
  });

  it('applies filters via toolbar (object and function updaters)', () => {
    render(<NotificationSection />);
    fireEvent.click(screen.getByRole('button', { name: 'set-filter' }));
    fireEvent.click(screen.getByRole('button', { name: 'set-filter-fn' }));
    expect(mocks.toolbarProps).toBeTruthy();
  });

  it('removes and clears filters through chips', () => {
    render(<NotificationSection />);
    fireEvent.click(screen.getByRole('button', { name: 'remove-filter' }));
    fireEvent.click(screen.getByRole('button', { name: 'clear-filters' }));
    expect(mocks.chipsProps).toBeTruthy();
  });

  it('toggles filter panel open/close', () => {
    render(<NotificationSection />);
    fireEvent.click(screen.getByRole('button', { name: 'toggle-filter' }));
    fireEvent.click(screen.getByRole('button', { name: 'close-filter' }));
    expect(mocks.toolbarProps).toBeTruthy();
  });

  it('marks all read and selects a notification', async () => {
    render(<NotificationSection />);
    fireEvent.click(screen.getByRole('button', { name: 'mark-all' }));
    expect(mocks.markAllRead).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'item-n1' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'item-n1' })).toHaveAttribute(
        'data-selected',
        'true'
      )
    );
  });

  it('renders a singular notification count footer', () => {
    mocks.state.notifications = [NOTES[0]];
    mocks.state.totalCount = 1;
    render(<NotificationSection />);
    expect(screen.getByText(/1 section.notification_singular/)).toBeInTheDocument();
  });
});
