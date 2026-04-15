import { useAuthToken, useIsAuthenticated } from '@/hooks/use-auth';
import { useAppDispatch } from '@/hooks/useRedux';
import { useSSE } from '@/hooks/useSSE';
import { getBackendBaseUrl, joinBackendUrl } from '@/lib/backendUrl';
import {
  fetchUnreadCount,
  setSseConnected,
  sseNotificationReceived,
} from '@/redux/slices/notificationSlice';
import { getNotificationStreamUrl } from '@/services/notificationApiService';
import { useEffect, useMemo } from 'react';

const shouldDebugLog =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_NOTIFICATION_DEBUG === 'true';

const debugLog = (...args) => {
  if (shouldDebugLog) {
    console.log(...args);
  }
};

const buildNotificationStreamUrl = (token) => {
  if (!token) {
    return '';
  }

  const streamUrl = joinBackendUrl(getNotificationStreamUrl(), getBackendBaseUrl());
  const resolvedUrl = new URL(streamUrl);
  resolvedUrl.searchParams.set('token', token);
  return resolvedUrl.toString();
};

/**
 * Hook to manage SSE (Server-Sent Events) connection for real-time notifications.
 */
export function useNotificationStream() {
  const dispatch = useAppDispatch();
  const isAuthenticated = useIsAuthenticated();
  const token = useAuthToken();
  const streamUrl = useMemo(
    () => (isAuthenticated && token ? buildNotificationStreamUrl(token) : ''),
    [isAuthenticated, token]
  );
  const { data, error, isConnected } = useSSE(streamUrl);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      dispatch(setSseConnected(false));
      return;
    }

    dispatch(setSseConnected(isConnected));
  }, [dispatch, isAuthenticated, isConnected, token]);

  useEffect(() => {
    if (!isAuthenticated || !token || !isConnected) {
      return;
    }

    debugLog('[Notifications] SSE connected');
    void dispatch(fetchUnreadCount());
  }, [dispatch, isAuthenticated, isConnected, token]);

  useEffect(() => {
    if (!data) {
      return;
    }

    if (data.type === 'ping' || data.type === 'connected') {
      return;
    }

    if (data.type === 'notification' || data.type === 'message') {
      try {
        const notification = JSON.parse(data.data);
        dispatch(sseNotificationReceived(notification));
        debugLog('[Notifications] Received notification event');
      } catch (parseError) {
        console.error('[Notifications] Failed to parse notification:', parseError);
      }
    }
  }, [data, dispatch]);

  useEffect(() => {
    if (!error) {
      return;
    }

    console.warn('[Notifications] SSE connection error, reconnecting...', error);
  }, [error]);
}
