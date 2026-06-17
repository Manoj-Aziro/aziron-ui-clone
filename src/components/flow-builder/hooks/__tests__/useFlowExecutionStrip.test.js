import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowExecutionStrip } from '../useFlowExecutionStrip';

// The hook depends only on the pure `normalizeFlowStatusFromExecution` from
// ../normalizers, which is exercised here through real behaviour (no mock needed).

const FIXED_NOW = 1_700_000_000_000; // arbitrary fixed wall-clock baseline

const iso = (ms) => new Date(ms).toISOString();

describe('useFlowExecutionStrip', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  describe('isFlowDone + flowStatus derivation', () => {
    it('marks flow done when flowStatus normalizes to completed', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: { flowStatus: 'success', events: [] },
          nodes: [],
        })
      );
      expect(result.current.flowStatus).toBe('completed');
      expect(result.current.isFlowDone).toBe(true);
    });

    it('marks flow done when flowStatus normalizes to failed', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: { flowStatus: 'error', events: [] },
          nodes: [],
        })
      );
      expect(result.current.flowStatus).toBe('failed');
      expect(result.current.isFlowDone).toBe(true);
    });

    it('marks flow done when flowStatus normalizes to cancelled', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: { flowStatus: 'cancelled', events: [] },
          nodes: [],
        })
      );
      expect(result.current.flowStatus).toBe('cancelled');
      expect(result.current.isFlowDone).toBe(true);
    });

    it('marks flow done from a flow_completed event even while status is running', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            events: [{ eventType: 'flow_completed', timestamp: iso(FIXED_NOW) }],
          },
          nodes: [],
        })
      );
      expect(result.current.flowStatus).toBe('running');
      expect(result.current.isFlowDone).toBe(true);
    });

    it('marks flow done from an event-level flowStatus of completed', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            events: [{ eventType: 'node_completed', flowStatus: 'completed', timestamp: iso(FIXED_NOW) }],
          },
          nodes: [],
        })
      );
      expect(result.current.isFlowDone).toBe(true);
    });

    it('marks flow done when an event flowStatus normalizes to completed (e.g. "done")', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            events: [{ eventType: 'node_completed', flowStatus: 'done', timestamp: iso(FIXED_NOW) }],
          },
          nodes: [],
        })
      );
      expect(result.current.isFlowDone).toBe(true);
    });

    it('is not done while running with no completion signals', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            events: [{ eventType: 'node_started', timestamp: iso(FIXED_NOW) }],
          },
          nodes: [],
        })
      );
      expect(result.current.isFlowDone).toBe(false);
    });

    it('returns idle status and not done when flowExecution is missing', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({ flowExecution: undefined, nodes: [] })
      );
      expect(result.current.flowStatus).toBe('idle');
      expect(result.current.isFlowDone).toBe(false);
    });

    it('treats non-array events as not done', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: { flowStatus: 'pending', events: null },
          nodes: [],
        })
      );
      expect(result.current.isFlowDone).toBe(false);
    });
  });

  describe('completedNodeCount', () => {
    it('returns 0 when nodeStatuses is absent', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: { flowStatus: 'running', events: [] },
          nodes: [],
        })
      );
      expect(result.current.completedNodeCount).toBe(0);
    });

    it('counts only DONE-set statuses (case variants)', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            events: [],
            nodeStatuses: {
              a: 'Completed',
              b: 'success',
              c: 'Done',
              d: 'Executing',
              e: 'Failed',
            },
          },
          nodes: [],
        })
      );
      expect(result.current.completedNodeCount).toBe(3);
    });
  });

  describe('runningNodeId', () => {
    it('is empty when the flow is done', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'completed',
            currentNode: 'n1',
            events: [],
          },
          nodes: [],
        })
      );
      expect(result.current.runningNodeId).toBe('');
    });

    it('is empty when flow status is not running', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'idle',
            currentNode: 'n1',
            events: [],
          },
          nodes: [],
        })
      );
      expect(result.current.runningNodeId).toBe('');
    });

    it('uses currentNode when running', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'n1',
            events: [],
          },
          nodes: [],
        })
      );
      expect(result.current.runningNodeId).toBe('n1');
    });

    it('falls back to the latest node_started event when no currentNode', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: '',
            events: [
              { eventType: 'node_started', nodeId: 'older', timestamp: iso(FIXED_NOW - 5000) },
              { eventType: 'node_completed', nodeId: 'older', timestamp: iso(FIXED_NOW - 4000) },
              { eventType: 'node_started', nodeId: 'newest', timestamp: iso(FIXED_NOW - 1000) },
            ],
          },
          nodes: [],
        })
      );
      expect(result.current.runningNodeId).toBe('newest');
    });

    it('is empty when running but no currentNode and no node_started events', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: '',
            events: [{ eventType: 'node_completed', nodeId: 'x', timestamp: iso(FIXED_NOW) }],
          },
          nodes: [],
        })
      );
      expect(result.current.runningNodeId).toBe('');
    });
  });

  describe('runningNodeName', () => {
    it('is empty when there is no running node', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: { flowStatus: 'idle', events: [] },
          nodes: [],
        })
      );
      expect(result.current.runningNodeName).toBe('');
    });

    it('prefers the nodeName from a recent event', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'n1',
            events: [
              { eventType: 'node_started', nodeId: 'n1', nodeName: 'Fetch Data', timestamp: iso(FIXED_NOW) },
            ],
          },
          nodes: [{ id: 'n1', data: { label: 'Canvas Label' } }],
        })
      );
      expect(result.current.runningNodeName).toBe('Fetch Data');
    });

    it('falls back to the node canvas label when no event nodeName', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'n1',
            events: [{ eventType: 'node_started', nodeId: 'n1', timestamp: iso(FIXED_NOW) }],
          },
          nodes: [{ id: 'n1', data: { label: 'Canvas Label' } }],
        })
      );
      expect(result.current.runningNodeName).toBe('Canvas Label');
    });

    it('falls back to the running node id when neither event nor node label exist', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'n1',
            events: [{ eventType: 'node_started', nodeId: 'n1', timestamp: iso(FIXED_NOW) }],
          },
          nodes: [{ id: 'other', data: { label: 'Nope' } }],
        })
      );
      expect(result.current.runningNodeName).toBe('n1');
    });
  });

  describe('duration labels', () => {
    it('returns null labels when there are no events', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: { flowStatus: 'running', events: [] },
          nodes: [],
        })
      );
      expect(result.current.nodeDurationLabel).toBeNull();
      expect(result.current.totalDurationLabel).toBeNull();
    });

    it('formats seconds-only durations', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'n1',
            events: [
              { eventType: 'node_started', nodeId: 'n1', timestamp: iso(FIXED_NOW - 30_000) },
            ],
          },
          nodes: [],
        })
      );
      // now (FIXED_NOW) - start (FIXED_NOW - 30s) = 30s
      expect(result.current.nodeDurationLabel).toBe('30s');
      expect(result.current.totalDurationLabel).toBe('30s');
    });

    it('formats minutes + seconds durations', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'n1',
            events: [
              { eventType: 'node_started', nodeId: 'n1', timestamp: iso(FIXED_NOW - 95_000) },
            ],
          },
          nodes: [],
        })
      );
      // 95s -> 1m 35s
      expect(result.current.nodeDurationLabel).toBe('1m 35s');
      expect(result.current.totalDurationLabel).toBe('1m 35s');
    });

    it('freezes elapsed time using executionEndMs once the flow is done', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'completed',
            events: [
              { eventType: 'node_started', nodeId: 'n1', timestamp: iso(FIXED_NOW - 60_000) },
              { eventType: 'flow_completed', timestamp: iso(FIXED_NOW - 10_000) },
            ],
          },
          nodes: [],
        })
      );
      // executionEndMs = max timestamp = FIXED_NOW - 10s; start = FIXED_NOW - 60s
      // total = 50s (frozen, not the live 60s)
      expect(result.current.totalDurationLabel).toBe('50s');
    });

    it('nodeDurationLabel is null when there is no node_started for the running node', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'n1',
            events: [
              // only a generic event timestamp, no node_started for n1
              { eventType: 'node_progress', nodeId: 'n1', timestamp: iso(FIXED_NOW - 5000) },
            ],
          },
          nodes: [],
        })
      );
      expect(result.current.nodeDurationLabel).toBeNull();
      // total still derives from executionStartMs
      expect(result.current.totalDurationLabel).toBe('5s');
    });

    it('ignores events with unparseable timestamps when computing start time', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'n1',
            events: [
              { eventType: 'node_started', nodeId: 'n1', timestamp: 'not-a-date' },
              { eventType: 'node_started', nodeId: 'n1', timestamp: iso(FIXED_NOW - 20_000) },
            ],
          },
          nodes: [],
        })
      );
      // unparseable timestamp filtered out; valid one drives a 20s total
      expect(result.current.totalDurationLabel).toBe('20s');
    });
  });

  describe('live ticker', () => {
    it('advances total/node durations every second while running', () => {
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'n1',
            events: [
              { eventType: 'node_started', nodeId: 'n1', timestamp: iso(FIXED_NOW - 1000) },
            ],
          },
          nodes: [],
        })
      );

      // initial snap-forward already applied at FIXED_NOW -> 1s elapsed
      expect(result.current.totalDurationLabel).toBe('1s');

      // advancing fake timers also advances Date.now(), so the interval tick at
      // FIXED_NOW + 3000 captures the new wall clock.
      act(() => {
        vi.advanceTimersByTime(3000);
      });

      // start was FIXED_NOW - 1000, now is FIXED_NOW + 3000 -> 4s
      expect(result.current.totalDurationLabel).toBe('4s');
      expect(result.current.nodeDurationLabel).toBe('4s');
    });

    it('does not start the ticker when there are no events (no executionStartMs)', () => {
      const setIntervalSpy = vi.spyOn(window, 'setInterval');
      renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: { flowStatus: 'running', events: [] },
          nodes: [],
        })
      );
      expect(setIntervalSpy).not.toHaveBeenCalled();
      setIntervalSpy.mockRestore();
    });

    it('does not run the ticker once the flow is done', () => {
      const setIntervalSpy = vi.spyOn(window, 'setInterval');
      renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'completed',
            events: [{ eventType: 'node_started', nodeId: 'n1', timestamp: iso(FIXED_NOW - 1000) }],
          },
          nodes: [],
        })
      );
      expect(setIntervalSpy).not.toHaveBeenCalled();
      setIntervalSpy.mockRestore();
    });

    it('clears the interval on unmount', () => {
      const clearIntervalSpy = vi.spyOn(window, 'clearInterval');
      const { unmount } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'n1',
            events: [{ eventType: 'node_started', nodeId: 'n1', timestamp: iso(FIXED_NOW - 1000) }],
          },
          nodes: [],
        })
      );
      unmount();
      expect(clearIntervalSpy).toHaveBeenCalled();
      clearIntervalSpy.mockRestore();
    });
  });

  describe('human approval pause/resume', () => {
    const baseEvents = [
      { eventType: 'node_started', nodeId: 'approval', nodeName: 'Approve?', timestamp: iso(FIXED_NOW - 2000) },
    ];

    it('pauses the clock while approval is pending on the same node', () => {
      const setIntervalSpy = vi.spyOn(window, 'setInterval');
      const { result } = renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'approval',
            events: baseEvents,
          },
          nodes: [],
          awaitingApproval: { nodeId: 'approval', nodeType: 'human_approval' },
        })
      );

      // shouldPause is true -> effect returns before starting the interval
      expect(setIntervalSpy).not.toHaveBeenCalled();
      // labels still derive from initial timerState (snap of FIXED_NOW)
      expect(result.current.totalDurationLabel).toBe('2s');
      setIntervalSpy.mockRestore();
    });

    it('resumes ticking when a different node starts running, folding the pause time out of the total', () => {
      const initialEvents = [...baseEvents];
      const { result, rerender } = renderHook(
        ({ flowExecution, awaitingApproval }) =>
          useFlowExecutionStrip({ flowExecution, nodes: [], awaitingApproval }),
        {
          initialProps: {
            flowExecution: {
              flowStatus: 'running',
              currentNode: 'approval',
              events: initialEvents,
            },
            awaitingApproval: { nodeId: 'approval', nodeType: 'human_approval' },
          },
        }
      );

      // Paused: capture pause start at FIXED_NOW.
      expect(result.current.totalDurationLabel).toBe('2s');

      // Wait 10s of wall-clock while paused (advances Date.now()).
      act(() => {
        vi.advanceTimersByTime(10_000);
      });
      // Still frozen at 2s while paused.
      expect(result.current.totalDurationLabel).toBe('2s');

      // Approval cleared and a *different* node starts -> resume.
      act(() => {
        rerender({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'next',
            events: [
              ...initialEvents,
              { eventType: 'node_started', nodeId: 'next', timestamp: iso(FIXED_NOW + 10_000) },
            ],
          },
          awaitingApproval: null,
        });
      });

      // executionStartMs = FIXED_NOW - 2000, now = FIXED_NOW + 10000,
      // accumulatedPauseMs = 10000 (the paused span) -> total = 2s, not 12s.
      expect(result.current.totalDurationLabel).toBe('2s');

      // Continue ticking after resume.
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      // raw elapsed = 15s, minus 10s pause -> 5s
      expect(result.current.totalDurationLabel).toBe('5s');
    });

    it('treats a bare approvalNodeId (no nodeType) as approval pending', () => {
      const setIntervalSpy = vi.spyOn(window, 'setInterval');
      renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'approval',
            events: baseEvents,
          },
          nodes: [],
          awaitingApproval: { nodeId: 'approval' },
        })
      );
      expect(setIntervalSpy).not.toHaveBeenCalled();
      setIntervalSpy.mockRestore();
    });

    it('does not pause when approval pending but a different node already runs', () => {
      const setIntervalSpy = vi.spyOn(window, 'setInterval');
      renderHook(() =>
        useFlowExecutionStrip({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'next',
            events: [
              ...baseEvents,
              { eventType: 'node_started', nodeId: 'next', timestamp: iso(FIXED_NOW - 500) },
            ],
          },
          nodes: [],
          // approval still references the previous node but flow moved on
          awaitingApproval: { nodeId: 'approval', nodeType: 'human_approval' },
        })
      );
      // isRunningNextNode true -> shouldPause false -> ticker runs
      expect(setIntervalSpy).toHaveBeenCalled();
      setIntervalSpy.mockRestore();
    });
  });

  describe('new execution cycle', () => {
    it('discards stale accumulated pause when executionStartMs changes', () => {
      const { result, rerender } = renderHook(
        ({ flowExecution, awaitingApproval }) =>
          useFlowExecutionStrip({ flowExecution, nodes: [], awaitingApproval }),
        {
          initialProps: {
            flowExecution: {
              flowStatus: 'running',
              currentNode: 'approval',
              events: [
                { eventType: 'node_started', nodeId: 'approval', timestamp: iso(FIXED_NOW - 2000) },
              ],
            },
            awaitingApproval: { nodeId: 'approval', nodeType: 'human_approval' },
          },
        }
      );

      // pause begins at FIXED_NOW; advance fake clock 8s while paused.
      act(() => {
        vi.advanceTimersByTime(8000);
      });

      // resume same execution -> accumulate the 8s pause
      act(() => {
        rerender({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'next',
            events: [
              { eventType: 'node_started', nodeId: 'approval', timestamp: iso(FIXED_NOW - 2000) },
              { eventType: 'node_started', nodeId: 'next', timestamp: iso(FIXED_NOW + 8000) },
            ],
          },
          awaitingApproval: null,
        });
      });
      // raw 10s - 8s pause = 2s
      expect(result.current.totalDurationLabel).toBe('2s');

      // Advance the clock to FIXED_NOW + 20000, then a brand-new execution
      // starts (different start timestamp).
      const newStart = FIXED_NOW + 20_000;
      act(() => {
        vi.advanceTimersByTime(12_000); // clock now at FIXED_NOW + 20000
        rerender({
          flowExecution: {
            flowStatus: 'running',
            currentNode: 'm1',
            events: [
              { eventType: 'node_started', nodeId: 'm1', timestamp: iso(newStart - 3000) },
            ],
          },
          awaitingApproval: null,
        });
      });

      // Stale 8s pause must be discarded: total = now - newStart(-3s) - 0 = 3s.
      expect(result.current.totalDurationLabel).toBe('3s');
    });
  });
});
