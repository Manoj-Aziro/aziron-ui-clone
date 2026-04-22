import { act, renderHook } from '@testing-library/react';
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
  const flushAsyncWork = async () => {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  };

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
    const getToken = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('Unauthorized'), { status: 401 }));

    const { result } = renderHook(() =>
      useSSE('/api/v1/notifications/stream', {
        getToken,
      })
    );

    await flushAsyncWork();

    expect(result.current.error?.status).toBe(401);

    act(() => {
      vi.advanceTimersByTime(60000);
    });

    expect(getToken).toHaveBeenCalledTimes(1);
    expect(MockEventSource.instances).toHaveLength(0);
    expect(result.current.isConnected).toBe(false);
  });

  it('keeps reconnecting on retryable SSE errors', async () => {
    const getToken = vi.fn().mockResolvedValue('valid-token');

    renderHook(() =>
      useSSE('/api/v1/notifications/stream', {
        getToken,
      })
    );

    await flushAsyncWork();

    expect(MockEventSource.instances).toHaveLength(1);
    expect(MockEventSource.instances[0].url).toContain('token=valid-token');

    act(() => {
      MockEventSource.instances[0].onerror?.({});
    });

    act(() => {
      vi.advanceTimersByTime(4000);
    });

    await flushAsyncWork();

    expect(MockEventSource.instances).toHaveLength(2);

    expect(getToken).toHaveBeenCalledTimes(2);
  });
});
