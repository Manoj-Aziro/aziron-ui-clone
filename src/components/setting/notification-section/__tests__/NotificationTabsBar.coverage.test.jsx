import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NotificationTabsBar } from '../NotificationTabsBar';

// i18n stub: returns defaultValue when provided, otherwise the key.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => opts?.defaultValue || key,
  }),
}));

// Mock the upstream notification constants so we control the tab definitions.
// One tab ("custom") uses a label that does NOT start with "tabs." to exercise
// the `t(`tabs.${id}`, { defaultValue: label })` branch of the component.
vi.mock('@/components/notification/constants', () => ({
  getNotificationDisplayTag: (notification) => notification.tags || [],
  getNotificationVisualType: (notification) =>
    notification.visualType || notification.type || 'info',
  NOTIFICATION_GROUP_ORDER: ['approval', 'security', 'info'],
  NOTIFICATION_TYPE_STYLES: {
    info: { label: 'Info', accent: '#2563eb' },
  },
  NOTIFICATION_TABS: [
    { id: 'all', label: 'tabs.all' },
    { id: 'custom', label: 'Custom Plain Label' },
  ],
}));

describe('NotificationTabsBar (coverage)', () => {
  const notifications = [
    { id: '1', visualType: 'info', is_read: false },
    { id: '2', visualType: 'info', is_read: true },
  ];

  it('renders the tabs.-prefixed label via direct translation and a plain label via fallback', () => {
    render(
      <NotificationTabsBar activeTab="all" notifications={notifications} onChange={vi.fn()} />
    );

    // "tabs.all" startsWith('tabs.') -> t('tabs.all') returns the key (no defaultValue)
    expect(screen.getByRole('button', { name: /tabs\.all/i })).toBeInTheDocument();
    // "Custom Plain Label" does NOT start with 'tabs.' -> uses defaultValue fallback
    expect(screen.getByRole('button', { name: /Custom Plain Label/i })).toBeInTheDocument();
    // The 'unread' tab from SETTINGS_NOTIFICATION_TABS is also present.
    expect(screen.getByRole('button', { name: /tabs\.unread/i })).toBeInTheDocument();
  });

  it('shows unread badges only when the tab has unread notifications', () => {
    render(
      <NotificationTabsBar activeTab="all" notifications={notifications} onChange={vi.fn()} />
    );

    // Exactly one notification is unread; both "all" and "unread" tabs surface a "1".
    const badges = screen.getAllByText('1');
    expect(badges.length).toBeGreaterThan(0);
  });

  it('renders no unread badges when all notifications are read', () => {
    const allRead = [
      { id: '1', visualType: 'info', is_read: true },
      { id: '2', visualType: 'info', is_read: true },
    ];

    render(<NotificationTabsBar activeTab="all" notifications={allRead} onChange={vi.fn()} />);

    // unreadTabCount === 0 -> no badge span rendered for any tab.
    expect(screen.queryByText('1')).not.toBeInTheDocument();
    expect(screen.queryByText('2')).not.toBeInTheDocument();
  });

  it('applies active styling to the active tab and inactive styling otherwise', () => {
    render(
      <NotificationTabsBar activeTab="custom" notifications={notifications} onChange={vi.fn()} />
    );

    const activeBtn = screen.getByRole('button', { name: /Custom Plain Label/i });
    expect(activeBtn.className).toContain('border-[#2563eb]');

    const inactiveBtn = screen.getByRole('button', { name: /tabs\.all/i });
    expect(inactiveBtn.className).toContain('border-transparent');
  });

  it('invokes onChange with the clicked tab id', () => {
    const onChange = vi.fn();
    render(
      <NotificationTabsBar activeTab="all" notifications={notifications} onChange={onChange} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Custom Plain Label/i }));
    expect(onChange).toHaveBeenCalledWith('custom');

    fireEvent.click(screen.getByRole('button', { name: /tabs\.unread/i }));
    expect(onChange).toHaveBeenCalledWith('unread');
  });
});
