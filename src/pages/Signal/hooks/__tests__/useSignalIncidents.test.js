import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  incidents: vi.fn(),
  services: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    incidents: (...a) => mocks.incidents(...a),
    services: (...a) => mocks.services(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a) },
}));

import { useSignalIncidents, INCIDENT_LANES } from '../useSignalIncidents';

const INC = (id, state, severity, service) => ({ id, state, severity, service, title: id });

describe('useSignalIncidents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.incidents.mockResolvedValue([
      INC('INC-1', 'OPEN', 'P1', 'orders-api'),
      INC('INC-2', 'FORMING', 'P3', 'orders-db'),
      INC('INC-3', 'OPEN', 'P2', 'orders-db'),
    ]);
    mocks.services.mockResolvedValue({
      services: [
        { name: 'orders-api', owner: 'orders-team' },
        { name: 'orders-db', owner: 'data-team' },
        { name: 'orders-api', owner: 'orders-team' },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready(params) {
    const view = renderHook(() => useSignalIncidents(params));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('loads incidents and the service catalog independently on mount', async () => {
    const { result } = await ready();
    expect(result.current.incidents).toHaveLength(3);
    expect(mocks.incidents).toHaveBeenCalledTimes(1);
    expect(mocks.services).toHaveBeenCalledTimes(1);
  });

  it('derives a de-duplicated, sorted service list from the service catalog', async () => {
    const { result } = await ready();
    expect(result.current.services).toEqual(['orders-api', 'orders-db']);
  });

  it('groups incidents into the four fixed lanes by state', async () => {
    const { result } = await ready();
    const byId = Object.fromEntries(result.current.lanes.map((l) => [l.id, l.items.length]));
    expect(byId).toEqual({ FORMING: 1, OPEN: 2, QUIET: 0, RESOLVED: 0 });
  });

  it('exposes the lanes in the fixed prototype order', async () => {
    const { result } = await ready();
    expect(result.current.lanes.map((l) => l.id)).toEqual(INCIDENT_LANES.map((l) => l.id));
  });

  it('computes total/open/forming counts from the unfiltered incident list', async () => {
    const { result } = await ready();
    expect(result.current.counts).toEqual({ total: 3, open: 2, forming: 1 });
  });

  it('forwards URL-backed filters to the server', async () => {
    await ready({
      state: 'OPEN',
      severity: 'P1',
      service: 'orders-api',
      q: 'latency',
      from: '6h',
      origin: 'live',
    });
    expect(mocks.incidents).toHaveBeenCalledWith({
      limit: 100,
      state: 'OPEN',
      severity: 'P1',
      service: 'orders-api',
      q: 'latency',
      from: '6h',
      origin: 'live',
    });
  });

  it('unwraps a {incidents: [...]} envelope as well as a bare array', async () => {
    mocks.incidents.mockResolvedValue({ incidents: [INC('INC-9', 'OPEN', 'P1', 'x')] });
    const { result } = await ready();
    expect(result.current.incidents.map((i) => i.id)).toEqual(['INC-9']);
  });

  it('appends cursor pages without duplicating overlapping incidents', async () => {
    mocks.incidents.mockResolvedValueOnce({
      incidents: [INC('INC-1', 'OPEN', 'P1', 'orders-api')],
      next_cursor: 'cursor-1',
    });
    const { result } = await ready();
    expect(result.current.hasMore).toBe(true);

    mocks.incidents.mockResolvedValueOnce({
      incidents: [
        INC('INC-1', 'OPEN', 'P1', 'orders-api'),
        INC('INC-2', 'FORMING', 'P3', 'orders-db'),
      ],
      next_cursor: '',
    });
    await act(async () => {
      await result.current.loadMore();
    });

    expect(mocks.incidents).toHaveBeenLastCalledWith({ limit: 100, cursor: 'cursor-1' });
    expect(result.current.incidents.map((incident) => incident.id)).toEqual(['INC-1', 'INC-2']);
    expect(result.current.hasMore).toBe(false);
  });

  it('keeps incidents available when the service catalog request fails', async () => {
    mocks.services.mockRejectedValue(new Error('catalog unavailable'));
    const { result } = await ready();
    expect(result.current.incidents).toHaveLength(3);
    expect(result.current.services).toEqual(['orders-api', 'orders-db']);
    expect(result.current.servicesError).toBeInstanceOf(Error);
  });

  it('sets error and toasts on a failed load', async () => {
    mocks.incidents.mockRejectedValue(new Error('board unavailable'));
    const { result } = await ready();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(mocks.toastError).toHaveBeenCalledWith('board unavailable');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = await ready();
    mocks.incidents.mockResolvedValue([INC('INC-9', 'OPEN', 'P1', 'x')]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.incidents).toHaveBeenCalledTimes(2);
    expect(result.current.incidents.map((i) => i.id)).toEqual(['INC-9', 'INC-1', 'INC-2', 'INC-3']);
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    const { result } = await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.incidents).toHaveBeenCalledTimes(1);
    expect(result.current.incidents).toHaveLength(3);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('reload() re-fetches without flipping loading back to true', async () => {
    const { result } = await ready();
    mocks.incidents.mockClear();
    let p;
    act(() => {
      p = result.current.reload();
    });
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await p;
    });
    expect(mocks.incidents).toHaveBeenCalledTimes(1);
  });

  it('stops polling after unmount', async () => {
    const { unmount } = await ready();
    unmount();
    mocks.incidents.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mocks.incidents).not.toHaveBeenCalled();
  });
});
