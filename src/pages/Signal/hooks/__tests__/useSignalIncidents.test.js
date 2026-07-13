import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  incidents: vi.fn(),
  topology: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    incidents: (...a) => mocks.incidents(...a),
    topology: (...a) => mocks.topology(...a),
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
    mocks.topology.mockResolvedValue({
      nodes: [{ name: 'orders-api' }, { name: 'orders-db' }, { name: 'orders-api' }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready() {
    const view = renderHook(() => useSignalIncidents());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('loads incidents and topology together on mount', async () => {
    const { result } = await ready();
    expect(result.current.incidents).toHaveLength(3);
    expect(mocks.incidents).toHaveBeenCalledTimes(1);
  });

  it('derives a de-duplicated, sorted service list from the topology', async () => {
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

  it('filters by state', async () => {
    const { result } = await ready();
    act(() => result.current.setStateFilter('FORMING'));
    expect(result.current.filtered.map((i) => i.id)).toEqual(['INC-2']);
  });

  it('filters by severity', async () => {
    const { result } = await ready();
    act(() => result.current.setSeverityFilter('P1'));
    expect(result.current.filtered.map((i) => i.id)).toEqual(['INC-1']);
  });

  it('filters by service', async () => {
    const { result } = await ready();
    act(() => result.current.setServiceFilter('orders-api'));
    expect(result.current.filtered.map((i) => i.id)).toEqual(['INC-1']);
  });

  it('combines multiple active filters with AND semantics', async () => {
    const { result } = await ready();
    act(() => {
      result.current.setStateFilter('OPEN');
      result.current.setServiceFilter('orders-db');
    });
    expect(result.current.filtered.map((i) => i.id)).toEqual(['INC-3']);
  });

  it('counts stay based on the full list even when filters narrow the board', async () => {
    const { result } = await ready();
    act(() => result.current.setStateFilter('FORMING'));
    expect(result.current.counts).toEqual({ total: 3, open: 2, forming: 1 });
  });

  it('unwraps a {incidents: [...]} envelope as well as a bare array', async () => {
    mocks.incidents.mockResolvedValue({ incidents: [INC('INC-9', 'OPEN', 'P1', 'x')] });
    const { result } = await ready();
    expect(result.current.incidents.map((i) => i.id)).toEqual(['INC-9']);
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
    expect(result.current.incidents.map((i) => i.id)).toEqual(['INC-9']);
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
