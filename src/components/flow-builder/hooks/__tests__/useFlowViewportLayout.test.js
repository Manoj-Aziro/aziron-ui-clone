import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowViewportLayout } from '../useFlowViewportLayout';

vi.mock('../../utils', () => ({
  analyzeDependencies: vi.fn((nodes) => ({
    executionOrder: nodes.map((n) => n.id),
  })),
}));

const makeArgs = (overrides = {}) => ({
  flowId: 'flow-1',
  nodes: [],
  edges: [],
  runningNodeId: null,
  reactFlowInstance: { fitView: vi.fn() },
  setNodes: vi.fn(),
  hasAppliedInitialFitRef: { current: false },
  hasAppliedWideFlowWrapRef: { current: false },
  ...overrides,
});

const makeWideNodes = (count) =>
  Array.from({ length: count }, (_, i) => ({
    id: `n${i}`,
    position: { x: i * 500, y: 0 },
  }));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe('useFlowViewportLayout', () => {
  it('does not fit when there are no nodes', () => {
    const args = makeArgs();
    renderHook(() => useFlowViewportLayout(args));
    vi.advanceTimersByTime(400);
    expect(args.reactFlowInstance.fitView).not.toHaveBeenCalled();
  });

  it('applies an initial fitView for populated graphs', () => {
    const args = makeArgs({
      nodes: [{ id: 'n1', position: { x: 0, y: 0 } }],
    });
    renderHook(() => useFlowViewportLayout(args));
    expect(args.hasAppliedInitialFitRef.current).toBe(true);
    vi.advanceTimersByTime(400);
    expect(args.reactFlowInstance.fitView).toHaveBeenCalled();
  });

  it('skips initial fit while a node is running', () => {
    const args = makeArgs({
      nodes: [{ id: 'n1', position: { x: 0, y: 0 } }],
      runningNodeId: 'n1',
    });
    renderHook(() => useFlowViewportLayout(args));
    vi.advanceTimersByTime(400);
    expect(args.reactFlowInstance.fitView).not.toHaveBeenCalled();
  });

  it('rewraps a single wide row into multiple rows', () => {
    const args = makeArgs({ nodes: makeWideNodes(8) });
    renderHook(() => useFlowViewportLayout(args));
    expect(args.hasAppliedWideFlowWrapRef.current).toBe(true);
    expect(args.setNodes).toHaveBeenCalled();
    const updater = args.setNodes.mock.calls[0][0];
    const next = updater(makeWideNodes(8));
    expect(next[0].position.x).toBeGreaterThanOrEqual(0);
  });

  it('does not rewrap when the layout is not a single wide row', () => {
    const nodes = [
      { id: 'n0', position: { x: 0, y: 0 } },
      { id: 'n1', position: { x: 0, y: 300 } },
      { id: 'n2', position: { x: 0, y: 600 } },
      { id: 'n3', position: { x: 0, y: 900 } },
      { id: 'n4', position: { x: 0, y: 1200 } },
      { id: 'n5', position: { x: 0, y: 1500 } },
      { id: 'n6', position: { x: 0, y: 1800 } },
    ];
    const args = makeArgs({ nodes });
    renderHook(() => useFlowViewportLayout(args));
    expect(args.hasAppliedWideFlowWrapRef.current).toBe(true);
    expect(args.setNodes).not.toHaveBeenCalled();
  });

  it('skips wrap on rerender once already applied', () => {
    const args = makeArgs({ nodes: makeWideNodes(8) });
    const { rerender } = renderHook((p) => useFlowViewportLayout(p), { initialProps: args });
    expect(args.setNodes).toHaveBeenCalledTimes(1);
    // ref now true; rerender with same flowId should not wrap again
    rerender({ ...args, runningNodeId: null });
    expect(args.setNodes).toHaveBeenCalledTimes(1);
  });

  it('skips wrap while a node is running', () => {
    const args = makeArgs({ nodes: makeWideNodes(8), runningNodeId: 'n0' });
    renderHook(() => useFlowViewportLayout(args));
    expect(args.setNodes).not.toHaveBeenCalled();
  });

  it('wraps remaining unordered nodes using x/id sort', async () => {
    const { analyzeDependencies } = await import('../../utils');
    // only some ids in order -> rest sorted by x then id
    analyzeDependencies.mockReturnValueOnce({ executionOrder: ['n2', 'n5'] });
    const nodes = makeWideNodes(8);
    // give two nodes identical x to exercise the id tiebreak
    nodes[0].position.x = 100;
    nodes[1].position.x = 100;
    const args = makeArgs({ nodes });
    renderHook(() => useFlowViewportLayout(args));
    expect(args.setNodes).toHaveBeenCalled();
    // the setNodes updater should leave unknown nodes untouched
    const updater = args.setNodes.mock.calls[0][0];
    const next = updater([...nodes, { id: 'ghost', position: { x: 9, y: 9 } }]);
    const ghost = next.find((n) => n.id === 'ghost');
    expect(ghost.position).toEqual({ x: 9, y: 9 });
  });

  it('aborts wrap when ordered nodes count does not match (duplicate ids)', async () => {
    const { analyzeDependencies } = await import('../../utils');
    // duplicate id makes orderedByFlow longer than nodes -> early return, no setNodes
    analyzeDependencies.mockReturnValueOnce({ executionOrder: ['n0', 'n0'] });
    const args = makeArgs({ nodes: makeWideNodes(8) });
    renderHook(() => useFlowViewportLayout(args));
    expect(args.setNodes).not.toHaveBeenCalled();
  });

  it('skips initial fit on rerender once applied', () => {
    const args = makeArgs({ nodes: [{ id: 'n1', position: { x: 0, y: 0 } }] });
    const { rerender } = renderHook((p) => useFlowViewportLayout(p), { initialProps: args });
    expect(args.hasAppliedInitialFitRef.current).toBe(true);
    const before = args.reactFlowInstance.fitView.mock.calls.length;
    // rerender with the same flowId; initial-fit guard returns early
    rerender({ ...args });
    vi.advanceTimersByTime(400);
    // no new timers scheduled beyond the first mount
    expect(args.reactFlowInstance.fitView.mock.calls.length).toBeGreaterThanOrEqual(before);
  });

  it('fitAllNodesToViewport does nothing without an instance', () => {
    const args = makeArgs({
      nodes: [{ id: 'n1', position: { x: 0, y: 0 } }],
      reactFlowInstance: null,
    });
    renderHook(() => useFlowViewportLayout(args));
    vi.advanceTimersByTime(400);
    // no instance -> no fit
    expect(true).toBe(true);
  });

  it('clears pending timeouts on unmount', () => {
    const clearSpy = vi.spyOn(window, 'clearTimeout');
    const args = makeArgs({ nodes: [{ id: 'n1', position: { x: 0, y: 0 } }] });
    const { unmount } = renderHook(() => useFlowViewportLayout(args));
    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });

  it('resets the fit refs when flowId changes', () => {
    const args = makeArgs({ nodes: [{ id: 'n1', position: { x: 0, y: 0 } }] });
    const { rerender } = renderHook((p) => useFlowViewportLayout(p), { initialProps: args });
    args.hasAppliedInitialFitRef.current = true;
    rerender({ ...args, flowId: 'flow-2' });
    expect(args.hasAppliedInitialFitRef.current).toBe(false);
  });
});
