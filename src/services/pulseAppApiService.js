import apiClient, { getAuthToken } from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
import { joinBackendUrl } from '@/lib/backendUrl';

/** Resolve auth token from Redux store, then localStorage fallback. */
const resolveToken = (explicitToken) => {
  if (explicitToken) return explicitToken;
  const fromStore = getAuthToken();
  if (fromStore) return fromStore;
  try { return JSON.parse(localStorage.getItem('aziron-auth'))?.token ?? ''; } catch { return ''; }
};

/**
 * Pulse App (Dynamic Application Factory) API Service.
 *
 * All live-data calls go through the backend route handler and keep
 * credentials server-side — do not fetch data sources directly from
 * the browser.
 */

/**
 * Generate a new app via SSE stream.
 * `onEvent(type, data)` is called for each SSE event: progress | error | done.
 * Accepts an optional `token` param; falls back to Redux store via getAuthToken().
 * Returns the abortController so callers can cancel.
 */
export const generateAppSSE = (payload, onEvent, token) => {
  const url = joinBackendUrl(API_ENDPOINTS.PULSE_APPS.GENERATE);

  const ctrl = new AbortController();

  (async () => {
    try {
      const resolvedToken = resolveToken(token);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          ...(resolvedToken ? { Authorization: `Bearer ${resolvedToken}` } : {}),
        },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        onEvent('error', err);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });

        const lines = buf.split('\n');
        buf = lines.pop(); // keep incomplete last line

        let eventType = 'message';
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            const raw = line.slice(5).trim();
            try {
              const parsed = JSON.parse(raw);
              // Bare data: lines with event_type "agent_response_chunk" are token chunks
              // streamed by the Pulse agents — same wire format as agent StreamMessage.
              if (eventType === 'message' && parsed?.event_type === 'agent_response_chunk') {
                onEvent('agent_chunk', parsed);
              } else {
                onEvent(eventType, parsed);
              }
            } catch {
              onEvent(eventType, raw);
            }
            eventType = 'message'; // reset
          }
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        onEvent('error', { error: err.message });
      }
    }
  })();

  return ctrl;
};

export const listApps = async ({ limit = 20, offset = 0 } = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.PULSE_APPS.LIST, {
    params: { limit, offset },
  });
  return response.data;
};

export const getApp = async (id) => {
  const response = await apiClient.get(API_ENDPOINTS.PULSE_APPS.GET(id));
  return response.data;
};

export const getAppVersions = async (id) => {
  const response = await apiClient.get(API_ENDPOINTS.PULSE_APPS.VERSIONS(id));
  return response.data;
};

export const deleteApp = async (id) => {
  await apiClient.delete(API_ENDPOINTS.PULSE_APPS.DELETE(id));
};

/**
 * Execute a data source route for a live app.
 * Returns { status_code, body, headers }.
 */
export const fetchDataRoute = async (appId, sourceId, params = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.PULSE_APPS.DATA(appId, sourceId), {
    params,
  });
  return response.data;
};

export const getVersion = async (appId, versionNumber) => {
  const response = await apiClient.get(API_ENDPOINTS.PULSE_APPS.VERSION(appId, versionNumber));
  return response.data;
};

export const restoreVersion = async (appId, versionNumber) => {
  const response = await apiClient.post(API_ENDPOINTS.PULSE_APPS.VERSION_RESTORE(appId, versionNumber));
  return response.data;
};

/**
 * Refine an existing app via SSE stream.
 * `onEvent(type, data)` is called for each SSE event.
 * Accepts an optional `token` param; falls back to Redux store via getAuthToken().
 * Returns the abortController so callers can cancel.
 */
export const refineAppSSE = (appId, payload, onEvent, token) => {
  const url = joinBackendUrl(API_ENDPOINTS.PULSE_APPS.REFINE(appId));

  const ctrl = new AbortController();

  (async () => {
    try {
      const resolvedToken = resolveToken(token);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          ...(resolvedToken ? { Authorization: `Bearer ${resolvedToken}` } : {}),
        },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        onEvent('error', err);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });

        const lines = buf.split('\n');
        buf = lines.pop();

        let eventType = 'message';
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            const raw = line.slice(5).trim();
            try {
              const parsed = JSON.parse(raw);
              onEvent(eventType, parsed);
            } catch {
              onEvent(eventType, raw);
            }
            eventType = 'message';
          }
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        onEvent('error', { error: err.message });
      }
    }
  })();

  return ctrl;
};
