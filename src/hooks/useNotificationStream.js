import { useAuthToken, useIsAuthenticated } from '@/hooks/use-auth';
import { useAppDispatch } from '@/hooks/useRedux';
import { authFetch } from '@/lib/apiClient';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import {
  fetchUnreadCount,
  setSseConnected,
  sseNotificationReceived,
} from '@/redux/slices/notificationSlice';
import { getNotificationStreamUrl } from '@/services/notificationApiService';
import { useEffect } from 'react';

const INITIAL_RECONNECT_DELAY = 1000;
const MAX_RECONNECT_DELAY = 30000;
const shouldDebugLog =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_NOTIFICATION_DEBUG === 'true';

const debugLog = (...args) => {
  if (shouldDebugLog) {
    console.log(...args);
  }
};

const parseSseEvent = (rawEvent) => {
  return rawEvent.split('\n').reduce(
    (parsed, line) => {
      if (!line || line.startsWith(':')) {
        return parsed;
      }

      if (line.startsWith('event:')) {
        parsed.eventType = line.slice(6).trim() || 'message';
      }

      if (line.startsWith('data:')) {
        parsed.dataLines.push(line.slice(5).trim());
      }

      return parsed;
    },
    { eventType: 'message', dataLines: [] }
  );
};

/**
 * Hook to manage SSE (Server-Sent Events) connection for real-time notifications.
 * Uses `fetch` streaming so the Authorization header stays in the request header
 * instead of exposing the JWT in the URL query string.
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

    const streamUrl = `${getBackendBaseUrl()}${getNotificationStreamUrl()}`;
    let reconnectTimer = null;
    let reconnectDelay = INITIAL_RECONNECT_DELAY;
    let abortController = null;
    let isDisposed = false;

    const clearReconnectTimer = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (isDisposed) {
        return;
      }

      clearReconnectTimer();
      reconnectTimer = setTimeout(() => {
        void connect();
      }, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, MAX_RECONNECT_DELAY);
    };

    const handleEventPayload = (eventType, eventData) => {
      if (!eventData) {
        return;
      }

      if (eventType === 'connected') {
        reconnectDelay = INITIAL_RECONNECT_DELAY;
        dispatch(setSseConnected(true));
        void dispatch(fetchUnreadCount());
        debugLog('[Notifications] SSE connected');
        return;
      }

      if (eventType === 'ping') {
        return;
      }

      if (eventType === 'notification' || eventType === 'message') {
        try {
          const notification = JSON.parse(eventData);
          dispatch(sseNotificationReceived(notification));
          debugLog('[Notifications] Received notification event');
        } catch (error) {
          console.error('[Notifications] Failed to parse notification:', error);
        }
      }
    };

    const connect = async () => {
      if (isDisposed) {
        return;
      }

      clearReconnectTimer();
      abortController?.abort();
      abortController = new window.AbortController();

      try {
        const response = await authFetch(streamUrl, {
          method: 'GET',
          headers: {
            Accept: 'text/event-stream',
            'Cache-Control': 'no-cache',
          },
          credentials: 'same-origin',
          signal: abortController.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`Notification stream failed with status ${response.status}`);
        }

        dispatch(setSseConnected(true));
        reconnectDelay = INITIAL_RECONNECT_DELAY;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!isDisposed) {
          const { value, done } = await reader.read();

          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

          let boundaryIndex = buffer.indexOf('\n\n');
          while (boundaryIndex !== -1) {
            const rawEvent = buffer.slice(0, boundaryIndex).trim();
            buffer = buffer.slice(boundaryIndex + 2);

            if (rawEvent) {
              const { eventType, dataLines } = parseSseEvent(rawEvent);
              handleEventPayload(eventType, dataLines.join('\n'));
            }

            boundaryIndex = buffer.indexOf('\n\n');
          }
        }

        if (!isDisposed) {
          dispatch(setSseConnected(false));
          scheduleReconnect();
        }
      } catch (error) {
        if (isDisposed || error?.name === 'AbortError') {
          return;
        }

        console.warn('[Notifications] SSE connection error, reconnecting...');
        dispatch(setSseConnected(false));
        scheduleReconnect();
      }
    };

    void connect();

    return () => {
      isDisposed = true;
      clearReconnectTimer();
      abortController?.abort();
      dispatch(setSseConnected(false));
    };
  }, [dispatch, isAuthenticated, token]);
}
