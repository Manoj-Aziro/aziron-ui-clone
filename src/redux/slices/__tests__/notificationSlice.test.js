import { describe, expect, it } from 'vitest';

import reducer, { fetchNotifications, sseNotificationReceived } from '../notificationSlice';

describe('notificationSlice review fixes', () => {
  it('keeps unreadCount stable for duplicate unread SSE updates and decreases it when the same notification becomes read', () => {
    let state = reducer(undefined, { type: '@@INIT' });

    state = reducer(
      state,
      sseNotificationReceived({
        id: 'notif-1',
        title: 'Approval needed',
        category: 'approvals',
        type: 'approval',
        is_read: false,
        created_at: '2026-04-08T10:00:00Z',
      })
    );

    expect(state.unreadCount).toBe(1);

    state = reducer(
      state,
      sseNotificationReceived({
        id: 'notif-1',
        title: 'Approval needed',
        category: 'approvals',
        type: 'approval',
        is_read: false,
        created_at: '2026-04-08T10:00:01Z',
      })
    );

    expect(state.unreadCount).toBe(1);

    state = reducer(
      state,
      sseNotificationReceived({
        id: 'notif-1',
        title: 'Approval completed',
        category: 'approvals',
        type: 'approval',
        is_read: true,
        read_at: '2026-04-08T10:00:02Z',
        created_at: '2026-04-08T10:00:02Z',
      })
    );

    expect(state.unreadCount).toBe(0);
  });

  it('merges filtered fetch results with existing notifications instead of replacing other categories', () => {
    let state = reducer(undefined, { type: '@@INIT' });

    state = reducer(
      state,
      sseNotificationReceived({
        id: 'security-1',
        title: 'Security alert',
        category: 'security',
        type: 'security',
        is_read: false,
        created_at: '2026-04-08T09:00:00Z',
      })
    );

    state = reducer(
      state,
      fetchNotifications.fulfilled(
        {
          notifications: [
            {
              id: 'approval-1',
              title: 'Approve deployment',
              category: 'approvals',
              type: 'approval',
              is_read: false,
              created_at: '2026-04-08T11:00:00Z',
            },
          ],
          total: 1,
        },
        'request-1',
        { category: 'approvals', offset: 0 }
      )
    );

    expect(state.notifications.map((notification) => notification.id)).toEqual(
      expect.arrayContaining(['security-1', 'approval-1'])
    );
    expect(state.unreadCount).toBe(2);
  });
});
