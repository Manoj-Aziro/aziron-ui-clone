import { useCallback, useEffect, useRef, useState } from 'react';

const INITIAL_RECONNECT_DELAY = 4000;
const MAX_RECONNECT_DELAY = 30000;
const STALE_CONNECTION_TIMEOUT = 30000;
const NON_RETRYABLE_STATUS_CODES = new Set([401, 403, 410]);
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

const DEFAULT_FETCH_TRANSPORT = 'fetch';
const DEFAULT_EVENTSOURCE_TRANSPORT = 'eventsource';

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

const getMessageOrigin = (url) => {
  try {
    return toAbsoluteUrl(url).origin;
  } catch {
    return '';
  }
};

const normalizeMessageEvent = (event) => ({
  type: event.type || 'message',
  data: event.data ?? '',
  lastEventId: event.lastEventId ?? '',
  origin: event.origin ?? '',
});

const normalizeStatusCode = (value) => {
  const status = Number(value);
  return Number.isInteger(status) ? status : null;
};

const extractErrorStatus = (event) => {
  return (
    normalizeStatusCode(event?.status) ||
    normalizeStatusCode(event?.target?.status) ||
    normalizeStatusCode(event?.currentTarget?.status) ||
    normalizeStatusCode(event?.response?.status) ||
    normalizeStatusCode(event?.error?.status)
  );
};

const isNonRetryableStatus = (status) => {
  return status != null && NON_RETRYABLE_STATUS_CODES.has(status);
};

const createSseError = (message, status = null) => {
  const error = new Error(message);

  if (status != null) {
    error.status = status;
  }

  return error;
};

const withAuthToken = async (url, getToken) => {
  if (!url || typeof getToken !== 'function') {
    return url;
  }

  const token = await getToken();

  if (!token) {
    throw createSseError('SSE token is missing', 401);
  }

  try {
    const resolvedUrl = toAbsoluteUrl(url);
    return resolvedUrl.toString();
  } catch {
    throw createSseError('SSE URL is invalid');
  }
};

const parseSseEventBlock = (block, origin = '') => {
  const lines = block.split(/\r?\n/);
  const dataLines = [];
  let type = 'message';
  let lastEventId = '';
  let hasFields = false;

  lines.forEach((line) => {
    if (!line || line.startsWith(':')) {
      return;
    }

    const separatorIndex = line.indexOf(':');
    const field = separatorIndex === -1 ? line : line.slice(0, separatorIndex);
    const rawValue = separatorIndex === -1 ? '' : line.slice(separatorIndex + 1);
    const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;

    switch (field) {
      case 'event':
        type = value || 'message';
        hasFields = true;
        break;
      case 'data':
        dataLines.push(value);
        hasFields = true;
        break;
      case 'id':
        lastEventId = value;
        hasFields = true;
        break;
      default:
        break;
    }
  });

  if (!hasFields) {
    return null;
  }

  return normalizeMessageEvent({
    type,
    data: dataLines.join('\n'),
    lastEventId,
    origin,
  });
};

export const parseSseResponseBuffer = (buffer, origin = '') => {
  const events = [];
  let remaining = buffer;

  while (remaining) {
    const separatorMatch = remaining.match(/\r?\n\r?\n/);

    if (!separatorMatch) {
      break;
    }

    const separator = separatorMatch[0];
    const block = remaining.slice(0, separatorMatch.index);
    remaining = remaining.slice(separatorMatch.index + separator.length);

    const event = parseSseEventBlock(block, origin);
    if (event) {
      events.push(event);
    }
  }

  return {
    events,
    remainder: remaining,
  };
};

const createFetchSseHeaders = (headers, lastEventId) => {
  const fetchHeaders = new globalThis.Headers(headers ?? {});
  fetchHeaders.set('Accept', 'text/event-stream');
  fetchHeaders.set('Cache-Control', 'no-cache');

  if (lastEventId) {
    fetchHeaders.set('Last-Event-ID', lastEventId);
  }

  return fetchHeaders;
};

const isFetchConnectionClosed = (abortController, isManuallyClosedRef, isStaleConnect) =>
  abortController.signal.aborted || isManuallyClosedRef.current || isStaleConnect();

const readFetchSseStream = async ({
  reader,
  decoder,
  abortController,
  isStaleConnect,
  messageOrigin,
  handleMessage,
}) => {
  let buffer = '';

  while (!abortController.signal.aborted && !isStaleConnect()) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const parsed = parseSseResponseBuffer(buffer, messageOrigin);
    buffer = parsed.remainder;
    parsed.events.forEach((event) => handleMessage(event));
  }

  buffer += decoder.decode();
  const parsed = parseSseResponseBuffer(`${buffer}\n\n`, messageOrigin);
  parsed.events.forEach((event) => handleMessage(event));
};

/**
 * useSSE creates a resilient EventSource connection with manual reconnect support.
 *
 * @param {string} url
 * @param {{
 *   withCredentials?: boolean,
 *   transport?: 'eventsource' | 'fetch',
 *   fetchImpl?: typeof fetch,
 *   headers?: HeadersInit,
 *   getToken?: () => Promise<string>,
 * }} [options]
 * @returns {{
 *   data: { type: string, data: string, lastEventId: string, origin: string } | null,
 *   error: Error | null,
 *   isConnected: boolean,
 *   reconnect: () => void,
 *   close: () => void,
 * }}
 */
export function useSSE(url, options = {}) {
  const {
    withCredentials = false,
    transport = DEFAULT_EVENTSOURCE_TRANSPORT,
    fetchImpl = globalThis.fetch,
    headers = undefined,
    getToken = null,
  } = options;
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
  const latestOptionsRef = useRef({
    withCredentials,
    transport,
    fetchImpl,
    headers,
    getToken,
  });
  const connectRef = useRef(null);
  const connectSequenceRef = useRef(0);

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

      const connectSequence = connectSequenceRef.current + 1;
      connectSequenceRef.current = connectSequence;

      const isStaleConnect = () => connectSequenceRef.current !== connectSequence;

      const scheduleReconnect = (retryReason = 'retry') => {
        if (!latestUrlRef.current || isManuallyClosedRef.current || isStaleConnect()) {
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

        if (!latestUrlRef.current || isManuallyClosedRef.current || isStaleConnect()) {
          return;
        }

        staleTimerRef.current = setTimeout(() => {
          if (isManuallyClosedRef.current || isStaleConnect()) {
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

      const stopReconnect = (status, stopReason) => {
        const fatalError = createSseError(`SSE connection failed with status ${status}`, status);

        debugLog(`stopping reconnects after ${stopReason}`, { status });
        isManuallyClosedRef.current = true;
        clearReconnectTimer();
        closeActiveSource(`fatal ${status}`);

        if (isMountedRef.current) {
          setError(fatalError);
        }
      };

      const handleOpen = () => {
        if (isStaleConnect()) {
          return;
        }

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
        if (isStaleConnect()) {
          return;
        }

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

      const handleRetryableError = (errorOrStatus, retryReason = 'error') => {
        if (isManuallyClosedRef.current || isStaleConnect()) {
          return;
        }

        const statusCode =
          typeof errorOrStatus === 'number' ? errorOrStatus : extractErrorStatus(errorOrStatus);

        if (isNonRetryableStatus(statusCode)) {
          stopReconnect(statusCode, retryReason);
          return;
        }

        debugLog('connection error', errorOrStatus);
        if (isMountedRef.current) {
          if (errorOrStatus instanceof Error) {
            setError(errorOrStatus);
          } else {
            setError(createSseError('SSE connection error', statusCode));
          }
        }

        closeActiveSource(retryReason);
        scheduleReconnect(retryReason);
      };

      const openFetchConnection = async () => {
        if (typeof latestOptionsRef.current.fetchImpl !== 'function') {
          if (isMountedRef.current) {
            setError(new Error('Fetch SSE transport is not supported in this environment'));
          }
          return;
        }

        clearReconnectTimer();
        closeActiveSource(reason);

        const abortController = new globalThis.AbortController();
        sourceRef.current = {
          close: () => abortController.abort(),
        };

        const fetchHeaders = createFetchSseHeaders(
          latestOptionsRef.current.headers,
          lastEventIdRef.current
        );

        const nextUrl = latestUrlRef.current;
        debugLog(`opening fetch connection (${reason})`);

        try {
          const response = await latestOptionsRef.current.fetchImpl(nextUrl, {
            method: 'GET',
            headers: fetchHeaders,
            signal: abortController.signal,
            credentials: latestOptionsRef.current.withCredentials ? 'include' : 'same-origin',
            cache: 'no-store',
          });

          if (isFetchConnectionClosed(abortController, isManuallyClosedRef, isStaleConnect)) {
            return;
          }

          if (!response.ok) {
            const statusCode = normalizeStatusCode(response.status);
            await response.body?.cancel?.();

            if (isNonRetryableStatus(statusCode)) {
              stopReconnect(statusCode, 'fetch auth failure');
              return;
            }

            throw createSseError(
              `SSE connection failed with status ${response.status}`,
              statusCode
            );
          }

          if (!response.body) {
            throw new Error('SSE response body is not readable');
          }

          handleOpen();

          const reader = response.body.getReader();
          const decoder = new globalThis.TextDecoder();
          const messageOrigin = getMessageOrigin(response.url || nextUrl);

          await readFetchSseStream({
            reader,
            decoder,
            abortController,
            isStaleConnect,
            messageOrigin,
            handleMessage,
          });

          if (!isFetchConnectionClosed(abortController, isManuallyClosedRef, isStaleConnect)) {
            debugLog('fetch connection ended');
            closeActiveSource('fetch eof');
            scheduleReconnect('fetch eof');
          }
        } catch (fetchError) {
          if (abortController.signal.aborted || isManuallyClosedRef.current || isStaleConnect()) {
            return;
          }

          handleRetryableError(
            fetchError instanceof Error ? fetchError : new Error('SSE connection error'),
            'fetch error'
          );
        }
      };

      const openEventSourceConnection = async () => {
        if (typeof window === 'undefined' || typeof window.EventSource === 'undefined') {
          if (isMountedRef.current) {
            setError(new Error('EventSource is not supported in this environment'));
          }
          return;
        }

        clearReconnectTimer();
        closeActiveSource(reason);

        let nextUrl = withLastEventId(latestUrlRef.current, lastEventIdRef.current);

        try {
          nextUrl = await withAuthToken(nextUrl, latestOptionsRef.current.getToken);
        } catch (authError) {
          const statusCode = extractErrorStatus(authError) || 401;
          stopReconnect(statusCode, 'token resolution failure');
          return;
        }

        if (isStaleConnect() || !latestUrlRef.current || isManuallyClosedRef.current) {
          return;
        }

        debugLog(`opening connection (${reason})`);

        const eventSource = new window.EventSource(nextUrl, {
          withCredentials: latestOptionsRef.current.withCredentials,
        });

        sourceRef.current = eventSource;

        const handleEventSourceError = (event) => {
          if (isManuallyClosedRef.current || isStaleConnect()) {
            return;
          }

          handleRetryableError(event, 'event source error');
        };

        eventSource.addEventListener('open', handleOpen);
        listenerCleanupRef.current.push(() => eventSource.removeEventListener('open', handleOpen));

        for (const eventType of [...new Set(DEFAULT_EVENT_TYPES)]) {
          eventSource.addEventListener(eventType, handleMessage);
          listenerCleanupRef.current.push(() => {
            eventSource.removeEventListener(eventType, handleMessage);
          });
        }

        eventSource.onerror = handleEventSourceError;
        listenerCleanupRef.current.push(() => {
          eventSource.onerror = null;
        });
      };

      if (latestOptionsRef.current.transport === DEFAULT_FETCH_TRANSPORT) {
        void openFetchConnection();
        return;
      }

      void openEventSourceConnection();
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
    latestOptionsRef.current = {
      withCredentials,
      transport,
      fetchImpl,
      headers,
      getToken,
    };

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
  }, [
    clearListeners,
    clearReconnectTimer,
    clearStaleTimer,
    fetchImpl,
    getToken,
    headers,
    transport,
    url,
    withCredentials,
  ]);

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
