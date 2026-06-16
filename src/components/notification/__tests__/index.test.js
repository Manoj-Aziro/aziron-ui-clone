import { describe, expect, it, vi } from 'vitest';

// Keep the barrel import light: stub the heaviest leaf modules.
vi.mock('@/components/notification/message', () => ({
  NotificationMessage: () => null,
}));
vi.mock('@/components/notification/item', () => ({ NotificationItem: () => null }));
vi.mock('@/components/notification/tabs', () => ({ NotificationTabs: () => null }));
vi.mock('@/components/notification/panel', () => ({ NotificationPanel: () => null }));
vi.mock('@/components/notification/app', () => ({ AppNotifications: () => null }));

import * as notificationIndex from '../index';

describe('notification index barrel', () => {
  it('re-exports constants and components', () => {
    expect(notificationIndex.NOTIFICATION_ICONS).toBeDefined();
    expect(notificationIndex.NOTIFICATION_TYPE_STYLES).toBeDefined();
    expect(notificationIndex.MOCK_NOTIFICATIONS).toBeDefined();
    expect(notificationIndex.NOTIFICATION_TABS).toBeDefined();
    expect(notificationIndex.NotificationItem).toBeDefined();
    expect(notificationIndex.NotificationMessage).toBeDefined();
    expect(notificationIndex.NotificationTabs).toBeDefined();
    expect(notificationIndex.NotificationPanel).toBeDefined();
    expect(notificationIndex.AppNotifications).toBeDefined();
  });
});
