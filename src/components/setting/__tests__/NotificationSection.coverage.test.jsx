import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import NotificationSection from '../NotificationSection';

// Complementary coverage tests for NotificationSection.jsx.
// The sibling NotificationSection.test.jsx already covers the initial fetch,
// loading, empty, error-state-retry and basic list/markAllRead paths. These
// cases mock the notification-section subcomponents so we can drive the
// otherwise-uncovered handlers (handleFiltersChange both branches,
// handleRemoveFilter, handleClearFilters, onFilterToggle/onFilterClose) and the
// error-banner / "showing more" / singular-label branches.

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
  Trans: ({ i18nKey }) => <span>{i18nKey}</span>,
  // Surface interpolation values so the "showing" branch is assertable.
  useTranslation: () => ({
    t: (key, opts) => {
      if (opts && (opts.count !== undefined || opts.total !== undefined)) {
        return `${key}:${opts.count}/${opts.total}`;
      }
      return key;
    },
  }),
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
  NotificationItem: ({ notification, selected, onSelect }) => (
    <button
      type="button"
      data-selected={selected ? 'true' : 'false'}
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

// Mock the notification-section subcomponents to expose every callback the
// parent wires up, so the parent handlers get exercised.
vi.mock('../notification-section/NotificationToolbar', () => ({
  NotificationToolbar: ({
    onFiltersChange,
    onFilterToggle,
    onFilterClose,
    onMarkAllRead,
    isFilterOpen,
  }) => (
    <div>
      <span data-testid="filter-open">{isFilterOpen ? 'open' : 'closed'}</span>
      <button type="button" onClick={onMarkAllRead}>
        toolbar-mark-all
      </button>
      <button type="button" onClick={onFilterToggle}>
        toolbar-filter-toggle
      </button>
      <button type="button" onClick={onFilterClose}>
        toolbar-filter-close
      </button>
      {/* functional updater branch of handleFiltersChange */}
      <button
        type="button"
        onClick={() => onFiltersChange((prev) => ({ ...prev, types: ['success'] }))}
      >
        toolbar-add-type-fn
      </button>
      {/* plain-value (non-function) branch of handleFiltersChange */}
      <button
        type="button"
        onClick={() => onFiltersChange({ types: ['error'], tags: [], statuses: [] })}
      >
        toolbar-set-filters-value
      </button>
    </div>
  ),
}));

vi.mock('../notification-section/NotificationTabsBar', () => ({
  NotificationTabsBar: ({ activeTab, onChange }) => (
    <div>
      <span data-testid="active-tab">{activeTab}</span>
      <button type="button" onClick={() => onChange('unread')}>
        tab-unread
      </button>
      <button type="button" onClick={() => onChange('all')}>
        tab-all
      </button>
    </div>
  ),
}));

vi.mock('../notification-section/NotificationFilterChips', () => ({
  NotificationFilterChips: ({ filters, onRemove, onClear }) => (
    <div>
      <span data-testid="chip-types">{filters.types.join(',')}</span>
      <button type="button" onClick={() => onRemove('types', 'success')}>
        chip-remove-success
      </button>
      <button type="button" onClick={onClear}>
        chip-clear
      </button>
    </div>
  ),
}));

const baseState = () => ({
  notifications: [],
  loading: false,
  error: null,
  unreadCount: 0,
  totalCount: 0,
});

describe('NotificationSection (coverage complement)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state = baseState();
  });

  it('toggles and closes the filter panel via toolbar callbacks', () => {
    render(<NotificationSection />);

    expect(screen.getByTestId('filter-open')).toHaveTextContent('closed');

    fireEvent.click(screen.getByRole('button', { name: 'toolbar-filter-toggle' }));
    expect(screen.getByTestId('filter-open')).toHaveTextContent('open');

    // Toggle again flips it back to closed (covers the prev => !prev branch).
    fireEvent.click(screen.getByRole('button', { name: 'toolbar-filter-toggle' }));
    expect(screen.getByTestId('filter-open')).toHaveTextContent('closed');

    // Open then explicitly close (covers onFilterClose).
    fireEvent.click(screen.getByRole('button', { name: 'toolbar-filter-toggle' }));
    expect(screen.getByTestId('filter-open')).toHaveTextContent('open');
    fireEvent.click(screen.getByRole('button', { name: 'toolbar-filter-close' }));
    expect(screen.getByTestId('filter-open')).toHaveTextContent('closed');
  });

  it('applies filters via functional updater and exposes filtered count', async () => {
    mocks.state.notifications = [
      { id: 'n1', created_at: '2026-01-02T00:00:00Z', is_read: false, type: 'approval' },
    ];

    render(<NotificationSection />);

    // Functional updater branch of handleFiltersChange.
    fireEvent.click(screen.getByRole('button', { name: 'toolbar-add-type-fn' }));

    await waitFor(() => {
      expect(screen.getByTestId('chip-types')).toHaveTextContent('success');
    });
    // activeFilterCount > 0 -> "filtered" marker rendered.
    expect(screen.getByText('section.filtered')).toBeInTheDocument();
  });

  it('applies filters via plain value updater (non-function branch)', async () => {
    render(<NotificationSection />);

    fireEvent.click(screen.getByRole('button', { name: 'toolbar-set-filters-value' }));

    await waitFor(() => {
      expect(screen.getByTestId('chip-types')).toHaveTextContent('error');
    });
  });

  it('removes a single filter and clears all filters', async () => {
    render(<NotificationSection />);

    // Add a type filter, then remove it.
    fireEvent.click(screen.getByRole('button', { name: 'toolbar-add-type-fn' }));
    await waitFor(() => {
      expect(screen.getByTestId('chip-types')).toHaveTextContent('success');
    });

    fireEvent.click(screen.getByRole('button', { name: 'chip-remove-success' }));
    await waitFor(() => {
      expect(screen.getByTestId('chip-types')).toHaveTextContent('');
    });

    // Add again, then clear all.
    fireEvent.click(screen.getByRole('button', { name: 'toolbar-add-type-fn' }));
    await waitFor(() => {
      expect(screen.getByTestId('chip-types')).toHaveTextContent('success');
    });
    fireEvent.click(screen.getByRole('button', { name: 'chip-clear' }));
    await waitFor(() => {
      expect(screen.getByTestId('chip-types')).toHaveTextContent('');
    });
  });

  it('changes tab and resets selection', async () => {
    mocks.state.notifications = [
      { id: 'n1', created_at: '2026-01-02T00:00:00Z', is_read: false, type: 'approval' },
      { id: 'n2', created_at: '2026-01-01T00:00:00Z', is_read: true, type: 'security' },
    ];

    render(<NotificationSection />);

    // Select an item first.
    fireEvent.click(screen.getByRole('button', { name: 'item-n1' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'item-n1' })).toHaveAttribute(
        'data-selected',
        'true'
      );
    });

    // Switch to the unread tab -> selection reset + only unread item shown.
    fireEvent.click(screen.getByRole('button', { name: 'tab-unread' }));
    await waitFor(() => {
      expect(screen.getByTestId('active-tab')).toHaveTextContent('unread');
    });
    expect(screen.getByRole('button', { name: 'item-n1' })).toHaveAttribute(
      'data-selected',
      'false'
    );
    expect(screen.queryByRole('button', { name: 'item-n2' })).not.toBeInTheDocument();
  });

  it('renders the error banner with items present and supports banner retry', () => {
    mocks.state.notifications = [
      { id: 'n1', created_at: '2026-01-02T00:00:00Z', is_read: false, type: 'approval' },
    ];
    mocks.state.error = 'soft-error';

    render(<NotificationSection />);

    // Items exist + error -> banner (not the full error state).
    expect(screen.queryByRole('button', { name: 'state-retry' })).not.toBeInTheDocument();
    const banner = screen.getByRole('button', { name: 'banner-retry' });
    expect(banner).toBeInTheDocument();
    expect(screen.getByText('item-n1')).toBeInTheDocument();

    fireEvent.click(banner);
    expect(mocks.fetchNotifications).toHaveBeenCalledWith({ limit: 100, offset: 0 });
  });

  it('dispatches markAllRead via the toolbar callback', () => {
    mocks.state.notifications = [
      { id: 'n1', created_at: '2026-01-02T00:00:00Z', is_read: false, type: 'approval' },
    ];
    mocks.state.unreadCount = 1;

    render(<NotificationSection />);

    fireEvent.click(screen.getByRole('button', { name: 'toolbar-mark-all' }));
    expect(mocks.markAllRead).toHaveBeenCalled();
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('renders singular notification label for a single item', () => {
    mocks.state.notifications = [
      { id: 'only', created_at: '2026-01-02T00:00:00Z', is_read: true, type: 'approval' },
    ];
    mocks.state.unreadCount = 0;
    mocks.state.totalCount = 1;

    render(<NotificationSection />);

    expect(screen.getByText(/section\.notification_singular/)).toBeInTheDocument();
  });

  it('renders the "showing N of total" hint when totalCount exceeds loaded notifications', () => {
    mocks.state.notifications = [
      { id: 'n1', created_at: '2026-01-02T00:00:00Z', is_read: false, type: 'approval' },
    ];
    mocks.state.unreadCount = 1;
    mocks.state.totalCount = 50;

    render(<NotificationSection />);

    // section.showing is rendered with count/total interpolation on the 'all'
    // tab with no active filters.
    expect(screen.getByText(/section\.showing:1\/50/)).toBeInTheDocument();
  });
});
