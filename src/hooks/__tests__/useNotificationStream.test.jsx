import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authFetchMock, dispatchMock, useSSEMock } = vi.hoisted(() => ({
  authFetchMock: vi.fn(),
  dispatchMock: vi.fn(),
  useSSEMock: vi.fn(() => ({ data: null, error: null, isConnected: false })),
}));

vi.mock('@/hooks/use-auth', () => ({
  useIsAuthenticated: () => true,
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
  });

  it('uses authenticated fetch transport without embedding the auth token in the URL', async () => {
    renderHook(() => useNotificationStream());

    await waitFor(() => {
      expect(useSSEMock).toHaveBeenLastCalledWith(
        'http://example.test/api/v1/notifications/stream',
        expect.objectContaining({
          transport: 'fetch',
          fetchImpl: authFetchMock,
        })
      );
    });
  });
});
