import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { dispatchMock, useSSEMock, getValidAccessTokenMock } = vi.hoisted(() => ({
  dispatchMock: vi.fn(),
  useSSEMock: vi.fn(() => ({ data: null, error: null, isConnected: false })),
  getValidAccessTokenMock: vi.fn(),
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthToken: () => 'stale-access-token',
  useIsAuthenticated: () => true,
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatchMock,
}));

vi.mock('@/hooks/useSSE', () => ({
  useSSE: useSSEMock,
}));

vi.mock('@/lib/apiClient', () => ({
  getValidAccessToken: getValidAccessTokenMock,
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: () => 'http://example.test',
  joinBackendUrl: (path, base) => `${base}${path}`,
}));

vi.mock('@/services/notificationApiService', () => ({
  getNotificationStreamUrl: () => '/api/v1/notifications/stream',
}));

vi.mock('@/config/featureFlags', () => ({
  isNotificationSystemEnabled: true,
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  fetchUnreadCount: () => ({ type: 'notifications/fetchUnreadCount' }),
  setSseConnected: (connected) => ({ type: 'notifications/setSseConnected', payload: connected }),
  sseNotificationReceived: (notification) => ({
    type: 'notifications/sseNotificationReceived',
    payload: notification,
  }),
}));

import { useNotificationStream } from '../useNotificationStream';

describe('useNotificationStream', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSSEMock.mockReturnValue({ data: null, error: null, isConnected: false });
    getValidAccessTokenMock.mockResolvedValue('fresh-access-token');
  });

  it('uses a refreshed access token when building the SSE stream URL', async () => {
    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(getValidAccessTokenMock).toHaveBeenCalledTimes(1);
      expect(useSSEMock).toHaveBeenLastCalledWith(
        'http://example.test/api/v1/notifications/stream?token=fresh-access-token'
      );
    });

    expect(useSSEMock).not.toHaveBeenLastCalledWith(
      'http://example.test/api/v1/notifications/stream?token=stale-access-token'
    );
  });
});
