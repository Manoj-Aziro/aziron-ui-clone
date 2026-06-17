import { renderHook, act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  toastMock,
  getFlowExecutionsMock,
  getExecutionConversationMock,
  getExecutionDetailMock,
  stopExecutionMock,
  dispatchMock,
  normalizeFlowExecutionHistoryMock,
  normalizeExecutionConversationPayloadMock,
  normalizeExecutionDetailToFlowSnapshotMock,
  buildChatMessagesFromExecutionConversationMock,
  normalizeFlowStatusFromExecutionMock,
  setAgentConversationHistoryMock,
  setFlowExecutionSnapshotMock,
  setFlowExecutionsRawMock,
  setExecutionHistoryReduxMock,
} = vi.hoisted(() => ({
  toastMock: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  getFlowExecutionsMock: vi.fn(),
  getExecutionConversationMock: vi.fn(),
  getExecutionDetailMock: vi.fn(),
  stopExecutionMock: vi.fn(),
  dispatchMock: vi.fn(),
  normalizeFlowExecutionHistoryMock: vi.fn(),
  normalizeExecutionConversationPayloadMock: vi.fn(),
  normalizeExecutionDetailToFlowSnapshotMock: vi.fn(),
  buildChatMessagesFromExecutionConversationMock: vi.fn(),
  normalizeFlowStatusFromExecutionMock: vi.fn(),
  setAgentConversationHistoryMock: vi.fn((p) => ({ type: 'setAgentConversationHistory', payload: p })),
  setFlowExecutionSnapshotMock: vi.fn((p) => ({ type: 'setFlowExecutionSnapshot', payload: p })),
  setFlowExecutionsRawMock: vi.fn((p) => ({ type: 'setFlowExecutionsRaw', payload: p })),
  setExecutionHistoryReduxMock: vi.fn((p) => ({ type: 'setExecutionHistory', payload: p })),
}));

vi.mock('sonner', () => ({ __esModule: true, toast: toastMock }));

vi.mock('@/services/apiService', () => ({
  __esModule: true,
  getFlowExecutions: getFlowExecutionsMock,
  getExecutionConversation: getExecutionConversationMock,
  getExecutionDetail: getExecutionDetailMock,
  stopExecution: stopExecutionMock,
}));

vi.mock('@/hooks/useRedux', () => ({
  __esModule: true,
  useAppDispatch: () => dispatchMock,
  useAppSelector: (sel) => sel,
}));

vi.mock('@/redux/slices/flowChatSlice', () => ({
  __esModule: true,
  setAgentConversationHistory: setAgentConversationHistoryMock,
  setFlowExecutionSnapshot: setFlowExecutionSnapshotMock,
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  __esModule: true,
  setFlowExecutionsRaw: setFlowExecutionsRawMock,
  setExecutionHistory: setExecutionHistoryReduxMock,
}));

vi.mock('../../normalizers', () => ({
  __esModule: true,
  normalizeFlowExecutionHistory: normalizeFlowExecutionHistoryMock,
  normalizeExecutionConversationPayload: normalizeExecutionConversationPayloadMock,
  normalizeExecutionDetailToFlowSnapshot: normalizeExecutionDetailToFlowSnapshotMock,
  buildChatMessagesFromExecutionConversation: buildChatMessagesFromExecutionConversationMock,
  normalizeFlowStatusFromExecution: normalizeFlowStatusFromExecutionMock,
}));

import { useFlowExecutionHistory } from '../useFlowExecutionHistory';

const mkExec = (id, status = 'completed') => ({ id, label: id, status });

function renderHistory(props = {}) {
  return renderHook((p) => useFlowExecutionHistory(p), {
    initialProps: { flowId: 'flow-1', nodes: [], enabled: true, ...props },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  // sensible defaults
  getFlowExecutionsMock.mockResolvedValue({
    data: { items: [mkExec('e1'), mkExec('e2')], has_more: false },
  });
  getExecutionDetailMock.mockResolvedValue({ data: { status: 'completed' } });
  getExecutionConversationMock.mockResolvedValue({ data: { messages: [] } });
  stopExecutionMock.mockResolvedValue({});
  normalizeFlowExecutionHistoryMock.mockImplementation(
    (payload) => payload?.items ?? []
  );
  normalizeExecutionConversationPayloadMock.mockReturnValue({ messages: [] });
  normalizeExecutionDetailToFlowSnapshotMock.mockReturnValue({
    flowStatus: 'completed',
    nodeStatuses: {},
  });
  buildChatMessagesFromExecutionConversationMock.mockReturnValue([{ id: 'm1' }]);
  normalizeFlowStatusFromExecutionMock.mockImplementation((s) =>
    s === 'running' ? 'running' : 'completed'
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('useFlowExecutionHistory - initial fetch', () => {
  it('fetches execution history on mount when enabled', async () => {
    const { result } = renderHistory();

    await waitFor(() => {
      expect(getFlowExecutionsMock).toHaveBeenCalledWith('flow-1', {
        limit: 10,
        offset: 0,
      });
    });

    await waitFor(() => {
      expect(result.current.executionHistory).toHaveLength(2);
    });
    expect(result.current.isExecutionHistoryLoading).toBe(false);
    expect(result.current.executionHistoryError).toBeNull();
    // raw + execution history dispatched
    expect(setFlowExecutionsRawMock).toHaveBeenCalled();
    expect(setExecutionHistoryReduxMock).toHaveBeenCalled();
  });

  it('does not fetch when disabled, then fetches once enabled flips true', async () => {
    const { rerender } = renderHistory({ enabled: false });

    // No initial fetch while disabled.
    await Promise.resolve();
    expect(getFlowExecutionsMock).not.toHaveBeenCalled();

    rerender({ flowId: 'flow-1', nodes: [], enabled: true });
    await waitFor(() => {
      expect(getFlowExecutionsMock).toHaveBeenCalledTimes(1);
    });
  });

  it('does not fetch when flowId is null', async () => {
    renderHistory({ flowId: null });
    await Promise.resolve();
    expect(getFlowExecutionsMock).not.toHaveBeenCalled();
  });

  it('resets state and refetches when flowId changes', async () => {
    const { result, rerender } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    getFlowExecutionsMock.mockResolvedValueOnce({
      data: { items: [mkExec('x1')], has_more: false },
    });
    rerender({ flowId: 'flow-2', nodes: [], enabled: true });

    await waitFor(() => {
      expect(getFlowExecutionsMock).toHaveBeenLastCalledWith('flow-2', {
        limit: 10,
        offset: 0,
      });
    });
    await waitFor(() => {
      expect(result.current.executionHistory).toEqual([mkExec('x1')]);
    });
  });
});

describe('useFlowExecutionHistory - fetchExecutionHistory', () => {
  it('clears state when called with no flowId', async () => {
    const { result } = renderHistory({ flowId: null });
    await act(async () => {
      await result.current.fetchExecutionHistory();
    });
    expect(result.current.executionHistory).toEqual([]);
    expect(result.current.selectedExecutionId).toBeNull();
    expect(result.current.hasMoreExecutions).toBe(false);
  });

  it('handles fetch errors and sets error message', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getFlowExecutionsMock.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHistory();

    await waitFor(() => {
      expect(result.current.executionHistoryError).toBe('boom');
    });
    expect(result.current.executionHistory).toEqual([]);
    expect(result.current.isExecutionHistoryLoading).toBe(false);
    errSpy.mockRestore();
  });

  it('handles fetch errors without message via fallback string', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getFlowExecutionsMock.mockRejectedValueOnce({});
    const { result } = renderHistory();

    await waitFor(() => {
      expect(result.current.executionHistoryError).toBe(
        'Unable to load execution history.'
      );
    });
    errSpy.mockRestore();
  });

  it('uses response directly when response.data is absent', async () => {
    getFlowExecutionsMock.mockReset();
    getFlowExecutionsMock.mockResolvedValue({
      items: [mkExec('direct')],
      has_more: true,
    });
    const { result } = renderHistory();

    await waitFor(() => {
      expect(result.current.executionHistory).toEqual([mkExec('direct')]);
    });
    expect(result.current.hasMoreExecutions).toBe(true);
  });

  it('preserves selectedExecutionId if still present after refresh', async () => {
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });
    expect(result.current.selectedExecutionId).toBe('e1');

    // refresh, e1 still present
    await act(async () => {
      await result.current.fetchExecutionHistory();
    });
    expect(result.current.selectedExecutionId).toBe('e1');
  });

  it('clears selectedExecutionId when no longer present after refresh', async () => {
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });
    expect(result.current.selectedExecutionId).toBe('e1');

    getFlowExecutionsMock.mockResolvedValueOnce({
      data: { items: [mkExec('z9')], has_more: false },
    });
    await act(async () => {
      await result.current.fetchExecutionHistory();
    });
    expect(result.current.selectedExecutionId).toBeNull();
  });
});

describe('useFlowExecutionHistory - pagination / loadMore', () => {
  it('appends and dedupes when loading more', async () => {
    getFlowExecutionsMock.mockReset();
    // initial page returns has_more true
    getFlowExecutionsMock.mockResolvedValueOnce({
      data: { items: [mkExec('a'), mkExec('b')], has_more: true },
    });
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.hasMoreExecutions).toBe(true));
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    // next page: one duplicate (b) + one new (c)
    getFlowExecutionsMock.mockResolvedValueOnce({
      data: { items: [mkExec('b'), mkExec('c')], has_more: false },
    });

    await act(async () => {
      await result.current.loadMoreExecutions();
    });

    expect(getFlowExecutionsMock).toHaveBeenLastCalledWith('flow-1', {
      limit: 10,
      offset: 10,
    });
    expect(result.current.executionHistory.map((e) => e.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(result.current.hasMoreExecutions).toBe(false);
  });

  it('keeps prev list when append returns only duplicates', async () => {
    getFlowExecutionsMock.mockReset();
    getFlowExecutionsMock.mockResolvedValueOnce({
      data: { items: [mkExec('a'), mkExec('b')], has_more: true },
    });
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    getFlowExecutionsMock.mockResolvedValueOnce({
      data: { items: [mkExec('a'), mkExec('b')], has_more: true },
    });
    await act(async () => {
      await result.current.loadMoreExecutions();
    });
    expect(result.current.executionHistory.map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('does nothing when hasMoreExecutions is false', async () => {
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));
    const callsBefore = getFlowExecutionsMock.mock.calls.length;
    await act(async () => {
      await result.current.loadMoreExecutions();
    });
    expect(getFlowExecutionsMock.mock.calls.length).toBe(callsBefore);
  });

  it('clears isLoadingMoreExecutions on append error', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getFlowExecutionsMock.mockReset();
    getFlowExecutionsMock.mockResolvedValueOnce({
      data: { items: [mkExec('a')], has_more: true },
    });
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.hasMoreExecutions).toBe(true));

    getFlowExecutionsMock.mockRejectedValueOnce(new Error('append fail'));
    await act(async () => {
      await result.current.loadMoreExecutions();
    });
    expect(result.current.isLoadingMoreExecutions).toBe(false);
    // append error with offset>0 must NOT clear list
    expect(result.current.executionHistory).toEqual([mkExec('a')]);
    errSpy.mockRestore();
  });
});

describe('useFlowExecutionHistory - selection / conversation', () => {
  it('loads conversation + detail and dispatches snapshot', async () => {
    const onVars = vi.fn();
    getExecutionDetailMock.mockResolvedValueOnce({
      data: { status: 'completed', variables: { foo: 'bar' } },
    });
    const { result } = renderHistory({ onExecutionVariablesLoaded: onVars });
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });

    expect(result.current.selectedExecutionId).toBe('e1');
    expect(getExecutionDetailMock).toHaveBeenCalledWith('e1');
    expect(getExecutionConversationMock).toHaveBeenCalledWith('e1');
    expect(setAgentConversationHistoryMock).toHaveBeenCalled();
    expect(setFlowExecutionSnapshotMock).toHaveBeenCalled();
    expect(onVars).toHaveBeenCalledWith({ foo: 'bar' });
    expect(result.current.isExecutionConversationLoading).toBe(false);
  });

  it('reads variables from output.final_variables fallback', async () => {
    const onVars = vi.fn();
    getExecutionDetailMock.mockResolvedValueOnce({
      data: { status: 'completed', output: { final_variables: { a: 1 } } },
    });
    const { result } = renderHistory({ onExecutionVariablesLoaded: onVars });
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));
    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });
    expect(onVars).toHaveBeenCalledWith({ a: 1 });
  });

  it('handleExecutionSelect no-ops on missing id', async () => {
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));
    await act(async () => {
      await result.current.handleExecutionSelect({});
    });
    expect(getExecutionDetailMock).not.toHaveBeenCalled();
  });

  it('handles conversation rejection with error toast', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getExecutionConversationMock.mockRejectedValueOnce(new Error('conv fail'));
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });
    // conversation failed but detail succeeded -> 1 failure -> single toast
    expect(toastMock.error).toHaveBeenCalledWith('Unable to load execution chat.');
    errSpy.mockRestore();
  });

  it('handles detail rejection with error toast and reset snapshot', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getExecutionDetailMock.mockRejectedValueOnce(new Error('detail fail'));
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });
    expect(toastMock.error).toHaveBeenCalledWith('Unable to load execution details.');
    // reset snapshot dispatch happened (idle)
    const resetCall = setFlowExecutionSnapshotMock.mock.calls.find(
      (c) => c[0]?.flowStatus === 'idle'
    );
    expect(resetCall).toBeTruthy();
    errSpy.mockRestore();
  });

  it('shows generic toast when both conversation and detail fail', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getExecutionConversationMock.mockRejectedValueOnce(new Error('c'));
    getExecutionDetailMock.mockRejectedValueOnce(new Error('d'));
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });
    expect(toastMock.error).toHaveBeenCalledWith('Unable to load selected execution.');
    errSpy.mockRestore();
  });

  it('handles mapping error from normalizeExecutionDetailToFlowSnapshot', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    normalizeExecutionDetailToFlowSnapshotMock.mockImplementationOnce(() => {
      throw new Error('map fail');
    });
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });
    expect(toastMock.error).toHaveBeenCalledWith('Unable to load execution details.');
    errSpy.mockRestore();
  });

  it('upserts a new execution entry when detail returns unknown id', async () => {
    getExecutionDetailMock.mockResolvedValueOnce({
      data: { status: 'running', started_at: '2026-01-01T00:00:00Z', duration: 12 },
    });
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'new-id' });
    });
    const entry = result.current.executionHistory.find((e) => e.id === 'new-id');
    expect(entry).toBeTruthy();
    expect(entry.status).toBe('running');
    expect(entry.duration).toBe(12);
  });
});

describe('useFlowExecutionHistory - stop execution', () => {
  it('stops execution, refreshes and reloads selected', async () => {
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });

    await act(async () => {
      await result.current.handleStopExecution('e1');
    });
    expect(stopExecutionMock).toHaveBeenCalledWith('e1');
    expect(toastMock.success).toHaveBeenCalledWith('Execution stopped successfully.');
    expect(result.current.stoppingExecutionId).toBeNull();
  });

  it('stop with different selected id does not reload selection', async () => {
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));
    await act(async () => {
      await result.current.handleStopExecution('e2');
    });
    expect(stopExecutionMock).toHaveBeenCalledWith('e2');
    expect(toastMock.success).toHaveBeenCalled();
  });

  it('handleStopExecution no-ops on empty id', async () => {
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));
    await act(async () => {
      await result.current.handleStopExecution('   ');
    });
    expect(stopExecutionMock).not.toHaveBeenCalled();
  });

  it('handles stop failure with error toast', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    stopExecutionMock.mockRejectedValueOnce(new Error('stop fail'));
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    await act(async () => {
      await result.current.handleStopExecution('e1');
    });
    expect(toastMock.error).toHaveBeenCalledWith(
      'Failed to stop execution. Please try again.'
    );
    expect(result.current.stoppingExecutionId).toBeNull();
    errSpy.mockRestore();
  });
});

describe('useFlowExecutionHistory - active execution sync + polling', () => {
  it('upserts active flowExecution into history rows', async () => {
    const { result, rerender } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    rerender({
      flowId: 'flow-1',
      nodes: [],
      enabled: true,
      flowExecution: {
        executionId: 'live-1',
        flowStatus: 'running',
        updatedAt: '2026-02-02T00:00:00Z',
        events: [{ timestamp: '2026-02-01T00:00:00Z' }],
      },
    });

    await waitFor(() => {
      expect(
        result.current.executionHistory.some((e) => e.id === 'live-1')
      ).toBe(true);
    });
    const live = result.current.executionHistory.find((e) => e.id === 'live-1');
    expect(live.status).toBe('running');
    expect(live.startedAt).toBe('2026-02-01T00:00:00Z');
  });

  it('updates existing entry when active execution matches existing id', async () => {
    const { result, rerender } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));

    rerender({
      flowId: 'flow-1',
      nodes: [],
      enabled: true,
      flowExecution: {
        executionId: 'e1',
        flowStatus: 'running',
        updatedAt: '2026-03-03T00:00:00Z',
        events: [],
      },
    });

    await waitFor(() => {
      const e1 = result.current.executionHistory.find((e) => e.id === 'e1');
      expect(e1.status).toBe('running');
    });
    // count unchanged (updated, not added)
    expect(result.current.executionHistory).toHaveLength(2);
  });

  it('polls a running selected execution on an interval', async () => {
    vi.useFakeTimers();
    // selected execution detail returns running so the row status is running
    normalizeFlowStatusFromExecutionMock.mockImplementation((s) =>
      s === 'running' ? 'running' : 'completed'
    );
    getFlowExecutionsMock.mockReset();
    getFlowExecutionsMock.mockResolvedValue({
      data: { items: [mkExec('r1', 'running')], has_more: false },
    });
    getExecutionDetailMock.mockResolvedValue({ data: { status: 'running' } });

    const { result } = renderHistory();
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });
    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'r1' });
    });

    const detailCallsBefore = getExecutionDetailMock.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(getExecutionDetailMock.mock.calls.length).toBeGreaterThan(
      detailCallsBefore
    );
    vi.useRealTimers();
  });
});

describe('useFlowExecutionHistory - loadExecutionSelection direct edge cases', () => {
  it('returns idle for blank executionId', async () => {
    const { result } = renderHistory();
    await waitFor(() => expect(result.current.executionHistory).toHaveLength(2));
    // exercise handleStopExecution path indirectly not needed; just call select with blank
    await act(async () => {
      await result.current.handleExecutionSelect({ id: '' });
    });
    expect(getExecutionDetailMock).not.toHaveBeenCalled();
  });
});
