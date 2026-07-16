import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  integrations: vi.fn(),
  delivery: vi.fn(),
  awsStack: vi.fn(),
  overview: vi.fn(),
  sourceHealth: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    integrations: (...a) => mocks.integrations(...a),
    delivery: (...a) => mocks.delivery(...a),
    awsStack: (...a) => mocks.awsStack(...a),
    overview: (...a) => mocks.overview(...a),
    sourceHealth: (...a) => mocks.sourceHealth(...a),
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
    mocks.sourceHealth.mockResolvedValue({
      generated_at: '2026-07-15T10:00:00Z',
      sources: [
        {
          key: 'datadog',
          name: 'Datadog',
          enabled: true,
          configured: true,
          state: 'receiving',
          accepted: 42,
        },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready(options = { admin: true }) {
    const view = renderHook(() => useSignalIntegrations(options));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('starts in a loading state and loads sources + delivery + aws + overview together', async () => {
    const { result } = renderHook(() => useSignalIntegrations({ admin: true }));
    expect(result.current.loading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.sources).toEqual([
      {
        key: 'datadog',
        enabled: true,
        health: expect.objectContaining({ key: 'datadog', state: 'receiving' }),
      },
    ]);
    expect(result.current.delivery).toEqual({ slack: { enabled: true } });
    expect(result.current.awsStack).toEqual({ stackName: 'aziro-signal' });
    expect(result.current.overview).toEqual({
      incidents: 1,
      sources: { datadog: { ingested: 42 } },
    });
    expect(result.current.lastUpdated).toBeInstanceOf(Date);
    expect(mocks.sourceHealth).toHaveBeenCalledTimes(1);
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
    mocks.sourceHealth.mockResolvedValue({ sources: [] });
    const { result } = await ready();
    expect(result.current.sources).toEqual([{ key: 'pagerduty', health: null }]);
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

  it('loads a viewer read surface without requesting admin-only AWS onboarding', async () => {
    const { result } = await ready({ admin: false });
    expect(mocks.awsStack).not.toHaveBeenCalled();
    expect(result.current.sources).toHaveLength(1);
    expect(result.current.delivery).toEqual({ slack: { enabled: true } });
  });

  it('retains sources when optional integration data fails', async () => {
    mocks.delivery.mockRejectedValue(new Error('delivery unavailable'));
    const { result } = await ready();
    expect(result.current.sources[0]).toMatchObject({
      key: 'datadog',
      health: { state: 'receiving' },
    });
    expect(result.current.error).toBeNull();
    expect(result.current.optionalErrors).toContain('delivery');
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('falls back to a default toast message when the error has none', async () => {
    mocks.integrations.mockRejectedValue(new Error());
    await ready();
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load integrations');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = await ready();
    mocks.integrations.mockResolvedValue([{ key: 'new-relic', enabled: false }]);
    mocks.sourceHealth.mockResolvedValue({
      sources: [{ key: 'new-relic', enabled: false, configured: true, state: 'disabled' }],
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.integrations).toHaveBeenCalledTimes(2);
    expect(result.current.sources).toEqual([
      {
        key: 'new-relic',
        enabled: false,
        health: expect.objectContaining({ state: 'disabled' }),
      },
    ]);
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    const { result } = await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.integrations).toHaveBeenCalledTimes(1);
    expect(result.current.sources[0]).toMatchObject({ key: 'datadog', enabled: true });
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
    expect(result.current.sources[0]).toMatchObject({ key: 'current' });

    await act(async () => {
      resolveStale([{ key: 'stale' }]);
      await stalePromise;
    });
    expect(result.current.sources[0]).toMatchObject({ key: 'current' });
  });

  it('keeps canonical stale health when historical overview counts exist', async () => {
    mocks.sourceHealth.mockResolvedValue({
      sources: [
        {
          key: 'datadog',
          enabled: true,
          configured: true,
          state: 'stale',
          accepted: 120,
          last_accepted: '2026-07-14T10:00:00Z',
        },
      ],
    });
    mocks.overview.mockResolvedValue({ sources: { datadog: { count: 99 } } });

    const { result } = await ready();

    expect(result.current.sources[0].health.state).toBe('stale');
    expect(result.current.sourceStats.datadog.count).toBe(99);
  });

  it('retains last-known-good health when its refresh fails and updates overview independently', async () => {
    mocks.sourceHealth.mockResolvedValueOnce({
      sources: [{ key: 'datadog', enabled: true, configured: true, state: 'idle' }],
    });
    const { result } = await ready();

    mocks.sourceHealth.mockRejectedValueOnce(new Error('health unavailable'));
    mocks.overview.mockResolvedValueOnce({ sources: { datadog: { count: 1000 } } });
    await act(async () => {
      await result.current.reload();
    });

    expect(result.current.sources[0].health.state).toBe('idle');
    expect(result.current.sourceStats.datadog.count).toBe(1000);
    expect(result.current.optionalErrors).toContain('source health');
  });

  it('keeps configuration rows and reports degraded health when no health snapshot has succeeded', async () => {
    mocks.sourceHealth.mockRejectedValue(new Error('health unavailable'));
    mocks.overview.mockResolvedValue({ sources: { datadog: { count: 88 } } });

    const { result } = await ready();

    expect(result.current.sources).toEqual([{ key: 'datadog', enabled: true, health: null }]);
    expect(result.current.sourceStats.datadog.count).toBe(88);
    expect(result.current.optionalErrors).toContain('source health');
    expect(result.current.error).toBeNull();
  });

  it('renders health-only rows when configuration fails before its first snapshot', async () => {
    mocks.integrations.mockRejectedValue(new Error('registry unavailable'));
    mocks.sourceHealth.mockResolvedValue({
      sources: [{ key: 'datadog', name: 'Datadog', kind: 'alerts', enabled: true, state: 'idle' }],
    });

    const { result } = await ready();

    expect(result.current.error.message).toBe('registry unavailable');
    expect(result.current.sources).toEqual([
      expect.objectContaining({
        key: 'datadog',
        name: 'Datadog',
        health: expect.objectContaining({ state: 'idle' }),
      }),
    ]);
  });
});
