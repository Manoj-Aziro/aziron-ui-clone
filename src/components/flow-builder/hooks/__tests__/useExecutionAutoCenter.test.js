import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useExecutionAutoCenter } from '../useExecutionAutoCenter';

const makeViewportRef = (width = 800, height = 600) => ({
  current: { clientWidth: width, clientHeight: height },
});

const makeArgs = (overrides = {}) => ({
  flowExecutionStatus: 'running',
  flowExecutionId: 'exec-1',
  reactFlowInstance: {
    getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 1 })),
    getNode: vi.fn(),
    setCenter: vi.fn(),
    fitView: vi.fn(),
  },
  runningNodeId: 'n1',
  nodes: [{ id: 'n1', position: { x: 5000, y: 5000 }, width: 220, height: 72 }],
  canvasViewportRef: makeViewportRef(),
  lastCenteredNodeIdRef: { current: null },
  autoCenterTimeoutRef: { current: null },
  ...overrides,
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe('useExecutionAutoCenter', () => {
  it('resets lastCenteredNodeIdRef when execution finishes', () => {
    const args = makeArgs({
      flowExecutionId: null,
      flowExecutionStatus: 'completed',
      runningNodeId: null,
      lastCenteredNodeIdRef: { current: 'old' },
    });
    renderHook(() => useExecutionAutoCenter(args));
    expect(args.lastCenteredNodeIdRef.current).toBeNull();
  });

  it('centers on the running node when nodes are off-screen', () => {
    const args = makeArgs();
    renderHook(() => useExecutionAutoCenter(args));
    expect(args.lastCenteredNodeIdRef.current).toBe('n1');
    vi.advanceTimersByTime(200);
    expect(args.reactFlowInstance.setCenter).toHaveBeenCalled();
  });

  it('falls back to fitView when setCenter is unavailable', () => {
    const args = makeArgs();
    args.reactFlowInstance.setCenter = undefined;
    renderHook(() => useExecutionAutoCenter(args));
    vi.advanceTimersByTime(200);
    expect(args.reactFlowInstance.fitView).toHaveBeenCalled();
  });

  it('does nothing without a running node', () => {
    const args = makeArgs({
      runningNodeId: null,
      flowExecutionId: null,
      flowExecutionStatus: 'idle',
    });
    renderHook(() => useExecutionAutoCenter(args));
    vi.advanceTimersByTime(200);
    expect(args.reactFlowInstance.setCenter).not.toHaveBeenCalled();
  });

  it('skips centering when all nodes are already visible', () => {
    const args = makeArgs({
      nodes: [{ id: 'n1', position: { x: 100, y: 100 }, width: 100, height: 50 }],
    });
    renderHook(() => useExecutionAutoCenter(args));
    vi.advanceTimersByTime(200);
    expect(args.reactFlowInstance.setCenter).not.toHaveBeenCalled();
  });

  it('skips re-centering the same node twice', () => {
    const args = makeArgs({
      flowExecutionId: null,
      flowExecutionStatus: 'idle',
      lastCenteredNodeIdRef: { current: 'n1' },
    });
    renderHook(() => useExecutionAutoCenter(args));
    vi.advanceTimersByTime(200);
    expect(args.reactFlowInstance.setCenter).not.toHaveBeenCalled();
  });

  it('does nothing when node has no position', () => {
    const args = makeArgs({ nodes: [{ id: 'n1' }] });
    args.reactFlowInstance.getNode = vi.fn(() => undefined);
    renderHook(() => useExecutionAutoCenter(args));
    vi.advanceTimersByTime(200);
    expect(args.reactFlowInstance.setCenter).not.toHaveBeenCalled();
  });

  it('returns false from visibility check when viewport zoom is invalid', () => {
    const args = makeArgs({
      reactFlowInstance: {
        getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 0 })),
        getNode: vi.fn(() => ({ position: { x: 5000, y: 5000 } })),
        setCenter: vi.fn(),
        fitView: vi.fn(),
      },
    });
    renderHook(() => useExecutionAutoCenter(args));
    vi.advanceTimersByTime(200);
    expect(args.reactFlowInstance.setCenter).toHaveBeenCalled();
  });
});
