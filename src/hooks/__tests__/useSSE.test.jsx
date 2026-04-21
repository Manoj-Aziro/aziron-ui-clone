import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSSE } from '../useSSE';

class MockEventSource {
  static instances = [];

  constructor(url, options) {
    this.url = url;
    this.options = options;
    this.listeners = new Map();
    this.onerror = null;
    this.close = vi.fn();
    MockEventSource.instances.push(this);
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) || [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type, listener) {
    const listeners = this.listeners.get(type) || [];
    this.listeners.set(
      type,
      listeners.filter((entry) => entry !== listener)
    );
  }
}

describe('useSSE', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('stops reconnecting after a 401 preflight response', async () => {
    const bodyCancel = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 401,
        body: { cancel: bodyCancel },
      })
    );

    const { result } = renderHook(() => useSSE('/api/v1/notifications/stream?token=expired'));

    await waitFor(() => {
      expect(result.current.error?.status).toBe(401);
    });

    act(() => {
      vi.advanceTimersByTime(60000);
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(bodyCancel).toHaveBeenCalledTimes(1);
    expect(MockEventSource.instances).toHaveLength(0);
    expect(result.current.isConnected).toBe(false);
  });

  it('keeps reconnecting on retryable SSE errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        body: { cancel: vi.fn().mockResolvedValue(undefined) },
      })
    );

    renderHook(() => useSSE('/api/v1/notifications/stream?token=valid'));

    await waitFor(() => {
      expect(MockEventSource.instances).toHaveLength(1);
    });

    act(() => {
      MockEventSource.instances[0].onerror?.({});
    });

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    await waitFor(() => {
      expect(MockEventSource.instances).toHaveLength(2);
    });

    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
