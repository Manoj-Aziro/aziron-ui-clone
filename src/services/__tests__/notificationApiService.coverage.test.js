import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiClient } = vi.hoisted(() => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClient }));

import * as svc from '../notificationApiService';

const BASE_PATH = '/api/v1/notifications';

describe('notificationApiService', () => {
  beforeEach(() => {
    apiClient.get.mockReset().mockResolvedValue({ data: { ok: 'get' } });
    apiClient.post.mockReset().mockResolvedValue({ data: { ok: 'post' } });
    apiClient.put.mockReset().mockResolvedValue({ data: { ok: 'put' } });
    apiClient.delete.mockReset().mockResolvedValue({ data: { ok: 'delete' } });
  });

  describe('getNotifications', () => {
    it('GETs base path with provided params and unwraps data', async () => {
      const params = { category: 'approvals', type: 'approval', limit: 10, offset: 5 };
      apiClient.get.mockResolvedValueOnce({ data: { notifications: [{ id: '1' }], total: 1 } });

      const result = await svc.getNotifications(params);

      expect(apiClient.get).toHaveBeenCalledWith(BASE_PATH, { params });
      expect(result).toEqual({ notifications: [{ id: '1' }], total: 1 });
    });

    it('defaults params to empty object when called with no args', async () => {
      apiClient.get.mockResolvedValueOnce({ data: { notifications: [], total: 0 } });

      const result = await svc.getNotifications();

      expect(apiClient.get).toHaveBeenCalledWith(BASE_PATH, { params: {} });
      expect(result).toEqual({ notifications: [], total: 0 });
    });

    it('propagates rejection from apiClient', async () => {
      const err = new Error('network down');
      apiClient.get.mockRejectedValueOnce(err);

      await expect(svc.getNotifications()).rejects.toThrow('network down');
    });
  });

  describe('getUnreadCount', () => {
    it('GETs unread-count endpoint and unwraps data', async () => {
      apiClient.get.mockResolvedValueOnce({ data: { unread_count: 7 } });

      const result = await svc.getUnreadCount();

      expect(apiClient.get).toHaveBeenCalledWith(`${BASE_PATH}/unread-count`);
      expect(result).toEqual({ unread_count: 7 });
    });
  });

  describe('markRead', () => {
    it('POSTs to the per-notification read endpoint with the id', async () => {
      apiClient.post.mockResolvedValueOnce({
        data: { status: 'ok', id: 'abc', notification_status: 'read' },
      });

      const result = await svc.markRead('abc');

      expect(apiClient.post).toHaveBeenCalledWith(`${BASE_PATH}/abc/read`);
      expect(result).toEqual({ status: 'ok', id: 'abc', notification_status: 'read' });
    });
  });

  describe('markAllRead', () => {
    it('POSTs to the read-all endpoint and unwraps data', async () => {
      apiClient.post.mockResolvedValueOnce({
        data: { status: 'ok', marked_all: true, notification_status: 'read' },
      });

      const result = await svc.markAllRead();

      expect(apiClient.post).toHaveBeenCalledWith(`${BASE_PATH}/read-all`);
      expect(result).toEqual({ status: 'ok', marked_all: true, notification_status: 'read' });
    });
  });

  describe('takeAction', () => {
    it('POSTs action with provided payload', async () => {
      apiClient.post.mockResolvedValueOnce({
        data: { status: 'ok', id: 'n1', action_executed: 'approve_flow' },
      });

      const payload = { flow_id: 'f1' };
      const result = await svc.takeAction('n1', 'approve_flow', payload);

      expect(apiClient.post).toHaveBeenCalledWith(`${BASE_PATH}/n1/action`, {
        action_type: 'approve_flow',
        payload,
      });
      expect(result).toEqual({ status: 'ok', id: 'n1', action_executed: 'approve_flow' });
    });

    it('defaults payload to empty object when omitted', async () => {
      apiClient.post.mockResolvedValueOnce({ data: { status: 'ok' } });

      await svc.takeAction('n2', 'snooze');

      expect(apiClient.post).toHaveBeenCalledWith(`${BASE_PATH}/n2/action`, {
        action_type: 'snooze',
        payload: {},
      });
    });
  });

  describe('dismissNotification', () => {
    it('DELETEs the per-notification endpoint and unwraps data', async () => {
      apiClient.delete.mockResolvedValueOnce({ data: { status: 'ok', id: 'd1' } });

      const result = await svc.dismissNotification('d1');

      expect(apiClient.delete).toHaveBeenCalledWith(`${BASE_PATH}/d1`);
      expect(result).toEqual({ status: 'ok', id: 'd1' });
    });
  });

  describe('getNotificationStreamUrl', () => {
    it('returns the SSE stream URL without making a network call', () => {
      expect(svc.getNotificationStreamUrl()).toBe(`${BASE_PATH}/stream`);
      expect(apiClient.get).not.toHaveBeenCalled();
    });
  });
});
