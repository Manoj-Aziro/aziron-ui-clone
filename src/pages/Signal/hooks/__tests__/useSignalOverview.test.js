import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  overview: vi.fn(),
  sourceHealth: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    overview: (...args) => mocks.overview(...args),
    sourceHealth: (...args) => mocks.sourceHealth(...args),
  },
}));

vi.mock('sonner', () => ({ toast: { error: (...args) => mocks.toastError(...args) } }));

import { useSignalOverview } from '../useSignalOverview';

describe('useSignalOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-14T12:00:00Z'));
    mocks.overview.mockResolvedValue({ incidents: 1, ingested: 10 });
    mocks.sourceHealth.mockResolvedValue({
      sources: [{ key: 'prometheus', status: 'receiving' }],
      service_coverage: [
        { service: 'canvas', owner: 'platform', state: 'idle', last_event_at: null },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  async function ready(filters) {
    const view = renderHook(() => useSignalOverview(filters));
    await act(async () => vi.advanceTimersByTimeAsync(0));
    return view;
  }

  it('loads operational overview and source health independently with a 24h live default', async () => {
    const { result } = await ready();
    expect(result.current.overview).toEqual({ incidents: 1, ingested: 10 });
    expect(result.current.sourceHealth).toEqual([{ key: 'prometheus', status: 'receiving' }]);
    expect(result.current.serviceCoverage).toEqual([
      { service: 'canvas', owner: 'platform', state: 'idle', last_event_at: null },
    ]);
    expect(mocks.overview).toHaveBeenCalledWith({
      from: '2026-07-13T12:00:00.000Z',
      to: '2026-07-14T12:00:00.000Z',
      origin: 'live',
    });
  });

  it('forwards supported URL filters and range as API query parameters', async () => {
    await ready({ range: '6h', environment: 'stg01', service: 'pulse', severity: 'P1' });
    expect(mocks.overview).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '2026-07-14T06:00:00.000Z',
        environment: 'stg01',
        service: 'pulse',
        severity: 'P1',
        origin: 'live',
      })
    );
  });

  it('keeps overview usable when optional source health fails', async () => {
    mocks.sourceHealth.mockRejectedValue(new Error('source health unavailable'));
    const { result } = await ready();
    expect(result.current.overview).toEqual({ incidents: 1, ingested: 10 });
    expect(result.current.sourceHealthError.message).toBe('source health unavailable');
    expect(result.current.error).toBeNull();
  });

  it('retains the last-known-good overview after a quiet poll failure without toast spam', async () => {
    const { result } = await ready();
    mocks.overview.mockRejectedValue(new Error('temporary outage'));
    await act(async () => vi.advanceTimersByTimeAsync(10_000));
    expect(result.current.overview).toEqual({ incidents: 1, ingested: 10 });
    expect(result.current.error.message).toBe('temporary outage');
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('shows and toasts the initial overview failure even if source health succeeds', async () => {
    mocks.overview.mockRejectedValue(new Error('unreachable'));
    const { result } = await ready();
    expect(result.current.overview).toBeNull();
    expect(result.current.error.message).toBe('unreachable');
    expect(mocks.toastError).toHaveBeenCalledWith('unreachable');
  });

  it('does not poll while the document is hidden and stops after unmount', async () => {
    const { unmount } = await ready();
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    await act(async () => vi.advanceTimersByTimeAsync(10_000));
    expect(mocks.overview).toHaveBeenCalledTimes(1);
    unmount();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(mocks.overview).toHaveBeenCalledTimes(1);
  });

  it('reloads without dropping the current snapshot', async () => {
    const { result } = await ready();
    mocks.overview.mockResolvedValue({ incidents: 2, ingested: 12 });
    await act(async () => result.current.reload());
    expect(result.current.overview.incidents).toBe(2);
    expect(result.current.loading).toBe(false);
  });
});
