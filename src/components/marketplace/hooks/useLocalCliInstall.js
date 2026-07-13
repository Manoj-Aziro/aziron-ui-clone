import { useCallback, useState } from 'react';

// The aziron-cli loopback helper (`aziron skill serve`) listens here. Browser
// fetches are cross-origin → the helper enforces an Origin allowlist + a session
// token + a terminal consent prompt. This hook only DETECTS the helper and
// streams an install; it never sees the user's auth token (that stays CLI-side).
export const HELPER_BASE = 'http://127.0.0.1:7878';
const PING_TIMEOUT_MS = 1200;

/**
 * Parses a Server-Sent-Events stream from a fetch Response body, invoking
 * onEvent({ event, payload }) per frame. Used for POST /v1/skills/install
 * (EventSource can't POST, so we read the body stream manually).
 */
async function readSSE(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';
    for (const frame of frames) {
      const eventMatch = /event:\s*(.+)/.exec(frame);
      const dataMatch = /data:\s*([\s\S]+)/.exec(frame);
      if (!eventMatch) continue;
      let payload = null;
      if (dataMatch) {
        try {
          payload = JSON.parse(dataMatch[1].trim());
        } catch {
          payload = null;
        }
      }
      onEvent?.({ event: eventMatch[1].trim(), payload });
    }
  }
}

export function useLocalCliInstall() {
  // 'unknown' | 'available' | 'unavailable'
  const [helperState, setHelperState] = useState('unknown');
  const [tools, setTools] = useState([]);

  const ping = useCallback(async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
      const res = await fetch(`${HELPER_BASE}/v1/ping`, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`ping ${res.status}`);
      const data = await res.json().catch(() => ({}));
      const detected = Array.isArray(data.tools) ? data.tools : [];
      setTools(detected);
      setHelperState('available');
      return { available: true, tools: detected };
    } catch {
      setTools([]);
      setHelperState('unavailable');
      return { available: false, tools: [] };
    }
  }, []);

  const install = useCallback(async ({ slug, version, token, onEvent }) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${HELPER_BASE}/v1/skills/install`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ slug, version }),
    });
    if (!res.ok || !res.body) {
      throw new Error(`helper returned ${res.status}`);
    }
    await readSSE(res, onEvent);
  }, []);

  return { helperState, tools, ping, install };
}
