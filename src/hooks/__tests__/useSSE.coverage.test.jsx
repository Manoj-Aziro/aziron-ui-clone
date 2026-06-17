import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, afterEach } from 'vitest';

import { parseSseResponseBuffer, useSSE } from '@/hooks/useSSE';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseSseResponseBuffer', () => {
  it('returns no events when there is no blank-line separator', () => {
    const result = parseSseResponseBuffer('data: hello');
    expect(result.events).toEqual([]);
    expect(result.remainder).toBe('data: hello');
  });

  it('skips comment-only and empty blocks (no fields)', () => {
    const result = parseSseResponseBuffer(': just a comment\n\n');
    expect(result.events).toEqual([]);
    expect(result.remainder).toBe('');
  });

  it('parses multiple events and preserves trailing remainder', () => {
    const buffer =
      'event: ping\ndata: 1\n\nevent: notification\ndata: {"id":1}\nid: e2\n\ndata: partial';
    const result = parseSseResponseBuffer(buffer, 'https://x.test');
    expect(result.events).toHaveLength(2);
    expect(result.events[0]).toEqual({
      type: 'ping',
      data: '1',
      lastEventId: '',
      origin: 'https://x.test',
    });
    expect(result.events[1]).toEqual({
      type: 'notification',
      data: '{"id":1}',
      lastEventId: 'e2',
      origin: 'https://x.test',
    });
    expect(result.remainder).toBe('data: partial');
  });

  it('defaults event type to message and handles fields with no value/separator', () => {
    const result = parseSseResponseBuffer('data\nfoo: bar\ndata: line2\n\n');
    expect(result.events[0].type).toBe('message');
    expect(result.events[0].data).toBe('\nline2');
  });

  it('treats an empty event value as message', () => {
    const result = parseSseResponseBuffer('event:\ndata: x\n\n');
    expect(result.events[0].type).toBe('message');
  });
});

describe('useSSE - no url and lifecycle', () => {
  it('returns disconnected state and a no-op reconnect when url is falsy', () => {
    const { result } = renderHook(() => useSSE('', { transport: 'fetch', fetchImpl: vi.fn() }));
    expect(result.current.isConnected).toBe(false);
    expect(result.current.data).toBeNull();
    act(() => {
      result.current.reconnect();
    });
    expect(result.current.isConnected).toBe(false);
  });

  it('close() sets manually closed and clears error', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => new Promise(() => {}));
    const { result } = renderHook(() =>
      useSSE('/api/stream', { transport: 'fetch', fetchImpl })
    );
    act(() => {
      result.current.close();
    });
    expect(result.current.error).toBeNull();
    expect(result.current.isConnected).toBe(false);
  });
});

describe('useSSE - fetch transport edge cases', () => {
  it('reports an error when fetchImpl is not a function', async () => {
    const { result } = renderHook(() =>
      useSSE('/api/stream', { transport: 'fetch', fetchImpl: null })
    );
    await waitFor(() => {
      expect(result.current.error?.message).toContain('not supported');
    });
  });

  it('errors when the response body is not readable', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, url: 'https://x.test', body: null });
    const { result } = renderHook(() =>
      useSSE('/api/stream', { transport: 'fetch', fetchImpl })
    );
    await waitFor(() => {
      expect(result.current.error?.message).toContain('not readable');
    });
  });

  it('connects, emits data and schedules reconnect after EOF', async () => {
    vi.useFakeTimers();
    try {
      const encoder = new globalThis.TextEncoder();
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          url: 'https://x.test/api/stream',
          body: new globalThis.ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode('event: notification\ndata: {"id":1}\nid: e7\n\n'));
              controller.close();
            },
          }),
        })
        .mockImplementationOnce(() => new Promise(() => {}));

      const { result } = renderHook(() =>
        useSSE('/api/stream', { transport: 'fetch', fetchImpl })
      );

      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(result.current.data?.lastEventId).toBe('e7');

      // EOF schedules a reconnect after the initial backoff delay
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('forwards custom headers and uses include credentials when withCredentials is set', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => new Promise(() => {}));
    renderHook(() =>
      useSSE('/api/stream', {
        transport: 'fetch',
        fetchImpl,
        withCredentials: true,
        headers: { 'X-Test': '1' },
      })
    );
    await waitFor(() => expect(fetchImpl).toHaveBeenCalled());
    const opts = fetchImpl.mock.calls[0][1];
    expect(opts.credentials).toBe('include');
    expect(opts.headers.get('X-Test')).toBe('1');
    expect(opts.headers.get('Accept')).toBe('text/event-stream');
  });

  it('marks the connection stale and reconnects after the stale timeout', async () => {
    vi.useFakeTimers();
    try {
      const encoder = new globalThis.TextEncoder();
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          url: 'https://x.test/api/stream',
          // A body that opens (handleOpen -> resetStaleTimer) then never closes.
          body: new globalThis.ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode('event: connected\ndata: {}\n\n'));
              // intentionally do not close so the reader awaits forever
            },
          }),
        })
        .mockImplementationOnce(() => new Promise(() => {}));

      const { result } = renderHook(() =>
        useSSE('/api/stream', { transport: 'fetch', fetchImpl })
      );

      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      // Stale timer (30s) fires -> sets stale error and schedules a reconnect (4s)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30000);
      });
      expect(result.current.error?.message).toContain('stale');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops reconnecting on a 403 non-retryable status', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      body: { cancel: vi.fn().mockResolvedValue(undefined) },
    });
    const { result } = renderHook(() =>
      useSSE('/api/stream', { transport: 'fetch', fetchImpl })
    );
    await waitFor(() => {
      expect(result.current.error?.status).toBe(403);
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe('useSSE - EventSource transport', () => {
  class FakeEventSource {
    constructor(url, opts) {
      this.url = url;
      this.opts = opts;
      this.listeners = {};
      this.onerror = null;
      FakeEventSource.instances.push(this);
    }
    addEventListener(type, fn) {
      this.listeners[type] = this.listeners[type] || [];
      this.listeners[type].push(fn);
    }
    removeEventListener(type, fn) {
      this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn);
    }
    emit(type, event) {
      (this.listeners[type] || []).forEach((fn) => fn(event));
    }
    close() {
      this.closed = true;
    }
  }
  FakeEventSource.instances = [];

  afterEach(() => {
    FakeEventSource.instances = [];
    delete window.EventSource;
  });

  it('opens an EventSource, handles open + message + error events', async () => {
    window.EventSource = FakeEventSource;

    const { result } = renderHook(() =>
      useSSE('/api/v1/stream', { transport: 'eventsource' })
    );

    await waitFor(() => expect(FakeEventSource.instances.length).toBeGreaterThan(0));
    const es = FakeEventSource.instances[0];

    act(() => {
      es.emit('open', {});
    });
    expect(result.current.isConnected).toBe(true);

    act(() => {
      es.emit('notification', {
        type: 'notification',
        data: '{"id":2}',
        lastEventId: 'es-1',
        origin: 'https://x.test',
      });
    });
    expect(result.current.data?.data).toBe('{"id":2}');

    // a retryable error (no status) triggers reconnect path without fatal error
    act(() => {
      es.onerror?.({});
    });
  });

  it('reports an error when EventSource is unavailable', async () => {
    delete window.EventSource;
    const { result } = renderHook(() =>
      useSSE('/api/v1/stream', { transport: 'eventsource' })
    );
    await waitFor(() => {
      expect(result.current.error?.message).toContain('not supported');
    });
  });

  it('stops reconnect when getToken resolves empty (401)', async () => {
    window.EventSource = FakeEventSource;
    const getToken = vi.fn().mockResolvedValue(null);
    const { result } = renderHook(() =>
      useSSE('/api/v1/stream', { transport: 'eventsource', getToken })
    );
    await waitFor(() => {
      expect(result.current.error?.status).toBe(401);
    });
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('opens EventSource when getToken resolves a token', async () => {
    window.EventSource = FakeEventSource;
    const getToken = vi.fn().mockResolvedValue('tok-123');
    renderHook(() => useSSE('/api/v1/stream', { transport: 'eventsource', getToken }));
    await waitFor(() => expect(FakeEventSource.instances.length).toBeGreaterThan(0));
    expect(getToken).toHaveBeenCalled();
  });

  it('reconnects on window "online" and document visibility -> visible', async () => {
    window.EventSource = FakeEventSource;
    renderHook(() => useSSE('/api/v1/stream', { transport: 'eventsource' }));
    await waitFor(() => expect(FakeEventSource.instances.length).toBeGreaterThan(0));
    const before = FakeEventSource.instances.length;

    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(FakeEventSource.instances.length).toBeGreaterThan(before));

    const afterOnline = FakeEventSource.instances.length;
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(FakeEventSource.instances.length).toBeGreaterThan(afterOnline));
  });

  it('does not reconnect on visibility change while hidden', async () => {
    window.EventSource = FakeEventSource;
    renderHook(() => useSSE('/api/v1/stream', { transport: 'eventsource' }));
    await waitFor(() => expect(FakeEventSource.instances.length).toBeGreaterThan(0));
    const before = FakeEventSource.instances.length;

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(FakeEventSource.instances.length).toBe(before);
  });
});

describe('useSSE - url change tears down the active connection', () => {
  it('closes the source when url becomes falsy', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => new Promise(() => {}));
    const { rerender, result } = renderHook(
      ({ url }) => useSSE(url, { transport: 'fetch', fetchImpl }),
      { initialProps: { url: '/api/stream' } }
    );
    await waitFor(() => expect(fetchImpl).toHaveBeenCalled());
    rerender({ url: '' });
    expect(result.current.isConnected).toBe(false);
  });
});
