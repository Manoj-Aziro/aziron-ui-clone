import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowNodeSync } from '../useFlowNodeSync';

// Small helper to build a node object the canvas/setNodes path expects.
function makeNode(id, overrides = {}) {
  return {
    id,
    data: { label: id, status: 'Idle', ...overrides.data },
    ...overrides,
  };
}

// Render the hook with a fake setNodes/setSelectedNode that capture the
// updater functions so we can inspect how they transform their inputs.
function makeHookProps(overrides = {}) {
  return {
    flowExecution: null,
    setNodes: vi.fn(),
    setSelectedNode: vi.fn(),
    chatInspectedNodeId: null,
    ...overrides,
  };
}

describe('useFlowNodeSync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  describe('initial return values', () => {
    it('returns default state and a nodeExecutionDetailsMap derived from flowExecution', () => {
      const { result } = renderHook(() => useFlowNodeSync(makeHookProps()));

      expect(result.current.isExecuting).toBe(false);
      expect(result.current.currentExecutingNode).toBe(null);
      expect(result.current.nodeExecutionDetailsMap).toEqual({});
      expect(typeof result.current.setIsExecuting).toBe('function');
      expect(typeof result.current.setCurrentExecutingNode).toBe('function');
    });

    it('derives nodeExecutionDetailsMap from flowExecution.nodeDetails', () => {
      const nodeDetails = { a: { eventId: 'e1' } };
      const { result } = renderHook(() =>
        useFlowNodeSync(makeHookProps({ flowExecution: { nodeDetails } }))
      );

      expect(result.current.nodeExecutionDetailsMap).toEqual(nodeDetails);
    });

    it('exposes working state setters', () => {
      const { result } = renderHook(() => useFlowNodeSync(makeHookProps()));

      act(() => {
        result.current.setIsExecuting(true);
        result.current.setCurrentExecutingNode('node-9');
      });

      expect(result.current.isExecuting).toBe(true);
      expect(result.current.currentExecutingNode).toBe('node-9');
    });
  });

  describe('reset-on-new-execution effect', () => {
    it('does not run the reset path when there is no executionId and none was ever seen', () => {
      const setNodes = vi.fn();
      const setSelectedNode = vi.fn();
      renderHook(() =>
        useFlowNodeSync(
          makeHookProps({
            flowExecution: null,
            chatInspectedNodeId: null,
            setNodes,
            setSelectedNode,
          })
        )
      );

      // The reset effect early-returns (no executionId, none ever seen) so it
      // never touches the selected node. setNodes is still invoked once by the
      // always-running chat-highlight effect, but it must NOT clear statuses.
      expect(setSelectedNode).not.toHaveBeenCalled();
      expect(setNodes).toHaveBeenCalledTimes(1);
      const updater = setNodes.mock.calls[0][0];
      const nodes = [
        makeNode('n1', { data: { status: 'Completed', chatHighlightedFromChat: false } }),
      ];
      // chat-highlight with null inspected id + already-unhighlighted node = no-op.
      expect(updater(nodes)).toBe(nodes);
    });

    it('resets all nodes to Idle when a new execution starts', () => {
      const setNodes = vi.fn();
      const setSelectedNode = vi.fn();
      renderHook(() =>
        useFlowNodeSync(
          makeHookProps({
            flowExecution: { executionId: 'exec-1' },
            setNodes,
            setSelectedNode,
          })
        )
      );

      expect(setNodes).toHaveBeenCalled();
      // Apply the captured updater to confirm it sets Idle + clears details.
      const updater = setNodes.mock.calls[0][0];
      const next = updater([
        makeNode('n1', { data: { status: 'Completed', executionDetails: { eventId: 'x' } } }),
      ]);
      expect(next[0].data.status).toBe('Idle');
      expect(next[0].data.executionDetails).toBe(null);
      expect(next[0].data.chatHighlightedFromChat).toBe(false);

      // setSelectedNode updater: returns previous untouched when null...
      const selUpdater = setSelectedNode.mock.calls[0][0];
      expect(selUpdater(null)).toBe(null);
      // ...and resets to Idle when there is a selected node.
      const resetSel = selUpdater(makeNode('sel', { data: { status: 'Failed' } }));
      expect(resetSel.data.status).toBe('Idle');
      expect(resetSel.data.executionDetails).toBe(null);
      expect(resetSel.data.chatHighlightedFromChat).toBe(false);
    });

    it('does not reset again for the same executionId on re-render', () => {
      const setNodes = vi.fn();
      const props = makeHookProps({ flowExecution: { executionId: 'exec-1' }, setNodes });
      const { rerender } = renderHook((p) => useFlowNodeSync(p), { initialProps: props });

      // On mount, both the reset effect and the chat-highlight effect call
      // setNodes once each.
      expect(setNodes).toHaveBeenCalledTimes(2);
      setNodes.mockClear();

      // Re-render with the same executionId (same prop references); neither the
      // reset effect (lastExecutionIdRef guard) nor the chat-highlight effect
      // (unchanged chatInspectedNodeId) should re-run.
      rerender({ ...props });
      expect(setNodes).not.toHaveBeenCalled();
    });

    it('clears statuses when execution transitions from an id back to none', () => {
      const setNodes = vi.fn();
      const setSelectedNode = vi.fn();
      const start = makeHookProps({
        flowExecution: { executionId: 'exec-1' },
        setNodes,
        setSelectedNode,
      });
      const { rerender } = renderHook((p) => useFlowNodeSync(p), { initialProps: start });

      setNodes.mockClear();
      setSelectedNode.mockClear();

      // Execution ends (executionId becomes null) -> clear path runs.
      rerender({ ...start, flowExecution: null });

      expect(setNodes).toHaveBeenCalledTimes(1);
      const updater = setNodes.mock.calls[0][0];
      const next = updater([makeNode('n1', { data: { status: 'Completed' } })]);
      expect(next[0].data.status).toBe('Idle');

      const selUpdater = setSelectedNode.mock.calls[0][0];
      expect(selUpdater(null)).toBe(null);
      const cleared = selUpdater(makeNode('sel', { data: { status: 'Completed' } }));
      expect(cleared.data.status).toBe('Idle');
    });
  });

  describe('debounced node-status sync effect', () => {
    it('skips syncing when there are no statuses, current node, or details', () => {
      const setNodes = vi.fn();
      const setSelectedNode = vi.fn();
      renderHook(() =>
        useFlowNodeSync(
          makeHookProps({
            // executionId present so reset effect runs, but no status info.
            flowExecution: { executionId: 'exec-1', nodeStatuses: {}, currentNode: '' },
            setNodes,
            setSelectedNode,
          })
        )
      );

      // Reset effect fires synchronously (once). Advance timers; the debounced
      // sync effect should NOT add any further setNodes calls.
      const callsAfterReset = setNodes.mock.calls.length;
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(setNodes.mock.calls.length).toBe(callsAfterReset);
    });

    it('syncs node statuses after the debounce window', () => {
      const setNodes = vi.fn();
      const setSelectedNode = vi.fn();
      renderHook(() =>
        useFlowNodeSync(
          makeHookProps({
            flowExecution: {
              executionId: 'exec-1',
              flowStatus: 'running',
              currentNode: 'n1',
              nodeStatuses: { n1: 'Executing' },
              nodeDetails: {},
            },
            setNodes,
            setSelectedNode,
          })
        )
      );

      setNodes.mockClear();
      setSelectedNode.mockClear();

      act(() => {
        vi.advanceTimersByTime(140);
      });

      expect(setNodes).toHaveBeenCalledTimes(1);
      const updater = setNodes.mock.calls[0][0];
      const nodes = [makeNode('n1', { data: { status: 'Idle' } }), makeNode('n2')];
      const next = updater(nodes);
      // n1 should now reflect the streamed Executing status; a new array is returned.
      expect(next).not.toBe(nodes);
      expect(next[0].data.status).toBe('Executing');

      // syncSelectedFlowNode: null passes through, matching node updates.
      const selUpdater = setSelectedNode.mock.calls[0][0];
      expect(selUpdater(null)).toBe(null);
      const updatedSel = selUpdater(makeNode('n1', { data: { status: 'Idle' } }));
      expect(updatedSel.data.status).toBe('Executing');
    });

    it('returns the same node array when nothing changed', () => {
      const setNodes = vi.fn();
      renderHook(() =>
        useFlowNodeSync(
          makeHookProps({
            flowExecution: {
              executionId: 'exec-1',
              flowStatus: 'running',
              currentNode: 'n1',
              nodeStatuses: { n1: 'Executing' },
              nodeDetails: {},
            },
            setNodes,
          })
        )
      );

      setNodes.mockClear();
      act(() => {
        vi.advanceTimersByTime(140);
      });

      const updater = setNodes.mock.calls[0][0];
      // Node already has the Executing status and no execution details change.
      const nodes = [makeNode('n1', { data: { status: 'Executing' } })];
      const next = updater(nodes);
      expect(next).toBe(nodes);
    });

    it('applies execution-detail changes even without a status change', () => {
      const nodeDetails = { n1: { eventId: 'evt-2' } };
      const setNodes = vi.fn();
      renderHook(() =>
        useFlowNodeSync(
          makeHookProps({
            flowExecution: {
              executionId: 'exec-1',
              flowStatus: 'running',
              currentNode: '',
              nodeStatuses: {},
              nodeDetails,
            },
            setNodes,
          })
        )
      );

      setNodes.mockClear();
      act(() => {
        vi.advanceTimersByTime(140);
      });

      const updater = setNodes.mock.calls[0][0];
      // Node has no status stream but new executionDetails eventId -> changed.
      const nodes = [
        makeNode('n1', { data: { status: 'Idle', executionDetails: { eventId: 'evt-1' } } }),
      ];
      const next = updater(nodes);
      expect(next).not.toBe(nodes);
      expect(next[0].data.executionDetails).toEqual({ eventId: 'evt-2' });
      // No stream status, so falls back to existing status.
      expect(next[0].data.status).toBe('Idle');
    });

    it('falls back to Idle when no status is available at all', () => {
      const nodeDetails = { n1: { eventId: 'evt-1' } };
      const setNodes = vi.fn();
      renderHook(() =>
        useFlowNodeSync(
          makeHookProps({
            flowExecution: {
              executionId: 'exec-1',
              flowStatus: '',
              currentNode: '',
              nodeStatuses: {},
              nodeDetails,
            },
            setNodes,
          })
        )
      );

      setNodes.mockClear();
      act(() => {
        vi.advanceTimersByTime(140);
      });

      const updater = setNodes.mock.calls[0][0];
      // Node with no data at all -> status?.status undefined -> 'Idle' fallback.
      const next = updater([{ id: 'n1', data: {} }]);
      expect(next[0].data.status).toBe('Idle');
    });

    it('clears a pending debounce timer when dependencies change before it fires', () => {
      const setNodes = vi.fn();
      const base = makeHookProps({
        flowExecution: {
          executionId: 'exec-1',
          flowStatus: 'running',
          currentNode: 'n1',
          nodeStatuses: { n1: 'Executing' },
          nodeDetails: {},
        },
        setNodes,
      });
      const { rerender } = renderHook((p) => useFlowNodeSync(p), { initialProps: base });

      setNodes.mockClear();

      // Change nodeStatuses before the 140ms timer fires; the cleanup clears the
      // first timer, then a new one is scheduled.
      rerender({
        ...base,
        flowExecution: { ...base.flowExecution, nodeStatuses: { n1: 'Completed' } },
      });

      act(() => {
        vi.advanceTimersByTime(140);
      });

      // Only one sync should have run (the latest), not two stacked ones.
      expect(setNodes).toHaveBeenCalledTimes(1);
      const updater = setNodes.mock.calls[0][0];
      const next = updater([makeNode('n1', { data: { status: 'Idle' } })]);
      expect(next[0].data.status).toBe('Completed');
    });
  });

  describe('chat-highlight effect', () => {
    it('highlights the inspected node and unhighlights the rest', () => {
      const setNodes = vi.fn();
      renderHook(() => useFlowNodeSync(makeHookProps({ chatInspectedNodeId: 'n2', setNodes })));

      expect(setNodes).toHaveBeenCalled();
      const updater = setNodes.mock.calls.at(-1)[0];
      // n1 was previously highlighted (true) -> must be cleared to false.
      // n2 is the inspected node -> must become true.
      const nodes = [makeNode('n1', { data: { chatHighlightedFromChat: true } }), makeNode('n2')];
      const next = updater(nodes);
      expect(next).not.toBe(nodes);
      expect(next[0].data.chatHighlightedFromChat).toBe(false);
      expect(next[1].data.chatHighlightedFromChat).toBe(true);
    });

    it('returns the same array when no highlight changes are needed', () => {
      const setNodes = vi.fn();
      renderHook(() => useFlowNodeSync(makeHookProps({ chatInspectedNodeId: null, setNodes })));

      const updater = setNodes.mock.calls.at(-1)[0];
      // Nodes already in the desired (unhighlighted) state -> no change.
      const nodes = [
        makeNode('n1', { data: { chatHighlightedFromChat: false } }),
        makeNode('n2', { data: { chatHighlightedFromChat: false } }),
      ];
      const next = updater(nodes);
      expect(next).toBe(nodes);
    });

    it('trims whitespace and coerces node ids to strings when matching', () => {
      const setNodes = vi.fn();
      renderHook(() => useFlowNodeSync(makeHookProps({ chatInspectedNodeId: '  42  ', setNodes })));

      const updater = setNodes.mock.calls.at(-1)[0];
      const next = updater([{ id: 42, data: {} }]);
      expect(next[0].data.chatHighlightedFromChat).toBe(true);
    });
  });

  describe('lifecycle (isExecuting / currentExecutingNode) effect', () => {
    it('sets isExecuting false when there is no execution', () => {
      const { result } = renderHook(() => useFlowNodeSync(makeHookProps({ flowExecution: null })));

      act(() => {
        result.current.setIsExecuting(true);
        result.current.setCurrentExecutingNode('x');
      });

      act(() => {
        vi.advanceTimersByTime(0);
      });

      expect(result.current.isExecuting).toBe(false);
      expect(result.current.currentExecutingNode).toBe(null);
    });

    it('sets isExecuting true while running', () => {
      const { result } = renderHook(() =>
        useFlowNodeSync(
          makeHookProps({
            flowExecution: { executionId: 'exec-1', flowStatus: 'running' },
          })
        )
      );

      act(() => {
        vi.advanceTimersByTime(0);
      });

      expect(result.current.isExecuting).toBe(true);
    });

    it('clears executing state for terminal statuses', () => {
      const { result, rerender } = renderHook((p) => useFlowNodeSync(p), {
        initialProps: makeHookProps({
          flowExecution: { executionId: 'exec-1', flowStatus: 'running' },
        }),
      });

      act(() => {
        vi.advanceTimersByTime(0);
      });
      expect(result.current.isExecuting).toBe(true);

      act(() => {
        result.current.setCurrentExecutingNode('still-here');
      });

      rerender(
        makeHookProps({
          flowExecution: { executionId: 'exec-1', flowStatus: 'completed' },
        })
      );

      act(() => {
        vi.advanceTimersByTime(0);
      });

      expect(result.current.isExecuting).toBe(false);
      expect(result.current.currentExecutingNode).toBe(null);
    });

    it('treats idle-normalized status as not executing', () => {
      const { result } = renderHook(() =>
        useFlowNodeSync(
          makeHookProps({
            // unknown status normalizes to 'idle' -> not executing.
            flowExecution: { executionId: 'exec-1', flowStatus: 'something-unknown' },
          })
        )
      );

      act(() => {
        result.current.setIsExecuting(true);
      });

      act(() => {
        vi.advanceTimersByTime(0);
      });

      expect(result.current.isExecuting).toBe(false);
      expect(result.current.currentExecutingNode).toBe(null);
    });

    it('does not set executing state for a failed status with no executionId', () => {
      const { result } = renderHook(() =>
        useFlowNodeSync(
          makeHookProps({
            flowExecution: { executionId: null, flowStatus: 'failed' },
          })
        )
      );

      act(() => {
        result.current.setIsExecuting(true);
        result.current.setCurrentExecutingNode('node-x');
      });

      act(() => {
        vi.advanceTimersByTime(0);
      });

      // No executionId -> the early branch sets both back to defaults.
      expect(result.current.isExecuting).toBe(false);
      expect(result.current.currentExecutingNode).toBe(null);
    });
  });

  it('cleans up timers on unmount without throwing', () => {
    const { unmount } = renderHook(() =>
      useFlowNodeSync(
        makeHookProps({
          flowExecution: {
            executionId: 'exec-1',
            flowStatus: 'running',
            currentNode: 'n1',
            nodeStatuses: { n1: 'Executing' },
          },
        })
      )
    );

    expect(() => {
      unmount();
      vi.advanceTimersByTime(200);
    }).not.toThrow();
  });
});
