import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { parseSseResponseBuffer, useSSE } from '@/hooks/useSSE';

// ---------------------------------------------------------------------------
// A minimal, controllable EventSource mock. Must be a real class (constructable).
// ---------------------------------------------------------------------------
class MockEventSource {
  constructor(url, init) {
    this.url = url;
    this.init = init;
    this.withCredentials = init?.withCredentials ?? false;
    this.listeners = {};
    this.onerror = null;
    this.closed = false;
    MockEventSource.instances.push(this);
  }

  addEventListener(type, handler) {
    (this.listeners[type] ||= []).push(handler);
  }

  removeEventListener(type, handler) {
    if (!this.listeners[type]) return;
    this.listeners[type] = this.listeners[type].filter((h) => h !== handler);
  }

  close() {
    this.closed = true;
  }

  // Test helpers ------------------------------------------------------------
  emitOpen() {
    (this.listeners.open || []).forEach((h) => h({ type: 'open' }));
  }

  emitMessage(type, event) {
    (this.listeners[type] || []).forEach((h) => h(event));
  }

  emitError(event) {
    if (typeof this.onerror === 'function') {
      this.onerror(event);
    }
  }
}
MockEventSource.instances = [];

const lastInstance = () => MockEventSource.instances[MockEventSource.instances.length - 1];

describe('useSSE additional coverage', () => {
  let originalEventSource;

  beforeEach(() => {
    MockEventSource.instances = [];
    originalEventSource = window.EventSource;
    window.EventSource = MockEventSource;
  });

  afterEach(() => {
    window.EventSource = originalEventSource;
    vi.useRealTimers();
  });

  // -------------------------------------------------------------------------
  // Pure helper: parseSseResponseBuffer comment-only / no-field blocks
  // -------------------------------------------------------------------------
  it('parseSseResponseBuffer ignores comment-only blocks but keeps fielded ones', () => {
    const result = parseSseResponseBuffer(': just a comment\n\ndata: hello\n\n', 'https://x.test');
    expect(result.events).toEqual([
      { type: 'message', data: 'hello', lastEventId: '', origin: 'https://x.test' },
    ]);
    expect(result.remainder).toBe('');
  });

  it('parseSseResponseBuffer handles a field line with no colon separator', () => {
    // A bare line "data" (no colon) -> field "data", empty value
    const result = parseSseResponseBuffer('data\n\n');
    expect(result.events).toEqual([
      { type: 'message', data: '', lastEventId: '', origin: '' },
    ]);
  });

  // -------------------------------------------------------------------------
  // EventSource transport: open -> message -> isConnected, data, lastEventId
  // -------------------------------------------------------------------------
  it('connects via EventSource and processes open + message events', async () => {
    const { result } = renderHook(() => useSSE('/api/v1/stream'));

    await waitFor(() => expect(lastInstance()).toBeTruthy());
    const es = lastInstance();

    act(() => {
      es.emitOpen();
    });
    await waitFor(() => expect(result.current.isConnected).toBe(true));
    expect(result.current.error).toBeNull();

    act(() => {
      es.emitMessage('notification', {
        type: 'notification',
        data: '{"id":1}',
        lastEventId: 'evt-1',
        origin: 'https://api.test',
      });
    });

    await waitFor(() =>
      expect(result.current.data).toEqual({
        type: 'notification',
        data: '{"id":1}',
        lastEventId: 'evt-1',
        origin: 'https://api.test',
      })
    );
  });

  // -------------------------------------------------------------------------
  // EventSource message before open -> sets isConnected true via handleMessage
  // and stores lastEventId so reconnect appends it to the URL.
  // -------------------------------------------------------------------------
  it('marks connected on a message even without an open event and uses lastEventId on reconnect', async () => {
    const { result } = renderHook(() => useSSE('/api/v1/stream'));

    await waitFor(() => expect(lastInstance()).toBeTruthy());
    const es = lastInstance();

    act(() => {
      es.emitMessage('message', {
        type: 'message',
        data: 'hi',
        lastEventId: 'last-99',
        origin: '',
      });
    });

    await waitFor(() => expect(result.current.isConnected).toBe(true));
    expect(result.current.data.data).toBe('hi');

    // Manual reconnect should create a fresh EventSource whose URL carries the
    // lastEventId captured above.
    act(() => {
      result.current.reconnect();
    });

    await waitFor(() => expect(MockEventSource.instances.length).toBe(2));
    const newEs = lastInstance();
    expect(newEs.url).toContain('lastEventId=last-99');
  });

  // -------------------------------------------------------------------------
  // EventSource onerror with a retryable status -> sets error, schedules retry.
  // -------------------------------------------------------------------------
  it('schedules a reconnect on a retryable EventSource error', async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useSSE('/api/v1/stream'));

      await vi.waitFor(() => expect(lastInstance()).toBeTruthy());
      const es = lastInstance();

      act(() => {
        es.emitError({ status: 500 });
      });

      expect(result.current.error).toBeInstanceOf(Error);
      expect(es.closed).toBe(true);

      // Advance past the initial reconnect delay -> a new EventSource appears.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });

      expect(MockEventSource.instances.length).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  // -------------------------------------------------------------------------
  // EventSource onerror with a non-retryable status (403) -> fatal, no retry.
  // -------------------------------------------------------------------------
  it('stops reconnecting on a non-retryable EventSource error (403)', async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useSSE('/api/v1/stream'));

      await vi.waitFor(() => expect(lastInstance()).toBeTruthy());
      const es = lastInstance();

      act(() => {
        es.emitError({ target: { status: 403 } });
      });

      expect(result.current.error?.status).toBe(403);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(40000);
      });

      // No new connection created -> reconnect halted.
      expect(MockEventSource.instances.length).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  // -------------------------------------------------------------------------
  // getToken success path -> EventSource opened with resolved URL.
  // -------------------------------------------------------------------------
  it('uses getToken before opening an EventSource connection', async () => {
    const getToken = vi.fn().mockResolvedValue('tok-abc');
    renderHook(() =>
      useSSE('https://api.example.test/stream', {
        getToken,
        withCredentials: true,
      })
    );

    await waitFor(() => expect(getToken).toHaveBeenCalled());
    await waitFor(() => expect(lastInstance()).toBeTruthy());
    expect(lastInstance().withCredentials).toBe(true);
  });

  // -------------------------------------------------------------------------
  // getToken returning empty -> token-resolution failure -> fatal 401.
  // -------------------------------------------------------------------------
  it('treats a missing token as a fatal 401 and does not open a connection', async () => {
    const getToken = vi.fn().mockResolvedValue('');
    const { result } = renderHook(() =>
      useSSE('https://api.example.test/stream', { getToken })
    );

    await waitFor(() => expect(result.current.error?.status).toBe(401));
    expect(MockEventSource.instances.length).toBe(0);
  });

  // -------------------------------------------------------------------------
  // EventSource unsupported -> sets descriptive error.
  // -------------------------------------------------------------------------
  it('reports an error when EventSource is unavailable', async () => {
    window.EventSource = undefined;
    const { result } = renderHook(() => useSSE('/api/v1/stream'));

    await waitFor(() =>
      expect(result.current.error?.message).toBe(
        'EventSource is not supported in this environment'
      )
    );
  });

  // -------------------------------------------------------------------------
  // fetch transport with no fetchImpl -> "not supported" error.
  // -------------------------------------------------------------------------
  it('reports an error when fetch transport has no fetch implementation', async () => {
    const { result } = renderHook(() =>
      useSSE('/api/v1/stream', { transport: 'fetch', fetchImpl: null })
    );

    await waitFor(() =>
      expect(result.current.error?.message).toBe(
        'Fetch SSE transport is not supported in this environment'
      )
    );
  });

  // -------------------------------------------------------------------------
  // fetch transport: response.ok but no body -> throws -> retryable error.
  // -------------------------------------------------------------------------
  it('handles a fetch response with no readable body as a retryable error', async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce({ ok: true, body: null, url: 'https://api.test/stream' })
        .mockImplementationOnce(() => new Promise(() => {}));

      const { result } = renderHook(() =>
        useSSE('https://api.test/stream', { transport: 'fetch', fetchImpl })
      );

      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      await vi.waitFor(() =>
        expect(result.current.error?.message).toContain('not readable')
      );
    } finally {
      vi.useRealTimers();
    }
  });

  // -------------------------------------------------------------------------
  // fetch transport: stream ends cleanly (EOF) -> schedules reconnect.
  // -------------------------------------------------------------------------
  it('reconnects after a fetch stream reaches EOF', async () => {
    vi.useFakeTimers();
    try {
      const encoder = new globalThis.TextEncoder();
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          url: 'https://api.test/stream',
          body: new globalThis.ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode('event: ping\ndata: 1\n\n'));
              controller.close();
            },
          }),
        })
        .mockImplementationOnce(() => new Promise(() => {}));

      const { result } = renderHook(() =>
        useSSE('https://api.test/stream', { transport: 'fetch', fetchImpl })
      );

      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      await vi.waitFor(() => expect(result.current.data?.type).toBe('ping'));

      // EOF schedules a reconnect; advance to trigger the second fetch.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });

      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  // -------------------------------------------------------------------------
  // fetch transport: network throw (non-abort) -> retryable error set.
  // -------------------------------------------------------------------------
  it('sets a retryable error when fetch rejects with a network error', async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = vi
        .fn()
        .mockRejectedValueOnce(new Error('network down'))
        .mockImplementationOnce(() => new Promise(() => {}));

      const { result } = renderHook(() =>
        useSSE('https://api.test/stream', { transport: 'fetch', fetchImpl })
      );

      await vi.waitFor(() => expect(result.current.error?.message).toBe('network down'));
    } finally {
      vi.useRealTimers();
    }
  });

  // -------------------------------------------------------------------------
  // close() tears down the active connection and clears the error.
  // -------------------------------------------------------------------------
  it('close() shuts down the connection and clears the error', async () => {
    const { result } = renderHook(() => useSSE('/api/v1/stream'));

    await waitFor(() => expect(lastInstance()).toBeTruthy());
    const es = lastInstance();

    act(() => {
      es.emitOpen();
    });
    await waitFor(() => expect(result.current.isConnected).toBe(true));

    act(() => {
      result.current.close();
    });

    expect(es.closed).toBe(true);
    expect(result.current.isConnected).toBe(false);
    expect(result.current.error).toBeNull();
  });

  // -------------------------------------------------------------------------
  // reconnect() is a no-op when there is no URL.
  // -------------------------------------------------------------------------
  it('reconnect() does nothing when url is empty', async () => {
    const { result } = renderHook(() => useSSE(''));

    // No connection should be attempted for an empty url.
    expect(MockEventSource.instances.length).toBe(0);

    act(() => {
      result.current.reconnect();
    });

    expect(MockEventSource.instances.length).toBe(0);
  });

  // -------------------------------------------------------------------------
  // Going from a url to empty url tears down the active source.
  // -------------------------------------------------------------------------
  it('tears down the connection when the url becomes empty', async () => {
    const { result, rerender } = renderHook(({ u }) => useSSE(u), {
      initialProps: { u: '/api/v1/stream' },
    });

    await waitFor(() => expect(lastInstance()).toBeTruthy());
    const es = lastInstance();
    act(() => es.emitOpen());
    await waitFor(() => expect(result.current.isConnected).toBe(true));

    rerender({ u: '' });

    expect(es.closed).toBe(true);
  });

  // -------------------------------------------------------------------------
  // visibilitychange + online events trigger a reconnect when not closed.
  // -------------------------------------------------------------------------
  it('reconnects on visibilitychange to visible and on online events', async () => {
    renderHook(() => useSSE('/api/v1/stream'));

    await waitFor(() => expect(MockEventSource.instances.length).toBe(1));

    // visibilitychange -> visible
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(MockEventSource.instances.length).toBe(2));

    // online
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(MockEventSource.instances.length).toBe(3));
  });

  // -------------------------------------------------------------------------
  // Unmount cleanup closes the active connection.
  // -------------------------------------------------------------------------
  it('closes the connection on unmount', async () => {
    const { unmount } = renderHook(() => useSSE('/api/v1/stream'));

    await waitFor(() => expect(lastInstance()).toBeTruthy());
    const es = lastInstance();

    unmount();
    expect(es.closed).toBe(true);
  });
});
