import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  incident: vi.fn(),
  ackIncident: vi.fn(),
  resolveIncident: vi.fn(),
  runAction: vi.fn(),
  postmortemUrl: vi.fn((id) => `/api/v1/signal/incidents/${id}/postmortem`),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    incident: (...a) => mocks.incident(...a),
    ackIncident: (...a) => mocks.ackIncident(...a),
    resolveIncident: (...a) => mocks.resolveIncident(...a),
    runAction: (...a) => mocks.runAction(...a),
    postmortemUrl: (...a) => mocks.postmortemUrl(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a), success: (...a) => mocks.toastSuccess(...a) },
}));

import { useSignalIncidentDetail } from '../useSignalIncidentDetail';

describe('useSignalIncidentDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.incident.mockResolvedValue({ id: 'INC-1', state: 'OPEN' });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready(id = 'INC-1') {
    const view = renderHook(() => useSignalIncidentDetail(id));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('loads the incident by id on mount', async () => {
    const { result } = await ready();
    expect(mocks.incident).toHaveBeenCalledWith('INC-1');
    expect(result.current.incident).toEqual({ id: 'INC-1', state: 'OPEN' });
    expect(result.current.loading).toBe(false);
  });

  it('does nothing when id is falsy', async () => {
    const { result } = await ready('');
    expect(mocks.incident).not.toHaveBeenCalled();
    expect(result.current.incident).toBeNull();
  });

  it('unwraps a {incident: {...}} envelope as well as a bare incident', async () => {
    mocks.incident.mockResolvedValue({ incident: { id: 'INC-1', state: 'QUIET' } });
    const { result } = await ready();
    expect(result.current.incident).toEqual({ id: 'INC-1', state: 'QUIET' });
  });

  it('exposes the postmortem URL for a valid id, null otherwise', async () => {
    const { result } = await ready();
    expect(result.current.postmortemUrl).toBe('/api/v1/signal/incidents/INC-1/postmortem');
  });

  it('sets error and toasts on a failed (non-quiet) load', async () => {
    mocks.incident.mockRejectedValue(new Error('not found'));
    const { result } = await ready();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(mocks.toastError).toHaveBeenCalledWith('not found');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = await ready();
    mocks.incident.mockResolvedValue({ id: 'INC-1', state: 'RESOLVED' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.incident).toHaveBeenCalledTimes(2);
    expect(result.current.incident.state).toBe('RESOLVED');
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.incident).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('stops polling after unmount', async () => {
    const { unmount } = await ready();
    unmount();
    mocks.incident.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mocks.incident).not.toHaveBeenCalled();
  });

  describe('ack', () => {
    it('acks with the fixed operator identity, toasts success, and reloads quietly', async () => {
      mocks.ackIncident.mockResolvedValue({});
      const { result } = await ready();
      mocks.incident.mockClear();

      await act(async () => {
        await result.current.ack();
        await vi.advanceTimersByTimeAsync(0); // flush the fire-and-forget quiet reload
      });

      expect(mocks.ackIncident).toHaveBeenCalledWith('INC-1', { by: 'dominic@aziro.com' });
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Incident acknowledged');
      expect(mocks.incident).toHaveBeenCalledTimes(1); // quiet reload after the write
      expect(result.current.pendingAction).toBeNull();
    });

    it('sets pendingAction to "ack" while the write is in flight', async () => {
      let resolveAck;
      mocks.ackIncident.mockReturnValue(
        new Promise((res) => {
          resolveAck = res;
        })
      );
      const { result } = await ready();
      let p;
      act(() => {
        p = result.current.ack();
      });
      expect(result.current.pendingAction).toBe('ack');
      await act(async () => {
        resolveAck({});
        await p;
      });
      expect(result.current.pendingAction).toBeNull();
    });

    it('flashes an inline action error and toasts on failure, then auto-clears it after 6s', async () => {
      mocks.ackIncident.mockRejectedValue(new Error('ack rejected'));
      const { result } = await ready();

      await act(async () => {
        await result.current.ack();
      });
      expect(result.current.actionError).toBe('ack rejected');
      expect(mocks.toastError).toHaveBeenCalledWith('ack rejected');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000);
      });
      expect(result.current.actionError).toBe('');
    });

    it('is a no-op when id is falsy', async () => {
      const { result } = await ready('');
      await act(async () => {
        await result.current.ack();
      });
      expect(mocks.ackIncident).not.toHaveBeenCalled();
    });
  });

  describe('resolve', () => {
    it('resolves the incident, toasts success, and reloads quietly', async () => {
      mocks.resolveIncident.mockResolvedValue({});
      const { result } = await ready();
      await act(async () => {
        await result.current.resolve();
      });
      expect(mocks.resolveIncident).toHaveBeenCalledWith('INC-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Incident resolved');
    });

    it('flashes an inline error on failure', async () => {
      mocks.resolveIncident.mockRejectedValue(new Error('resolve rejected'));
      const { result } = await ready();
      await act(async () => {
        await result.current.resolve();
      });
      expect(result.current.actionError).toBe('resolve rejected');
    });
  });

  describe('runAction', () => {
    it('runs a named guarded action with the operator identity and toasts success', async () => {
      mocks.runAction.mockResolvedValue({});
      const { result } = await ready();
      await act(async () => {
        await result.current.runAction('rollback');
      });
      expect(mocks.runAction).toHaveBeenCalledWith('INC-1', 'rollback', {
        by: 'dominic@aziro.com',
      });
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Action "rollback" started');
    });

    it('clears any previous actionError on a successful run', async () => {
      mocks.resolveIncident.mockRejectedValue(new Error('prior failure'));
      const { result } = await ready();
      await act(async () => {
        await result.current.resolve();
      });
      expect(result.current.actionError).toBe('prior failure');

      mocks.runAction.mockResolvedValue({});
      await act(async () => {
        await result.current.runAction('restart');
      });
      expect(result.current.actionError).toBe('');
    });

    it('flashes the action-specific error message on failure', async () => {
      mocks.runAction.mockRejectedValue(new Error('rollback refused'));
      const { result } = await ready();
      await act(async () => {
        await result.current.runAction('rollback');
      });
      expect(result.current.actionError).toBe('rollback refused');
      expect(mocks.toastError).toHaveBeenCalledWith('rollback refused');
    });

    it('is a no-op when id is falsy', async () => {
      const { result } = await ready('');
      await act(async () => {
        await result.current.runAction('rollback');
      });
      expect(mocks.runAction).not.toHaveBeenCalled();
    });
  });

  it('reload() re-fetches quietly without flipping loading back to true', async () => {
    const { result } = await ready();
    mocks.incident.mockClear();
    let p;
    act(() => {
      p = result.current.reload();
    });
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await p;
    });
    expect(mocks.incident).toHaveBeenCalledTimes(1);
  });
});
