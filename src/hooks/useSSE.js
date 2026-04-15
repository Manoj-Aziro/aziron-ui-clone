import { useCallback, useEffect, useRef, useState } from 'react';

const INITIAL_RECONNECT_DELAY = 2000;
const MAX_RECONNECT_DELAY = 30000;
const STALE_CONNECTION_TIMEOUT = 30000;
const DEFAULT_EVENT_TYPES = [
  'message',
  'connected',
  'ping',
  'notification',
  'stream_start',
  'stream_end',
  'done',
  'approval_needed',
  'security_alert',
  'flow_event',
  'agent_event',
  'custom',
];

const shouldDebugLog = import.meta.env.DEV && import.meta.env.VITE_ENABLE_SSE_DEBUG !== 'false';

const debugLog = (...args) => {
  if (shouldDebugLog) {
    console.info('[useSSE]', ...args);
  }
};

const toAbsoluteUrl = (url) => {
  const baseOrigin =
    typeof window !== 'undefined' && typeof window.location?.origin === 'string'
      ? window.location.origin
      : 'http://localhost';

  return new URL(url, baseOrigin);
};

const withLastEventId = (url, lastEventId) => {
  if (!url || !lastEventId) {
    return url;
  }

  try {
    const resolvedUrl = toAbsoluteUrl(url);
    resolvedUrl.searchParams.set('lastEventId', lastEventId);
    return resolvedUrl.toString();
  } catch {
    return url;
  }
};

const normalizeMessageEvent = (event) => ({
  type: event.type || 'message',
  data: event.data ?? '',
  lastEventId: event.lastEventId ?? '',
  origin: event.origin ?? '',
});

/**
 * useSSE creates a resilient EventSource connection with manual reconnect support.
 *
 * @param {string} url
 * @param {{ withCredentials?: boolean }} [options]
 * @returns {{
 *   data: { type: string, data: string, lastEventId: string, origin: string } | null,
 *   error: Error | null,
 *   isConnected: boolean,
 *   reconnect: () => void,
 *   close: () => void,
 * }}
 */
export function useSSE(url, options = {}) {
  const { withCredentials = false } = options;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [isConnected, setIsConnected] = useState(false);

  const sourceRef = useRef(null);
  const listenerCleanupRef = useRef([]);
  const reconnectTimerRef = useRef(null);
  const staleTimerRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const lastEventIdRef = useRef('');
  const isMountedRef = useRef(false);
  const isManuallyClosedRef = useRef(false);
  const isConnectedRef = useRef(false);
  const latestUrlRef = useRef(url);
  const latestOptionsRef = useRef({ withCredentials });
  const connectRef = useRef(null);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const clearStaleTimer = useCallback(() => {
    if (staleTimerRef.current) {
      clearTimeout(staleTimerRef.current);
      staleTimerRef.current = null;
    }
  }, []);

  const clearListeners = useCallback(() => {
    listenerCleanupRef.current.forEach((cleanup) => cleanup());
    listenerCleanupRef.current = [];
  }, []);

  const closeActiveSource = useCallback(
    (reason = 'close') => {
      clearListeners();
      clearStaleTimer();

      if (sourceRef.current) {
        debugLog(`closing connection (${reason})`);
        sourceRef.current.close();
        sourceRef.current = null;
      }

      isConnectedRef.current = false;
      if (isMountedRef.current) {
        setIsConnected(false);
      }
    },
    [clearListeners, clearStaleTimer]
  );

  const connect = useCallback(
    (reason = 'connect') => {
      if (!latestUrlRef.current || isManuallyClosedRef.current) {
        return;
      }

      const scheduleReconnect = (retryReason = 'retry') => {
        if (!latestUrlRef.current || isManuallyClosedRef.current) {
          return;
        }

        clearReconnectTimer();
        reconnectAttemptRef.current += 1;

        const delay = Math.min(
          INITIAL_RECONNECT_DELAY * 2 ** Math.max(reconnectAttemptRef.current - 1, 0),
          MAX_RECONNECT_DELAY
        );

        debugLog(`reconnecting in ${delay}ms after ${retryReason}`, {
          attempt: reconnectAttemptRef.current,
        });

        reconnectTimerRef.current = setTimeout(() => {
          connectRef.current?.(`scheduled ${retryReason}`);
        }, delay);
      };

      const resetStaleTimer = () => {
        clearStaleTimer();

        if (!latestUrlRef.current || isManuallyClosedRef.current) {
          return;
        }

        staleTimerRef.current = setTimeout(() => {
          if (isManuallyClosedRef.current) {
            return;
          }

          debugLog('stale connection detected, reconnecting');
          if (isMountedRef.current) {
            setError(new Error('SSE connection became stale'));
          }

          closeActiveSource('stale');
          scheduleReconnect('stale');
        }, STALE_CONNECTION_TIMEOUT);
      };

      if (typeof window === 'undefined' || typeof window.EventSource === 'undefined') {
        if (isMountedRef.current) {
          setError(new Error('EventSource is not supported in this environment'));
        }
        return;
      }

      clearReconnectTimer();
      closeActiveSource(reason);

      const nextUrl = withLastEventId(latestUrlRef.current, lastEventIdRef.current);
      debugLog(`opening connection (${reason})`);

      const eventSource = new window.EventSource(nextUrl, {
        withCredentials: latestOptionsRef.current.withCredentials,
      });

      sourceRef.current = eventSource;

      const handleOpen = () => {
        reconnectAttemptRef.current = 0;
        isConnectedRef.current = true;

        if (isMountedRef.current) {
          setError(null);
          setIsConnected(true);
        }

        debugLog('connection opened');
        resetStaleTimer();
      };

      const handleMessage = (event) => {
        if (event.lastEventId) {
          lastEventIdRef.current = event.lastEventId;
        }

        if (isMountedRef.current) {
          setError(null);
          setData(normalizeMessageEvent(event));
        }

        if (!isConnectedRef.current) {
          isConnectedRef.current = true;
          if (isMountedRef.current) {
            setIsConnected(true);
          }
        }

        resetStaleTimer();
      };

      const handleError = () => {
        if (isManuallyClosedRef.current) {
          return;
        }

        debugLog('connection error');
        if (isMountedRef.current) {
          setError(new Error('SSE connection error'));
        }

        closeActiveSource('error');
        scheduleReconnect('error');
      };

      eventSource.addEventListener('open', handleOpen);
      listenerCleanupRef.current.push(() => eventSource.removeEventListener('open', handleOpen));

      [...new Set(DEFAULT_EVENT_TYPES)].forEach((eventType) => {
        eventSource.addEventListener(eventType, handleMessage);
        listenerCleanupRef.current.push(() =>
          eventSource.removeEventListener(eventType, handleMessage)
        );
      });

      eventSource.onerror = handleError;
      listenerCleanupRef.current.push(() => {
        eventSource.onerror = null;
      });
    },
    [clearReconnectTimer, clearStaleTimer, closeActiveSource]
  );

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  const reconnect = useCallback(() => {
    if (!latestUrlRef.current) {
      return;
    }

    isManuallyClosedRef.current = false;
    reconnectAttemptRef.current = 0;
    clearReconnectTimer();
    connectRef.current?.('manual reconnect');
  }, [clearReconnectTimer]);

  const close = useCallback(() => {
    isManuallyClosedRef.current = true;
    reconnectAttemptRef.current = 0;
    clearReconnectTimer();
    closeActiveSource('manual close');

    if (isMountedRef.current) {
      setError(null);
    }
  }, [clearReconnectTimer, closeActiveSource]);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    latestUrlRef.current = url;
    latestOptionsRef.current = { withCredentials };

    if (!url) {
      isManuallyClosedRef.current = true;
      reconnectAttemptRef.current = 0;
      clearReconnectTimer();
      clearListeners();
      clearStaleTimer();
      if (sourceRef.current) {
        sourceRef.current.close();
        sourceRef.current = null;
      }
      isConnectedRef.current = false;

      return undefined;
    }

    isManuallyClosedRef.current = false;
    reconnectAttemptRef.current = 0;
    lastEventIdRef.current = '';
    connectRef.current?.('url change');

    return undefined;
  }, [clearListeners, clearReconnectTimer, clearStaleTimer, url, withCredentials]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return undefined;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !isManuallyClosedRef.current) {
        reconnect();
      }
    };

    const handleOnline = () => {
      if (!isManuallyClosedRef.current) {
        reconnect();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, [reconnect]);

  useEffect(() => {
    return () => {
      clearReconnectTimer();
      close();
    };
  }, [clearReconnectTimer, close]);

  return {
    data,
    error,
    isConnected,
    reconnect,
    close,
  };
}
