import { describe, expect, it, vi } from 'vitest';

import {
  applyNotificationFilters,
  applyNotificationTab,
  countActiveFilters,
  getNotificationTagOptions,
  getNotificationTypeOptions,
  getUnreadCountForTab,
  isPersistentNotification,
  isUnreadNotification,
} from '../utils';
import { EMPTY_FILTERS, FILTER_STATUS_OPTIONS, SETTINGS_NOTIFICATION_TABS } from '../constants';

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

describe('settings notification utils', () => {
  const notifications = [
    {
      id: '1',
      category: 'approval',
      visualType: 'approval',
      tags: ['workflow', 'pending'],
      is_read: false,
      status: 'pending',
    },
    {
      id: '2',
      type: 'security',
      visualType: 'security',
      tags: ['security'],
      read_at: '2026-01-01T00:00:00Z',
      status: 'done',
    },
    {
      id: '3',
      type: 'info',
      visualType: 'info',
      tags: ['general'],
      readAt: null,
      persistent: true,
    },
  ];

  it('detects unread and persistent notifications across supported shapes', () => {
    expect(isUnreadNotification(notifications[0])).toBe(true);
    expect(isUnreadNotification(notifications[1])).toBe(false);
    expect(isUnreadNotification(notifications[2])).toBe(true);

    expect(isPersistentNotification(notifications[0])).toBe(true);
    expect(isPersistentNotification(notifications[1])).toBe(false);
    expect(isPersistentNotification(notifications[2])).toBe(true);
  });

  it('filters notifications by tab', () => {
    expect(applyNotificationTab(notifications, 'all')).toHaveLength(3);
    expect(applyNotificationTab(notifications, 'approvals')).toEqual([notifications[0]]);
    expect(applyNotificationTab(notifications, 'security')).toEqual([notifications[1]]);
    expect(applyNotificationTab(notifications, 'unread')).toEqual([
      notifications[0],
      notifications[2],
    ]);
    expect(applyNotificationTab(notifications, 'unknown')).toHaveLength(3);
  });

  it('applies type, tag, and status filters together', () => {
    expect(
      applyNotificationFilters(notifications, {
        types: ['approval'],
        tags: ['workflow'],
        statuses: ['unread', 'persistent'],
      })
    ).toEqual([notifications[0]]);

    expect(applyNotificationFilters(notifications, EMPTY_FILTERS)).toHaveLength(3);
  });

  it('counts active filters and unread items per tab', () => {
    expect(
      countActiveFilters({ types: ['approval'], tags: ['workflow'], statuses: ['unread'] })
    ).toBe(3);
    expect(getUnreadCountForTab(notifications, 'all')).toBe(2);
    expect(getUnreadCountForTab(notifications, 'security')).toBe(0);
  });

  it('builds visible type options and sorted tag options', () => {
    expect(getNotificationTypeOptions(notifications)).toEqual([
      { value: 'approval', label: 'Approval', color: '#f97316' },
      { value: 'security', label: 'Security', color: '#ef4444' },
      { value: 'info', label: 'Info', color: '#2563eb' },
    ]);

    expect(getNotificationTagOptions(notifications)).toEqual([
      { tag: 'general', color: '#2563eb' },
      { tag: 'pending', color: '#f97316' },
      { tag: 'security', color: '#ef4444' },
      { tag: 'workflow', color: '#f97316' },
    ]);
  });

  it('handles default/empty notification shapes for unread and persistent checks', () => {
    expect(isUnreadNotification()).toBe(true);
    expect(isUnreadNotification({})).toBe(true);
    expect(isUnreadNotification({ is_read: true })).toBe(false);
    expect(isUnreadNotification({ readAt: '2026-01-01' })).toBe(false);

    expect(isPersistentNotification()).toBe(false);
    expect(isPersistentNotification({})).toBe(false);
    expect(isPersistentNotification({ status: 'snoozed' })).toBe(true);
  });

  it('filters by read status branch', () => {
    expect(
      applyNotificationFilters(notifications, {
        types: [],
        tags: [],
        statuses: ['read'],
      })
    ).toEqual([notifications[1]]);
  });

  it('filters by persistent status branch only', () => {
    expect(
      applyNotificationFilters(notifications, {
        types: [],
        tags: [],
        statuses: ['persistent'],
      })
    ).toEqual([notifications[0], notifications[2]]);
  });

  it('returns empty when status filter matches nothing', () => {
    const allReadNotifications = [
      { id: 'x', is_read: true, status: 'done', tags: [] },
    ];
    expect(
      applyNotificationFilters(allReadNotifications, {
        types: [],
        tags: [],
        statuses: ['unread'],
      })
    ).toEqual([]);
  });

  it('applies tag-only filter via some-tag matching', () => {
    expect(
      applyNotificationFilters(notifications, {
        types: [],
        tags: ['security'],
        statuses: [],
      })
    ).toEqual([notifications[1]]);
  });

  it('approvals tab also matches approvals category and approval type', () => {
    const items = [
      { id: 'a', category: 'approvals' },
      { id: 'b', type: 'approval' },
      { id: 'c', category: 'other' },
    ];
    expect(applyNotificationTab(items, 'approvals')).toEqual([items[0], items[1]]);
  });

  it('exports settings notification constants', () => {
    expect(SETTINGS_NOTIFICATION_TABS.at(-1)).toEqual({ id: 'unread', label: 'tabs.unread' });
    expect(FILTER_STATUS_OPTIONS.map((item) => item.value)).toEqual([
      'unread',
      'read',
      'persistent',
    ]);
    expect(EMPTY_FILTERS).toEqual({ types: [], tags: [], statuses: [] });
  });
});
