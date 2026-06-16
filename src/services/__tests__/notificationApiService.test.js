import { describe, expect, it, beforeEach, vi } from 'vitest';

const { apiClientMock } = vi.hoisted(() => ({
  apiClientMock: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClientMock }));

import {
  getNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  takeAction,
  dismissNotification,
  getNotificationStreamUrl,
} from '../notificationApiService';

const BASE = '/api/v1/notifications';

describe('notificationApiService', () => {
  beforeEach(() => {
    apiClientMock.get.mockReset().mockResolvedValue({ data: { ok: true } });
    apiClientMock.post.mockReset().mockResolvedValue({ data: { ok: true } });
    apiClientMock.delete.mockReset().mockResolvedValue({ data: { ok: true } });
  });

  it('getNotifications fetches with params and returns response.data', async () => {
    apiClientMock.get.mockResolvedValue({ data: { notifications: [], total: 0 } });
    const res = await getNotifications({ category: 'approvals', limit: 10 });
    expect(apiClientMock.get).toHaveBeenCalledWith(BASE, {
      params: { category: 'approvals', limit: 10 },
    });
    expect(res).toEqual({ notifications: [], total: 0 });
  });

  it('getNotifications defaults params to an empty object', async () => {
    await getNotifications();
    expect(apiClientMock.get).toHaveBeenCalledWith(BASE, { params: {} });
  });

  it('getUnreadCount hits the unread-count endpoint', async () => {
    apiClientMock.get.mockResolvedValue({ data: { unread_count: 5 } });
    const res = await getUnreadCount();
    expect(apiClientMock.get).toHaveBeenCalledWith(`${BASE}/unread-count`);
    expect(res).toEqual({ unread_count: 5 });
  });

  it('markRead posts to the per-id read endpoint', async () => {
    apiClientMock.post.mockResolvedValue({ data: { status: 'ok', id: 'n1' } });
    const res = await markRead('n1');
    expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/n1/read`);
    expect(res).toEqual({ status: 'ok', id: 'n1' });
  });

  it('markAllRead posts to read-all', async () => {
    apiClientMock.post.mockResolvedValue({ data: { marked_all: true } });
    const res = await markAllRead();
    expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/read-all`);
    expect(res).toEqual({ marked_all: true });
  });

  it('takeAction posts action_type and payload', async () => {
    apiClientMock.post.mockResolvedValue({ data: { action_executed: true } });
    const res = await takeAction('n2', 'approve_flow', { reason: 'lgtm' });
    expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/n2/action`, {
      action_type: 'approve_flow',
      payload: { reason: 'lgtm' },
    });
    expect(res).toEqual({ action_executed: true });
  });

  it('takeAction defaults payload to an empty object', async () => {
    await takeAction('n3', 'dismiss');
    expect(apiClientMock.post).toHaveBeenCalledWith(`${BASE}/n3/action`, {
      action_type: 'dismiss',
      payload: {},
    });
  });

  it('dismissNotification deletes by id', async () => {
    apiClientMock.delete.mockResolvedValue({ data: { status: 'ok', id: 'n4' } });
    const res = await dismissNotification('n4');
    expect(apiClientMock.delete).toHaveBeenCalledWith(`${BASE}/n4`);
    expect(res).toEqual({ status: 'ok', id: 'n4' });
  });

  it('getNotificationStreamUrl returns the stream path', () => {
    expect(getNotificationStreamUrl()).toBe(`${BASE}/stream`);
  });
});
