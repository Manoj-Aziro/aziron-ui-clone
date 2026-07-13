import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NotificationFilterChips } from '../NotificationFilterChips';
import { NotificationTabsBar } from '../NotificationTabsBar';
import { NotificationToolbar } from '../NotificationToolbar';

vi.mock('react-i18next', () => ({
  Trans: ({ i18nKey, values, components }) => (
    <span>
      {i18nKey}:{values.count}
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
  NOTIFICATION_TABS: [
    { id: 'all', label: 'tabs.all' },
    { id: 'approvals', label: 'tabs.approvals' },
    { id: 'security', label: 'tabs.security' },
  ],
}));

vi.mock('@/components/ui/card', () => ({
  CardTitle: ({ children, ...props }) => <h2 {...props}>{children}</h2>,
  CardDescription: ({ children, ...props }) => <p {...props}>{children}</p>,
}));

describe('settings notification components', () => {
  const notifications = [
    { id: '1', visualType: 'approval', tags: ['workflow'], is_read: false },
    { id: '2', visualType: 'security', tags: ['security'], read_at: '2026-01-01T00:00:00Z' },
  ];

  it('renders filter chips and forwards remove and clear actions', () => {
    const onRemove = vi.fn();
    const onClear = vi.fn();

    render(
      <NotificationFilterChips
        filters={{ types: ['approval'], tags: ['workflow'], statuses: ['unread'] }}
        notifications={notifications}
        onRemove={onRemove}
        onClear={onClear}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Approval/i }));
    expect(onRemove).toHaveBeenCalledWith('types', 'approval');

    fireEvent.click(screen.getByRole('button', { name: /workflow/i }));
    expect(onRemove).toHaveBeenCalledWith('tags', 'workflow');

    fireEvent.click(screen.getByRole('button', { name: 'toolbar.clear_all' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('renders status chips with translated and raw labels and tag/type style fallbacks', () => {
    const onRemove = vi.fn();
    // 'general' tag belongs to a notification whose visualType is unknown -> info style fallback
    const chipNotifications = [
      { id: '9', visualType: 'unknown-visual', tags: ['general'] },
    ];
    render(
      <NotificationFilterChips
        filters={{
          types: ['unknown-type'],
          tags: ['general'],
          statuses: ['unread', 'made-up-status'],
        }}
        notifications={chipNotifications}
        onRemove={onRemove}
        onClear={vi.fn()}
      />
    );

    // translated status label (starts with filter.status_options.)
    expect(
      screen.getByRole('button', { name: /filter.status_options.unread/i })
    ).toBeInTheDocument();
    // raw label fallback for a status value not present in FILTER_STATUS_OPTIONS
    expect(
      screen.getByRole('button', { name: /made-up-status/i })
    ).toBeInTheDocument();

    // tag chip uses the info style fallback (sample has unknown visual type)
    fireEvent.click(screen.getByRole('button', { name: /general/i }));
    expect(onRemove).toHaveBeenCalledWith('tags', 'general');

    // unknown type uses info style fallback label
    fireEvent.click(screen.getByRole('button', { name: /Info/i }));
    expect(onRemove).toHaveBeenCalledWith('types', 'unknown-type');
  });

  it('returns null when there are no active chips', () => {
    const { container } = render(
      <NotificationFilterChips
        filters={{ types: [], tags: [], statuses: [] }}
        notifications={notifications}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders tabs, unread badges, and notifies tab changes', () => {
    const onChange = vi.fn();
    render(
      <NotificationTabsBar activeTab="all" notifications={notifications} onChange={onChange} />
    );

    expect(screen.getByRole('button', { name: /tabs.all/i })).toBeInTheDocument();
    expect(screen.getAllByText('1').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /tabs.security/i }));
    expect(onChange).toHaveBeenCalledWith('security');
  });

  it('renders toolbar summary, marks all read, opens filters, toggles filters, and closes on outside click', async () => {
    const onFiltersChange = vi.fn();
    const onFilterToggle = vi.fn();
    const onFilterClose = vi.fn();
    const onMarkAllRead = vi.fn();

    const { rerender } = render(
      <NotificationToolbar
        unreadCount={2}
        notifications={notifications}
        filters={{ types: ['approval'], tags: [], statuses: [] }}
        onFiltersChange={onFiltersChange}
        isFilterOpen={false}
        onFilterToggle={onFilterToggle}
        onFilterClose={onFilterClose}
        onMarkAllRead={onMarkAllRead}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /toolbar.markAllAsRead/i }));
    expect(onMarkAllRead).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /toolbar.filter/i }));
    expect(onFilterToggle).toHaveBeenCalledTimes(1);

    rerender(
      <NotificationToolbar
        unreadCount={2}
        notifications={notifications}
        filters={{ types: ['approval'], tags: [], statuses: [] }}
        onFiltersChange={onFiltersChange}
        isFilterOpen
        onFilterToggle={onFilterToggle}
        onFilterClose={onFilterClose}
        onMarkAllRead={onMarkAllRead}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Approval/i }));
    expect(onFiltersChange).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /filter.status_options.unread/i }));
    expect(onFiltersChange).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'workflow' }));
    expect(onFiltersChange).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByRole('button', { name: 'toolbar.clear_all' }));
    expect(onFiltersChange).toHaveBeenCalledTimes(4);

    fireEvent.mouseDown(document.body);
    await waitFor(() => {
      expect(onFilterClose).toHaveBeenCalled();
    });
  });

  it('shows all-read summary without mark-all button when unread count is zero', () => {
    render(
      <NotificationToolbar
        unreadCount={0}
        notifications={notifications}
        filters={{ types: [], tags: [], statuses: [] }}
        onFiltersChange={vi.fn()}
        isFilterOpen={false}
        onFilterToggle={vi.fn()}
        onFilterClose={vi.fn()}
        onMarkAllRead={vi.fn()}
      />
    );

    expect(screen.getByText('toolbar.all_read')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /toolbar.markAllAsRead/i })
    ).not.toBeInTheDocument();
  });
});
