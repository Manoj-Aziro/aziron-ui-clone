import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { authFetchMock, dispatchMock, useSSEMock, isAuthenticatedMock } = vi.hoisted(() => ({
  authFetchMock: vi.fn(),
  dispatchMock: vi.fn(),
  useSSEMock: vi.fn(() => ({ data: null, error: null, isConnected: false })),
  isAuthenticatedMock: vi.fn(() => true),
}));

vi.mock('@/hooks/use-auth', () => ({
  useIsAuthenticated: () => isAuthenticatedMock(),
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatchMock,
}));

vi.mock('@/hooks/useSSE', () => ({
  useSSE: useSSEMock,
}));

vi.mock('@/lib/apiClient', () => ({
  authFetch: authFetchMock,
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: () => 'http://example.test',
  joinBackendUrl: (path, base) => `${base}${path}`,
}));

vi.mock('@/services/notificationApiService', () => ({
  getNotificationStreamUrl: () => '/api/v1/notifications/stream',
}));

// Action creators return identifiable actions so we can assert dispatch calls.
vi.mock('@/redux/slices/notificationSlice', () => ({
  fetchUnreadCount: vi.fn(() => ({ type: 'notifications/fetchUnreadCount' })),
  setSseConnected: vi.fn((connected) => ({
    type: 'notifications/setSseConnected',
    payload: connected,
  })),
  sseNotificationReceived: vi.fn((notification) => ({
    type: 'notifications/sseNotificationReceived',
    payload: notification,
  })),
}));

import { useNotificationStream } from '../useNotificationStream';
import {
  fetchUnreadCount,
  setSseConnected,
  sseNotificationReceived,
} from '@/redux/slices/notificationSlice';

describe('useNotificationStream (coverage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isAuthenticatedMock.mockReturnValue(true);
    useSSEMock.mockReturnValue({ data: null, error: null, isConnected: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('dispatches setSseConnected(false) when not authenticated and uses empty stream URL', async () => {
    isAuthenticatedMock.mockReturnValue(false);

    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(setSseConnected).toHaveBeenCalledWith(false);
    });
    // streamUrl is '' when unauthenticated.
    expect(useSSEMock).toHaveBeenCalledWith('', expect.any(Object));
    // No fetchUnreadCount when unauthenticated.
    expect(fetchUnreadCount).not.toHaveBeenCalled();
  });

  it('dispatches setSseConnected(true) and fetchUnreadCount when authenticated and connected', async () => {
    useSSEMock.mockReturnValue({ data: null, error: null, isConnected: true });

    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(setSseConnected).toHaveBeenCalledWith(true);
    });
    expect(fetchUnreadCount).toHaveBeenCalledTimes(1);
    expect(dispatchMock).toHaveBeenCalledWith({ type: 'notifications/fetchUnreadCount' });
  });

  it('does not fetch unread count when authenticated but disconnected', async () => {
    useSSEMock.mockReturnValue({ data: null, error: null, isConnected: false });

    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(setSseConnected).toHaveBeenCalledWith(false);
    });
    expect(fetchUnreadCount).not.toHaveBeenCalled();
  });

  it('parses and dispatches a notification-type SSE event', async () => {
    const payload = { id: 7, title: 'Hi' };
    useSSEMock.mockReturnValue({
      data: { type: 'notification', data: JSON.stringify(payload) },
      error: null,
      isConnected: true,
    });

    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(sseNotificationReceived).toHaveBeenCalledWith(payload);
    });
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'notifications/sseNotificationReceived',
      payload,
    });
  });

  it('parses and dispatches a message-type SSE event', async () => {
    const payload = { id: 9 };
    useSSEMock.mockReturnValue({
      data: { type: 'message', data: JSON.stringify(payload) },
      error: null,
      isConnected: false,
    });

    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(sseNotificationReceived).toHaveBeenCalledWith(payload);
    });
  });

  it('logs an error and does not dispatch when notification payload is invalid JSON', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    useSSEMock.mockReturnValue({
      data: { type: 'notification', data: '{not valid json' },
      error: null,
      isConnected: true,
    });

    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(errSpy).toHaveBeenCalledWith(
        '[Notifications] Failed to parse notification:',
        expect.any(Error)
      );
    });
    expect(sseNotificationReceived).not.toHaveBeenCalled();
  });

  it('ignores ping events', async () => {
    useSSEMock.mockReturnValue({
      data: { type: 'ping' },
      error: null,
      isConnected: true,
    });

    renderHook(() => useNotificationStream());

    await new Promise((r) => setTimeout(r, 0));
    expect(sseNotificationReceived).not.toHaveBeenCalled();
  });

  it('ignores connected events', async () => {
    useSSEMock.mockReturnValue({
      data: { type: 'connected' },
      error: null,
      isConnected: true,
    });

    renderHook(() => useNotificationStream());

    await new Promise((r) => setTimeout(r, 0));
    expect(sseNotificationReceived).not.toHaveBeenCalled();
  });

  it('ignores unknown event types without dispatching', async () => {
    useSSEMock.mockReturnValue({
      data: { type: 'something-else', data: '{}' },
      error: null,
      isConnected: true,
    });

    renderHook(() => useNotificationStream());

    await new Promise((r) => setTimeout(r, 0));
    expect(sseNotificationReceived).not.toHaveBeenCalled();
  });

  it('warns about auth failure (401) without treating it as reconnect', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = { status: 401 };
    useSSEMock.mockReturnValue({ data: null, error, isConnected: false });

    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(warnSpy).toHaveBeenCalledWith(
        '[Notifications] SSE connection stopped after authorization failure',
        error
      );
    });
  });

  it('warns about auth failure (403) without treating it as reconnect', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = { status: 403 };
    useSSEMock.mockReturnValue({ data: null, error, isConnected: false });

    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(warnSpy).toHaveBeenCalledWith(
        '[Notifications] SSE connection stopped after authorization failure',
        error
      );
    });
  });

  it('warns about a generic SSE error and signals reconnect', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = { status: 500 };
    useSSEMock.mockReturnValue({ data: null, error, isConnected: false });

    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(warnSpy).toHaveBeenCalledWith(
        '[Notifications] SSE connection error, reconnecting...',
        error
      );
    });
  });
});
