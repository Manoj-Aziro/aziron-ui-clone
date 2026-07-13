import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  integrations: vi.fn(),
  delivery: vi.fn(),
  awsStack: vi.fn(),
  overview: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    integrations: (...a) => mocks.integrations(...a),
    delivery: (...a) => mocks.delivery(...a),
    awsStack: (...a) => mocks.awsStack(...a),
    overview: (...a) => mocks.overview(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a) },
}));

import { useSignalIntegrations } from '../useSignalIntegrations';

describe('useSignalIntegrations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.integrations.mockResolvedValue([{ key: 'datadog', enabled: true }]);
    mocks.delivery.mockResolvedValue({ slack: { enabled: true } });
    mocks.awsStack.mockResolvedValue({ stackName: 'aziro-signal' });
    mocks.overview.mockResolvedValue({ incidents: 1, sources: { datadog: { ingested: 42 } } });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready() {
    const view = renderHook(() => useSignalIntegrations());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('starts in a loading state and loads sources + delivery + aws + overview together', async () => {
    const { result } = renderHook(() => useSignalIntegrations());
    expect(result.current.loading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.sources).toEqual([{ key: 'datadog', enabled: true }]);
    expect(result.current.delivery).toEqual({ slack: { enabled: true } });
    expect(result.current.awsStack).toEqual({ stackName: 'aziro-signal' });
    expect(result.current.overview).toEqual({
      incidents: 1,
      sources: { datadog: { ingested: 42 } },
    });
    expect(result.current.lastUpdated).toBeInstanceOf(Date);
  });

  it('derives sourceStats from overview.sources', async () => {
    const { result } = await ready();
    expect(result.current.sourceStats).toEqual({ datadog: { ingested: 42 } });
  });

  it('defaults sourceStats to an empty object when overview has no sources', async () => {
    mocks.overview.mockResolvedValue({ incidents: 1 });
    const { result } = await ready();
    expect(result.current.sourceStats).toEqual({});
  });

  it('unwraps a {sources: [...]} envelope as well as a bare array', async () => {
    mocks.integrations.mockResolvedValue({ sources: [{ key: 'pagerduty' }] });
    const { result } = await ready();
    expect(result.current.sources).toEqual([{ key: 'pagerduty' }]);
  });

  it('defaults delivery and overview to an empty object, and awsStack to null, when empty', async () => {
    mocks.delivery.mockResolvedValue(null);
    mocks.awsStack.mockResolvedValue(null);
    mocks.overview.mockResolvedValue(null);
    const { result } = await ready();
    expect(result.current.delivery).toEqual({});
    expect(result.current.awsStack).toBeNull();
    expect(result.current.overview).toEqual({});
    expect(result.current.sourceStats).toEqual({});
  });

  it('sets error and toasts on a failed load', async () => {
    mocks.integrations.mockRejectedValue(new Error('registry unavailable'));
    const { result } = await ready();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(mocks.toastError).toHaveBeenCalledWith('registry unavailable');
  });

  it('falls back to a default toast message when the error has none', async () => {
    mocks.integrations.mockRejectedValue(new Error());
    await ready();
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load integrations');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = await ready();
    mocks.integrations.mockResolvedValue([{ key: 'new-relic', enabled: false }]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.integrations).toHaveBeenCalledTimes(2);
    expect(result.current.sources).toEqual([{ key: 'new-relic', enabled: false }]);
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    const { result } = await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.integrations).toHaveBeenCalledTimes(1);
    expect(result.current.sources).toEqual([{ key: 'datadog', enabled: true }]);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('stops polling after unmount', async () => {
    const { unmount } = await ready();
    unmount();
    mocks.integrations.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mocks.integrations).not.toHaveBeenCalled();
  });

  it('reload() re-fetches without flipping loading back to true', async () => {
    const { result } = await ready();
    mocks.integrations.mockClear();
    let p;
    act(() => {
      p = result.current.reload();
    });
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await p;
    });
    expect(mocks.integrations).toHaveBeenCalledTimes(1);
  });

  it('discards a stale in-flight response when a newer load resolves first', async () => {
    const { result } = await ready();

    let resolveStale;
    mocks.integrations.mockReturnValueOnce(
      new Promise((res) => {
        resolveStale = res;
      })
    );
    let stalePromise;
    act(() => {
      stalePromise = result.current.reload();
    });

    mocks.integrations.mockResolvedValueOnce([{ key: 'current' }]);
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.sources).toEqual([{ key: 'current' }]);

    await act(async () => {
      resolveStale([{ key: 'stale' }]);
      await stalePromise;
    });
    expect(result.current.sources).toEqual([{ key: 'current' }]);
  });
});
