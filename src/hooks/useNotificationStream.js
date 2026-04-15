import { useAuthToken, useIsAuthenticated } from '@/hooks/use-auth';
import { useAppDispatch } from '@/hooks/useRedux';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import {
  fetchUnreadCount,
  setSseConnected,
  sseNotificationReceived,
} from '@/redux/slices/notificationSlice';
import { getNotificationStreamUrl } from '@/services/notificationApiService';
import { useEffect } from 'react';

const INITIAL_RECONNECT_DELAY = 5000; // 5 seconds
const MAX_RETRY_ATTEMPTS = 3;

// HTTP status codes that are permanent failures — do not retry
const NON_RETRYABLE_STATUSES = new Set([401, 403, 404]);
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
    let abortController = null;
    let isDisposed = false;
    let retryCount = 0;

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

      retryCount += 1;
      if (retryCount > MAX_RETRY_ATTEMPTS) {
        debugLog('[Notifications] SSE max retries reached, giving up');
        return;
      }

      const delay = INITIAL_RECONNECT_DELAY * retryCount;
      debugLog(
        `[Notifications] Reconnecting in ${delay}ms (attempt ${retryCount}/${MAX_RETRY_ATTEMPTS})`
      );

      clearReconnectTimer();
      reconnectTimer = setTimeout(() => {
        void connect();
      }, delay);
    };

    const handleEventPayload = (eventType, eventData) => {
      if (!eventData) {
        return;
      }

      if (eventType === 'connected') {
        retryCount = 0;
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
      abortController = new AbortController();

      try {
        const response = await fetch(streamUrl, {
          method: 'GET',
          headers: {
            Accept: 'text/event-stream',
            Authorization: `Bearer ${token}`,
            'Cache-Control': 'no-cache',
          },
          credentials: 'same-origin',
          signal: abortController.signal,
        });

        if (!response.ok || !response.body) {
          const { status } = response;
          if (NON_RETRYABLE_STATUSES.has(status)) {
            console.warn(`[Notifications] SSE stream returned ${status}, not retrying`);
            dispatch(setSseConnected(false));
            return;
          }
          throw new Error(`Notification stream failed with status ${status}`);
        }

        dispatch(setSseConnected(true));
        retryCount = 0;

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
