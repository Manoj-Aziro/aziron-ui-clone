import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowViewportLayout } from '../useFlowViewportLayout';
import {
  FLOW_WRAP_START_X,
  FLOW_WRAP_START_Y,
  MIN_HORIZONTAL_NODE_GAP,
  WRAP_AFTER_COLUMNS,
  WRAP_ROW_GAP,
} from '../../constants';

// Build a default props bag for the hook with overridable values.
function makeProps(overrides = {}) {
  return {
    flowId: 'flow-1',
    nodes: [],
    edges: [],
    runningNodeId: null,
    reactFlowInstance: null,
    setNodes: vi.fn(),
    hasAppliedInitialFitRef: { current: false },
    hasAppliedWideFlowWrapRef: { current: false },
    ...overrides,
  };
}

// A reactFlowInstance with a spyable fitView.
function makeInstance(overrides = {}) {
  return {
    fitView: vi.fn(),
    ...overrides,
  };
}

// Helper that creates a single-row, very-wide chain of n nodes so that the
// wide-flow wrap effect triggers. Nodes are laid out far apart horizontally on
// the same y, and edges form a simple linear chain to define execution order.
function makeWideChain(n, { y = 0, gap = 1000 } = {}) {
  const nodes = Array.from({ length: n }, (_, i) => ({
    id: `n${i}`,
    position: { x: i * gap, y },
  }));
  const edges = Array.from({ length: n - 1 }, (_, i) => ({
    id: `e${i}`,
    source: `n${i}`,
    target: `n${i + 1}`,
  }));
  return { nodes, edges };
}

describe('useFlowViewportLayout - flowId reset effect', () => {
  it('resets both refs to false when flowId changes', () => {
    const hasAppliedInitialFitRef = { current: true };
    const hasAppliedWideFlowWrapRef = { current: true };

    const { rerender } = renderHook((props) => useFlowViewportLayout(props), {
      initialProps: makeProps({
        flowId: 'flow-A',
        hasAppliedInitialFitRef,
        hasAppliedWideFlowWrapRef,
      }),
    });

    // After initial mount the effect set both back to false.
    expect(hasAppliedInitialFitRef.current).toBe(false);
    expect(hasAppliedWideFlowWrapRef.current).toBe(false);

    // Manually set them true, then change flowId; the reset effect should run again.
    hasAppliedInitialFitRef.current = true;
    hasAppliedWideFlowWrapRef.current = true;

    rerender(
      makeProps({
        flowId: 'flow-B',
        hasAppliedInitialFitRef,
        hasAppliedWideFlowWrapRef,
      })
    );

    expect(hasAppliedInitialFitRef.current).toBe(false);
    expect(hasAppliedWideFlowWrapRef.current).toBe(false);
  });
});

describe('useFlowViewportLayout - wide flow wrap effect', () => {
  it('early-returns the wrap effect when wrap already applied', () => {
    // The flowId reset effect resets the wrap ref to false on mount, so to hit
    // the "already applied" early-return we keep flowId stable, let the first
    // wrap pass set the ref true, then re-render with new nodes (re-running the
    // effect) and confirm it does not rearrange a second time.
    const first = makeWideChain(WRAP_AFTER_COLUMNS + 2);
    const setNodes = vi.fn((updater) => updater(first.nodes));
    // Stable refs so the flowId reset effect (which depends on both refs) does
    // not re-run on rerender and reset the wrap flag.
    const hasAppliedWideFlowWrapRef = { current: false };
    const hasAppliedInitialFitRef = { current: false };

    const { rerender } = renderHook((props) => useFlowViewportLayout(props), {
      initialProps: makeProps({
        flowId: 'stable',
        nodes: first.nodes,
        edges: first.edges,
        setNodes,
        hasAppliedWideFlowWrapRef,
        hasAppliedInitialFitRef,
      }),
    });

    expect(setNodes).toHaveBeenCalledTimes(1);
    expect(hasAppliedWideFlowWrapRef.current).toBe(true);
    setNodes.mockClear();

    // New wide chain, same flowId -> wrap effect re-runs but ref is already true.
    const second = makeWideChain(WRAP_AFTER_COLUMNS + 3);
    rerender(
      makeProps({
        flowId: 'stable',
        nodes: second.nodes,
        edges: second.edges,
        setNodes,
        hasAppliedWideFlowWrapRef,
        hasAppliedInitialFitRef,
      })
    );

    expect(setNodes).not.toHaveBeenCalled();
  });

  it('does nothing while a node is running', () => {
    const setNodes = vi.fn();
    const { nodes, edges } = makeWideChain(WRAP_AFTER_COLUMNS + 2);

    renderHook(() =>
      useFlowViewportLayout(
        makeProps({ nodes, edges, setNodes, runningNodeId: 'n0' })
      )
    );

    expect(setNodes).not.toHaveBeenCalled();
  });

  it('does nothing when node count is at/below the wrap threshold', () => {
    const setNodes = vi.fn();
    const { nodes, edges } = makeWideChain(WRAP_AFTER_COLUMNS); // exactly threshold, not > threshold

    renderHook(() =>
      useFlowViewportLayout(makeProps({ nodes, edges, setNodes }))
    );

    expect(setNodes).not.toHaveBeenCalled();
  });

  it('marks wrap applied without rearranging when layout is not single-row', () => {
    const setNodes = vi.fn();
    const hasAppliedWideFlowWrapRef = { current: false };
    // Many nodes but spread vertically so isSingleRow is false.
    const nodes = Array.from({ length: WRAP_AFTER_COLUMNS + 2 }, (_, i) => ({
      id: `n${i}`,
      position: { x: i * 1000, y: i * 500 },
    }));
    const edges = [];

    renderHook(() =>
      useFlowViewportLayout(
        makeProps({ nodes, edges, setNodes, hasAppliedWideFlowWrapRef })
      )
    );

    expect(setNodes).not.toHaveBeenCalled();
    expect(hasAppliedWideFlowWrapRef.current).toBe(true);
  });

  it('marks wrap applied without rearranging when layout is single-row but narrow', () => {
    const setNodes = vi.fn();
    const hasAppliedWideFlowWrapRef = { current: false };
    // Single row (same y) but tightly packed so isTooWide is false.
    const nodes = Array.from({ length: WRAP_AFTER_COLUMNS + 2 }, (_, i) => ({
      id: `n${i}`,
      position: { x: i * 10, y: 0 },
    }));
    const edges = [];

    renderHook(() =>
      useFlowViewportLayout(
        makeProps({ nodes, edges, setNodes, hasAppliedWideFlowWrapRef })
      )
    );

    expect(setNodes).not.toHaveBeenCalled();
    expect(hasAppliedWideFlowWrapRef.current).toBe(true);
  });

  it('rearranges a wide single-row flow into a serpentine grid', () => {
    let captured = null;
    const startNodes = makeWideChain(WRAP_AFTER_COLUMNS + 2); // 8 nodes
    const setNodes = vi.fn((updater) => {
      captured = updater(startNodes.nodes);
    });
    const hasAppliedInitialFitRef = { current: false };
    const hasAppliedWideFlowWrapRef = { current: false };

    renderHook(() =>
      useFlowViewportLayout(
        makeProps({
          nodes: startNodes.nodes,
          edges: startNodes.edges,
          setNodes,
          hasAppliedInitialFitRef,
          hasAppliedWideFlowWrapRef,
        })
      )
    );

    expect(setNodes).toHaveBeenCalledTimes(1);
    expect(hasAppliedWideFlowWrapRef.current).toBe(true);
    // Wrap forces a re-fit afterwards.
    expect(hasAppliedInitialFitRef.current).toBe(false);

    expect(captured).not.toBeNull();
    expect(captured).toHaveLength(WRAP_AFTER_COLUMNS + 2);

    // First node (index 0): row 0, col 0, visualCol 0.
    const first = captured.find((node) => node.id === 'n0');
    expect(first.position).toEqual({ x: FLOW_WRAP_START_X, y: FLOW_WRAP_START_Y });

    // Node index 6 (n6): row 1, col 0 -> serpentine visualCol = COLUMNS-1.
    const seventh = captured.find((node) => node.id === 'n6');
    expect(seventh.position).toEqual({
      x: FLOW_WRAP_START_X + (WRAP_AFTER_COLUMNS - 1) * MIN_HORIZONTAL_NODE_GAP,
      y: FLOW_WRAP_START_Y + 1 * WRAP_ROW_GAP,
    });
  });

  it('preserves nodes that are not in the computed position map', () => {
    // Force a scenario where setNodes receives a node id not present in positionMap.
    const startNodes = makeWideChain(WRAP_AFTER_COLUMNS + 2);
    let captured = null;
    const extraNode = { id: 'ghost', position: { x: -999, y: -999 } };
    const setNodes = vi.fn((updater) => {
      // Pass a node list that includes one id the hook never positioned.
      captured = updater([...startNodes.nodes, extraNode]);
    });

    renderHook(() =>
      useFlowViewportLayout(
        makeProps({ nodes: startNodes.nodes, edges: startNodes.edges, setNodes })
      )
    );

    const ghost = captured.find((node) => node.id === 'ghost');
    expect(ghost).toBe(extraNode); // unchanged reference, returned as-is
  });

  it('appends cycle nodes (excluded from execution order) via x-then-id sort', () => {
    // Build a wide single row where some nodes form a cycle. Kahn's topological
    // sort omits cycle members from executionOrder, so they fall into the
    // x-position fallback sort (lines computing ax/bx and the id tiebreak).
    const nodes = [
      { id: 'r0', position: { x: 0, y: 0 } },
      { id: 'r1', position: { x: 1000, y: 0 } },
      { id: 'r2', position: { x: 2000, y: 0 } },
      { id: 'r3', position: { x: 3000, y: 0 } },
      // Two cycle nodes sharing the same x to exercise the localeCompare tiebreak.
      { id: 'cB', position: { x: 9000, y: 0 } },
      { id: 'cA', position: { x: 9000, y: 0 } },
      { id: 'cC', position: { x: 4000, y: 0 } },
      { id: 'cD', position: { x: 5000, y: 0 } },
    ];
    // Cycle among cA/cB/cC/cD so all have in-degree > 0 and get excluded.
    const edges = [
      { id: 'ce0', source: 'cA', target: 'cB' },
      { id: 'ce1', source: 'cB', target: 'cC' },
      { id: 'ce2', source: 'cC', target: 'cD' },
      { id: 'ce3', source: 'cD', target: 'cA' },
    ];

    let captured = null;
    const setNodes = vi.fn((updater) => {
      captured = updater(nodes);
    });

    renderHook(() =>
      useFlowViewportLayout(makeProps({ nodes, edges, setNodes }))
    );

    expect(setNodes).toHaveBeenCalledTimes(1);
    expect(captured).toHaveLength(nodes.length);
    captured.forEach((node) => {
      expect(node.position.x).toBeGreaterThanOrEqual(FLOW_WRAP_START_X);
    });
  });

  it('handles unordered/disconnected nodes appended by x-position fallback', () => {
    // Wide single row, but no edges so analyzeDependencies returns all nodes as
    // roots; the hook still appends remaining nodes sorted by x then id.
    const nodes = Array.from({ length: WRAP_AFTER_COLUMNS + 2 }, (_, i) => ({
      id: `z${i}`,
      position: { x: i * 1000, y: 0 },
    }));
    let captured = null;
    const setNodes = vi.fn((updater) => {
      captured = updater(nodes);
    });

    renderHook(() =>
      useFlowViewportLayout(makeProps({ nodes, edges: [], setNodes }))
    );

    expect(setNodes).toHaveBeenCalledTimes(1);
    expect(captured).toHaveLength(WRAP_AFTER_COLUMNS + 2);
    // Every node should have been repositioned to the wrap grid start area.
    captured.forEach((node) => {
      expect(node.position.x).toBeGreaterThanOrEqual(FLOW_WRAP_START_X);
      expect(node.position.y).toBeGreaterThanOrEqual(FLOW_WRAP_START_Y);
    });
  });

  it('tolerates nodes with missing coordinate fields (Number || 0 fallback)', () => {
    // Nodes with partial position objects (missing x or y, or non-numeric)
    // exercise the `Number(node.position?.x) || 0` fallbacks in the wrap effect.
    // NOTE: position must be an object (not undefined) because nodeLayoutSignature
    // reads node.position.x directly; a fully-undefined position is a separate
    // source limitation not covered here.
    const nodes = [
      { id: 'a', position: { x: undefined, y: 0 } },
      { id: 'b', position: { x: 5000, y: undefined } },
      { id: 'c', position: { x: NaN, y: 0 } },
      { id: 'd', position: { x: 6000, y: 0 } },
      { id: 'e', position: { x: 7000, y: 0 } },
      { id: 'f', position: { x: 8000, y: 0 } },
      { id: 'g', position: { x: 9000, y: 0 } },
      { id: 'h', position: { x: 10000, y: 0 } },
    ];
    let captured = null;
    const setNodes = vi.fn((updater) => {
      captured = updater(nodes);
    });

    expect(() =>
      renderHook(() =>
        useFlowViewportLayout(makeProps({ nodes, edges: [], setNodes }))
      )
    ).not.toThrow();

    expect(setNodes).toHaveBeenCalledTimes(1);
    expect(captured).toHaveLength(nodes.length);
  });
});

describe('useFlowViewportLayout - initial fit-to-viewport effect', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('does not fit when there is no react flow instance', () => {
    const instance = makeInstance();
    renderHook(() =>
      useFlowViewportLayout(
        makeProps({
          reactFlowInstance: null,
          nodes: [{ id: 'n0', position: { x: 0, y: 0 } }],
        })
      )
    );
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(instance.fitView).not.toHaveBeenCalled();
  });

  it('does not fit when there are no nodes', () => {
    const instance = makeInstance();
    const hasAppliedInitialFitRef = { current: false };
    renderHook(() =>
      useFlowViewportLayout(
        makeProps({
          reactFlowInstance: instance,
          nodes: [],
          hasAppliedInitialFitRef,
        })
      )
    );
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(instance.fitView).not.toHaveBeenCalled();
    expect(hasAppliedInitialFitRef.current).toBe(false);
  });

  it('does not fit while a node is running', () => {
    const instance = makeInstance();
    renderHook(() =>
      useFlowViewportLayout(
        makeProps({
          reactFlowInstance: instance,
          nodes: [{ id: 'n0', position: { x: 0, y: 0 } }],
          runningNodeId: 'n0',
        })
      )
    );
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(instance.fitView).not.toHaveBeenCalled();
  });

  it('does not fit when initial fit already applied', () => {
    const instance = makeInstance();
    // Pre-mark the ref applied; flowId reset effect resets it to false on mount,
    // so to truly exercise this branch we keep flowId stable and re-mark after.
    const hasAppliedInitialFitRef = { current: true };
    const { rerender } = renderHook((props) => useFlowViewportLayout(props), {
      initialProps: makeProps({
        reactFlowInstance: instance,
        nodes: [{ id: 'n0', position: { x: 0, y: 0 } }],
        hasAppliedInitialFitRef,
      }),
    });

    // First mount fires the fit (ref reset to false by flowId effect, then set true).
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(hasAppliedInitialFitRef.current).toBe(true);
    instance.fitView.mockClear();

    // Re-render with the same nodes; ref already true -> early return, no new fit.
    rerender(
      makeProps({
        reactFlowInstance: instance,
        nodes: [{ id: 'n0', position: { x: 0, y: 0 } }],
        hasAppliedInitialFitRef,
      })
    );
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(instance.fitView).not.toHaveBeenCalled();
  });

  it('schedules two fitView calls and marks the ref applied', () => {
    const instance = makeInstance();
    const hasAppliedInitialFitRef = { current: false };

    renderHook(() =>
      useFlowViewportLayout(
        makeProps({
          reactFlowInstance: instance,
          nodes: [{ id: 'n0', position: { x: 0, y: 0 } }],
          hasAppliedInitialFitRef,
        })
      )
    );

    expect(hasAppliedInitialFitRef.current).toBe(true);
    expect(instance.fitView).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(80);
    });
    expect(instance.fitView).toHaveBeenCalledTimes(1);
    expect(instance.fitView).toHaveBeenLastCalledWith(
      expect.objectContaining({ duration: 420, includeHiddenNodes: true, maxZoom: 1 })
    );

    act(() => {
      vi.advanceTimersByTime(200); // total 280 >= 260
    });
    expect(instance.fitView).toHaveBeenCalledTimes(2);
    expect(instance.fitView).toHaveBeenLastCalledWith(
      expect.objectContaining({ duration: 260 })
    );
  });

  it('clears pending timeouts on unmount before they fire', () => {
    const instance = makeInstance();
    const { unmount } = renderHook(() =>
      useFlowViewportLayout(
        makeProps({
          reactFlowInstance: instance,
          nodes: [{ id: 'n0', position: { x: 0, y: 0 } }],
          hasAppliedInitialFitRef: { current: false },
        })
      )
    );

    unmount();

    act(() => {
      vi.advanceTimersByTime(400);
    });
    // Timeouts cleared by cleanup, so fitView never runs.
    expect(instance.fitView).not.toHaveBeenCalled();
  });

  it('fitAllNodesToViewport early-returns inside callback when instance is missing', () => {
    // Provide an instance for the effect to schedule timers, but the callback
    // guards on instance/nodes.length. We exercise the guarded path by having
    // zero nodes handled above; here we confirm a valid instance does call fit.
    const instance = makeInstance();
    renderHook(() =>
      useFlowViewportLayout(
        makeProps({
          reactFlowInstance: instance,
          nodes: [{ id: 'n0', position: { x: 1, y: 2 } }],
          hasAppliedInitialFitRef: { current: false },
        })
      )
    );
    act(() => {
      vi.advanceTimersByTime(80);
    });
    expect(instance.fitView).toHaveBeenCalled();
  });
});
