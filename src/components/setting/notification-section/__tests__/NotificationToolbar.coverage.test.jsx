import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NotificationToolbar } from '../NotificationToolbar';

// Mirror the i18n stub used by the sibling component test so `t` returns a
// readable key/fallback and <Trans/> renders something assertable.
vi.mock('react-i18next', () => ({
  Trans: ({ i18nKey, values, components }) => (
    <span>
      {i18nKey}:{values.count}:{values.plural}
      {components?.strong}
    </span>
  ),
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));

vi.mock('@/components/notification/constants', () => ({
  getNotificationDisplayTag: (notification) => notification.tags || [],
  getNotificationVisualType: (notification) =>
    notification.visualType || notification.type || 'info',
  NOTIFICATION_GROUP_ORDER: ['approval', 'security', 'info'],
  NOTIFICATION_TYPE_STYLES: {
    approval: { label: 'Approval', accent: '#f97316' },
    security: { label: 'Security', accent: '#ef4444' },
    info: { label: 'Info', accent: '#2563eb' },
  },
  NOTIFICATION_TABS: [],
}));

vi.mock('@/components/ui/card', () => ({
  CardTitle: ({ children, ...props }) => <h2 {...props}>{children}</h2>,
  CardDescription: ({ children, ...props }) => <p {...props}>{children}</p>,
}));

const baseNotifications = [
  { id: '1', visualType: 'approval', tags: ['workflow'], is_read: false },
  { id: '2', visualType: 'security', tags: ['security'], read_at: '2026-01-01T00:00:00Z' },
  { id: '3', visualType: 'info', tags: ['workflow'], is_read: false },
];

const baseProps = {
  unreadCount: 2,
  notifications: baseNotifications,
  filters: { types: [], tags: [], statuses: [] },
  onFiltersChange: vi.fn(),
  isFilterOpen: false,
  onFilterToggle: vi.fn(),
  onFilterClose: vi.fn(),
  onMarkAllRead: vi.fn(),
};

const renderToolbar = (overrides = {}) =>
  render(<NotificationToolbar {...baseProps} {...overrides} />);

describe('NotificationToolbar - complementary coverage', () => {
  it('singularizes the unread summary when exactly one notification is unread', () => {
    renderToolbar({ unreadCount: 1 });
    // <Trans/> stub renders "key:count:plural" — plural should be empty for 1.
    expect(screen.getByText('toolbar.unread_summary:1:')).toBeInTheDocument();
  });

  it('pluralizes the unread summary when more than one notification is unread', () => {
    renderToolbar({ unreadCount: 5 });
    expect(screen.getByText('toolbar.unread_summary:5:s')).toBeInTheDocument();
  });

  it('toggleFilter removes an already-active type filter (covers the filter-out branch)', () => {
    const onFiltersChange = vi.fn();
    renderToolbar({
      isFilterOpen: true,
      filters: { types: ['approval'], tags: [], statuses: [] },
      onFiltersChange,
    });

    fireEvent.click(screen.getByRole('button', { name: /Approval/i }));
    expect(onFiltersChange).toHaveBeenCalledTimes(1);

    const updater = onFiltersChange.mock.calls[0][0];
    // The functional updater should drop the already-present value.
    const next = updater({ types: ['approval'], tags: [], statuses: [] });
    expect(next.types).toEqual([]);
  });

  it('toggleFilter adds a not-yet-active status filter (covers the add branch)', () => {
    const onFiltersChange = vi.fn();
    renderToolbar({
      isFilterOpen: true,
      filters: { types: [], tags: [], statuses: [] },
      onFiltersChange,
    });

    fireEvent.click(screen.getByRole('button', { name: /filter.status_options.read/i }));
    const updater = onFiltersChange.mock.calls[0][0];
    const next = updater({ types: [], tags: [], statuses: [] });
    expect(next.statuses).toEqual(['read']);
  });

  it('toggleFilter adds and removes tag filters via the functional updater', () => {
    const onFiltersChange = vi.fn();
    renderToolbar({
      isFilterOpen: true,
      filters: { types: [], tags: ['workflow'], statuses: [] },
      onFiltersChange,
    });

    fireEvent.click(screen.getByRole('button', { name: 'workflow' }));
    const removeUpdater = onFiltersChange.mock.calls[0][0];
    expect(removeUpdater({ types: [], tags: ['workflow'], statuses: [] }).tags).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'security' }));
    const addUpdater = onFiltersChange.mock.calls[1][0];
    expect(addUpdater({ types: [], tags: ['workflow'], statuses: [] }).tags).toEqual([
      'workflow',
      'security',
    ]);
  });

  it('hides the active-filter badge and clear-all action when no filters are active', () => {
    renderToolbar({
      isFilterOpen: true,
      filters: { types: [], tags: [], statuses: [] },
    });

    // No "clear all" action and no count badge when there are zero active filters.
    expect(screen.queryByRole('button', { name: 'toolbar.clear_all' })).not.toBeInTheDocument();
    // The filters panel title is present, confirming the panel rendered with no badge.
    expect(screen.getByText('toolbar.filters_panel_title')).toBeInTheDocument();
  });

  it('shows the active-filter count badge on the trigger and inside the panel', () => {
    renderToolbar({
      isFilterOpen: true,
      filters: { types: ['approval'], tags: ['workflow'], statuses: ['unread'] },
    });

    // 3 active filters -> badge with "3" appears on the trigger button.
    const filterButton = screen.getByRole('button', { name: /toolbar.filter/i });
    expect(within(filterButton).getByText('3')).toBeInTheDocument();

    // Clear-all is available in the panel when there are active filters.
    expect(screen.getByRole('button', { name: 'toolbar.clear_all' })).toBeInTheDocument();
  });

  it('clear-all in the panel resets filters to the empty set', () => {
    const onFiltersChange = vi.fn();
    renderToolbar({
      isFilterOpen: true,
      filters: { types: ['approval'], tags: [], statuses: [] },
      onFiltersChange,
    });

    fireEvent.click(screen.getByRole('button', { name: 'toolbar.clear_all' }));
    expect(onFiltersChange).toHaveBeenCalledWith({ types: [], tags: [], statuses: [] });
  });

  it('renders per-type notification counts inside the filter panel', () => {
    renderToolbar({
      isFilterOpen: true,
      filters: { types: [], tags: [], statuses: [] },
    });

    // The approval option button should display its computed count (1 approval).
    const approvalButton = screen.getByRole('button', { name: /Approval/i });
    expect(within(approvalButton).getByText('1')).toBeInTheDocument();
  });

  it('does not render the filter panel when closed', () => {
    renderToolbar({ isFilterOpen: false });
    expect(screen.queryByText('toolbar.filters_panel_title')).not.toBeInTheDocument();
  });

  it('removes the outside-click listener on unmount without invoking onClose', () => {
    const removeSpy = vi.spyOn(document, 'removeEventListener');
    const onFilterClose = vi.fn();
    const { unmount } = renderToolbar({ isFilterOpen: true, onFilterClose });

    unmount();
    expect(removeSpy).toHaveBeenCalledWith('mousedown', expect.any(Function));
    expect(onFilterClose).not.toHaveBeenCalled();
    removeSpy.mockRestore();
  });

  it('keeps the panel open when clicking inside the panel (no onClose)', () => {
    const onFilterClose = vi.fn();
    renderToolbar({
      isFilterOpen: true,
      filters: { types: ['approval'], tags: [], statuses: [] },
      onFilterClose,
    });

    // Clicking the panel title region should not trigger the outside-click close.
    fireEvent.mouseDown(screen.getByText('toolbar.filters_panel_title'));
    expect(onFilterClose).not.toHaveBeenCalled();
  });

  it('keeps the panel open when clicking the anchor (filter) button', () => {
    const onFilterClose = vi.fn();
    renderToolbar({ isFilterOpen: true, onFilterClose });

    fireEvent.mouseDown(screen.getByRole('button', { name: /toolbar.filter/i }));
    expect(onFilterClose).not.toHaveBeenCalled();
  });

  it('invokes onClose when a mousedown occurs outside the panel and anchor', () => {
    const onFilterClose = vi.fn();
    renderToolbar({ isFilterOpen: true, onFilterClose });

    fireEvent.mouseDown(document.body);
    expect(onFilterClose).toHaveBeenCalledTimes(1);
  });
});
