import { useAuthToken, useIsAuthenticated } from '@/hooks/use-auth';
import { useAppDispatch } from '@/hooks/useRedux';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import {
  fetchUnreadCount,
  setSseConnected,
  sseNotificationReceived,
} from '@/redux/slices/notificationSlice';
import { useEffect } from 'react';

/**
 * Hook to manage SSE (Server-Sent Events) connection for real-time notifications
 * Automatically connects when user is authenticated and disconnects on logout
 * Handles reconnection with exponential backoff on connection failure
 *
 * Usage:
 *   useNotificationStream(); // Call in authenticated app root or layout
 *
 * Connection flow:
 *   1. Listen for 'connected' event → fetch initial unread count
 *   2. Listen for 'notification' events → dispatch to Redux
 *   3. On error → close connection and retry with exponential backoff
 */
export function useNotificationStream() {
  const dispatch = useAppDispatch();
  const isAuthenticated = useIsAuthenticated();
  const token = useAuthToken();

  useEffect(() => {
    if (!isAuthenticated || !token) {
      dispatch(setSseConnected(false));
      return;
    }

    const baseUrl = getBackendBaseUrl();
    // Pass the JWT as a query parameter because the browser's native EventSource
    // API does not support custom request headers.
    const streamUrl = `${baseUrl}/api/v1/notifications/stream?token=${encodeURIComponent(token)}`;

    let eventSource = null;
    let reconnectTimer = null;
    let reconnectDelay = 1000; // Start with 1 second, exponential backoff

    const connect = () => {
      if (eventSource) {
        eventSource.close();
      }

      try {
        // The native EventSource API does not support custom headers.
        // Authentication is handled via the ?token= query parameter in the URL.
        // eslint-disable-next-line no-undef
        eventSource = new EventSource(streamUrl);

        eventSource.addEventListener('connected', (_event) => {
          console.log('[Notifications] SSE connected');
          reconnectDelay = 1000; // Reset backoff on successful connection
          dispatch(setSseConnected(true));
          // Fetch initial unread count
          dispatch(fetchUnreadCount());
        });

        eventSource.addEventListener('notification', (event) => {
          try {
            const notification = JSON.parse(event.data);
            console.log('[Notifications] Received:', notification);
            dispatch(sseNotificationReceived(notification));
          } catch (error) {
            console.error('[Notifications] Failed to parse notification:', error);
          }
        });

        eventSource.addEventListener('ping', () => {
          // Ping event keeps connection alive; no action needed
        });

        eventSource.onerror = () => {
          console.warn('[Notifications] SSE connection error, reconnecting...');
          dispatch(setSseConnected(false));
          eventSource.close();

          // Exponential backoff: 1s, 2s, 4s, 8s... up to 30s
          reconnectDelay = Math.min(reconnectDelay * 2, 30000);
          reconnectTimer = setTimeout(connect, reconnectDelay);
        };
      } catch (error) {
        console.error('[Notifications] Failed to create EventSource:', error);
        dispatch(setSseConnected(false));

        reconnectDelay = Math.min(reconnectDelay * 2, 30000);
        reconnectTimer = setTimeout(connect, reconnectDelay);
      }
    };

    // Initial connection
    connect();

    // Cleanup on unmount or token change
    return () => {
      if (eventSource) {
        eventSource.close();
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      dispatch(setSseConnected(false));
    };
  }, [isAuthenticated, token, dispatch]);
}
