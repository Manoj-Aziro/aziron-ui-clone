import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { parseSseResponseBuffer, useSSE } from '@/hooks/useSSE';

describe('useSSE', () => {
  it('parses buffered SSE events across chunk boundaries', () => {
    const initial = parseSseResponseBuffer('event: notification\ndata: {"id":"n1"}');

    expect(initial.events).toEqual([]);
    expect(initial.remainder).toBe('event: notification\ndata: {"id":"n1"}');

    const completed = parseSseResponseBuffer(
      `${initial.remainder}\ndata: {"status":"ok"}\nid: evt-1\n\n`,
      'https://api.example.test'
    );

    expect(completed.events).toEqual([
      {
        type: 'notification',
        data: '{"id":"n1"}\n{"status":"ok"}',
        lastEventId: 'evt-1',
        origin: 'https://api.example.test',
      },
    ]);
    expect(completed.remainder).toBe('');
  });

  it('stops reconnecting after a 401 fetch transport response', async () => {
    const bodyCancel = vi.fn().mockResolvedValue(undefined);
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      body: { cancel: bodyCancel },
    });

    const { result } = renderHook(() =>
      useSSE('/api/v1/notifications/stream', {
        transport: 'fetch',
        fetchImpl,
      })
    );

    await waitFor(() => {
      expect(result.current.error?.status).toBe(401);
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(bodyCancel).toHaveBeenCalledTimes(1);
    expect(result.current.isConnected).toBe(false);
  });

  it('keeps reconnecting on retryable fetch transport failures', async () => {
    vi.useFakeTimers();

    try {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          body: { cancel: vi.fn().mockResolvedValue(undefined) },
        })
        .mockImplementationOnce(() => new Promise(() => {}));

      const { result } = renderHook(() =>
        useSSE('/api/v1/notifications/stream', {
          transport: 'fetch',
          fetchImpl,
        })
      );

      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.error?.message).toContain('status 500');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });

      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('supports authenticated fetch-based SSE transport', async () => {
    const encoder = new globalThis.TextEncoder();
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      url: 'https://api.example.test/api/v1/notifications/stream',
      body: new globalThis.ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode('event: notification\ndata: {"id":"notif-1"}\nid: evt-42\n\n')
          );
          controller.close();
        },
      }),
    });

    const { result, unmount } = renderHook(() =>
      useSSE('https://api.example.test/api/v1/notifications/stream', {
        transport: 'fetch',
        fetchImpl,
      })
    );

    await waitFor(() => {
      expect(result.current.data).toEqual({
        type: 'notification',
        data: '{"id":"notif-1"}',
        lastEventId: 'evt-42',
        origin: 'https://api.example.test',
      });
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      'https://api.example.test/api/v1/notifications/stream',
      expect.objectContaining({
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        signal: expect.any(globalThis.AbortSignal),
      })
    );

    const requestOptions = fetchImpl.mock.calls[0][1];
    expect(requestOptions.headers.get('Accept')).toBe('text/event-stream');
    expect(requestOptions.headers.get('Cache-Control')).toBe('no-cache');

    unmount();
  });
});
