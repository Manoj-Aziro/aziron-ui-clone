import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  events: vi.fn(),
  streamEvents: vi.fn(),
  streamHandlers: null,
  resolveStream: null,
  toastError: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    events: (...a) => mocks.events(...a),
    streamEvents: (...a) => mocks.streamEvents(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a) },
}));

import { useSignalEvents } from '../useSignalEvents';

const EVT = (id) => ({ id, type: 'alert', message: id });

describe('useSignalEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.events.mockResolvedValue([EVT('EVT-1'), EVT('EVT-2')]);
    mocks.streamHandlers = null;
    mocks.resolveStream = null;
    mocks.streamEvents.mockImplementation((_params, handlers) => {
      mocks.streamHandlers = handlers;
      return new Promise((resolve) => {
        mocks.resolveStream = resolve;
        handlers.signal.addEventListener('abort', resolve, { once: true });
      });
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready(params) {
    const view = renderHook(() => useSignalEvents(params));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('starts in a loading state and loads events with the default limit', async () => {
    const { result } = renderHook(() => useSignalEvents());
    expect(result.current.loading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.loading).toBe(false);
    expect(mocks.events).toHaveBeenCalledWith({ limit: 200 });
    expect(result.current.events).toEqual([EVT('EVT-1'), EVT('EVT-2')]);
    expect(result.current.lastUpdated).toBeInstanceOf(Date);
  });

  it('passes a custom limit through to signalApi.events', async () => {
    await ready({ limit: 50 });
    expect(mocks.events).toHaveBeenCalledWith({ limit: 50 });
  });

  it('forwards server-side operational filters', async () => {
    await ready({
      limit: 50,
      q: 'timeout',
      service: 'checkout',
      source: 'prometheus',
      environment: 'stg01',
      severity: 'P1',
      from: '6h',
      origin: 'live',
    });
    expect(mocks.events).toHaveBeenCalledWith({
      limit: 50,
      q: 'timeout',
      service: 'checkout',
      source: 'prometheus',
      environment: 'stg01',
      severity: 'P1',
      from: '6h',
      origin: 'live',
    });
  });

  it('unwraps a {events: [...]} envelope as well as a bare array', async () => {
    mocks.events.mockResolvedValue({ events: [EVT('EVT-9')] });
    const { result } = await ready();
    expect(result.current.events).toEqual([EVT('EVT-9')]);
  });

  it('exposes the cursor and appends a de-duplicated next page', async () => {
    mocks.events.mockResolvedValueOnce({
      events: [EVT('EVT-1'), EVT('EVT-2')],
      next_cursor: 'cursor-2',
    });
    const { result } = await ready();
    expect(result.current.hasMore).toBe(true);

    mocks.events.mockResolvedValueOnce({
      events: [EVT('EVT-2'), EVT('EVT-3')],
      next_cursor: '',
    });
    await act(async () => {
      await result.current.loadMore();
    });

    expect(mocks.events).toHaveBeenLastCalledWith({ limit: 200, cursor: 'cursor-2' });
    expect(result.current.events.map((event) => event.id)).toEqual(['EVT-1', 'EVT-2', 'EVT-3']);
    expect(result.current.hasMore).toBe(false);
  });

  it('sets error and toasts on a failed load, leaving events empty', async () => {
    mocks.events.mockRejectedValue(new Error('stream unavailable'));
    const { result } = await ready();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.events).toEqual([]);
    expect(mocks.toastError).toHaveBeenCalledWith('stream unavailable');
  });

  it('falls back to a default toast message when the error has none', async () => {
    mocks.events.mockRejectedValue(new Error());
    await ready();
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load Signal events');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = await ready();
    mocks.events.mockResolvedValue([EVT('EVT-9')]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.events).toHaveBeenCalledTimes(2);
    expect(result.current.events.map((event) => event.id)).toEqual(['EVT-9', 'EVT-1', 'EVT-2']);
  });

  it('merges SSE events and reconnects from the last opaque stream cursor', async () => {
    const { result } = await ready();
    expect(mocks.streamEvents).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ signal: expect.anything() })
    );

    act(() => {
      mocks.streamHandlers.onOpen();
      mocks.streamHandlers.onCursor('cursor-2');
      mocks.streamHandlers.onEvent({ event_id: 'EVT-LIVE', source: 'prometheus' }, 'cursor-2');
    });
    expect(result.current.streamStatus).toBe('live');
    expect(result.current.events[0].event_id).toBe('EVT-LIVE');

    await act(async () => {
      mocks.resolveStream();
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(mocks.streamEvents).toHaveBeenLastCalledWith(
      { cursor: 'cursor-2' },
      expect.objectContaining({ signal: expect.anything() })
    );
  });

  it('keeps polling as a fallback when the SSE stream is not connected', async () => {
    mocks.streamEvents.mockRejectedValue(new Error('stream down'));
    const { result } = await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(result.current.streamStatus).toBe('polling');
    expect(result.current.streamError.message).toBe('stream down');
    expect(mocks.events).toHaveBeenCalledTimes(2);
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    const { result } = await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.events).toHaveBeenCalledTimes(1);
    expect(result.current.events).toHaveLength(2);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('stops polling after unmount', async () => {
    const { unmount } = await ready();
    unmount();
    mocks.events.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mocks.events).not.toHaveBeenCalled();
  });

  it('reload() re-fetches without flipping loading back to true', async () => {
    const { result } = await ready();
    mocks.events.mockClear();
    let p;
    act(() => {
      p = result.current.reload();
    });
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await p;
    });
    expect(mocks.events).toHaveBeenCalledTimes(1);
  });

  it('discards a stale in-flight response when a newer load resolves first', async () => {
    const { result } = await ready();

    let resolveStale;
    mocks.events.mockReturnValueOnce(
      new Promise((res) => {
        resolveStale = res;
      })
    );
    let stalePromise;
    act(() => {
      stalePromise = result.current.reload();
    });

    mocks.events.mockResolvedValueOnce([EVT('EVT-CURRENT')]);
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.events[0]).toEqual(EVT('EVT-CURRENT'));

    await act(async () => {
      resolveStale([EVT('EVT-STALE')]);
      await stalePromise;
    });
    expect(result.current.events.some((event) => event.id === 'EVT-STALE')).toBe(false);
  });
});
