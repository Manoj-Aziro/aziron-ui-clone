import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useExecutionAutoCenter } from '../useExecutionAutoCenter';

// Build a default set of refs + props for the hook.
function makeProps(overrides = {}) {
  return {
    flowExecutionStatus: 'running',
    flowExecutionId: null,
    reactFlowInstance: null,
    runningNodeId: null,
    nodes: [],
    canvasViewportRef: { current: null },
    lastCenteredNodeIdRef: { current: null },
    autoCenterTimeoutRef: { current: null },
    ...overrides,
  };
}

// A canvas viewport element with reasonable dimensions.
function makeCanvas(clientWidth = 1000, clientHeight = 800) {
  return { current: { clientWidth, clientHeight } };
}

// A reactFlowInstance with overridable methods.
function makeInstance(overrides = {}) {
  return {
    getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 1 })),
    getNode: vi.fn(() => undefined),
    setCenter: vi.fn(),
    fitView: vi.fn(),
    ...overrides,
  };
}

describe('useExecutionAutoCenter - reset effect (lastCenteredNodeIdRef)', () => {
  it('resets lastCenteredNodeIdRef when flowExecutionId is set', () => {
    const lastCenteredNodeIdRef = { current: 'node-1' };
    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          flowExecutionId: 'exec-123',
          lastCenteredNodeIdRef,
          flowExecutionStatus: 'running',
        })
      )
    );
    expect(lastCenteredNodeIdRef.current).toBeNull();
  });

  it.each(['completed', 'failed', 'error', 'cancelled'])(
    'resets lastCenteredNodeIdRef when flowExecutionStatus is %s (finished)',
    (status) => {
      const lastCenteredNodeIdRef = { current: 'node-A' };
      renderHook(() =>
        useExecutionAutoCenter(
          makeProps({ flowExecutionId: null, flowExecutionStatus: status, lastCenteredNodeIdRef })
        )
      );
      expect(lastCenteredNodeIdRef.current).toBeNull();
    }
  );

  it('does NOT reset lastCenteredNodeIdRef when not finished and no execution id', () => {
    const lastCenteredNodeIdRef = { current: 'node-keep' };
    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          flowExecutionId: null,
          flowExecutionStatus: 'running',
          lastCenteredNodeIdRef,
        })
      )
    );
    expect(lastCenteredNodeIdRef.current).toBe('node-keep');
  });
});

describe('useExecutionAutoCenter - centering effect early returns', () => {
  it('returns early when no reactFlowInstance', () => {
    const autoCenterTimeoutRef = { current: null };
    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: null,
          runningNodeId: 'node-1',
          autoCenterTimeoutRef,
        })
      )
    );
    expect(autoCenterTimeoutRef.current).toBeNull();
  });

  it('returns early when no runningNodeId', () => {
    const instance = makeInstance();
    const autoCenterTimeoutRef = { current: null };
    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: null,
          autoCenterTimeoutRef,
        })
      )
    );
    expect(autoCenterTimeoutRef.current).toBeNull();
    expect(instance.setCenter).not.toHaveBeenCalled();
  });
});

describe('useExecutionAutoCenter - areAllNodesVisibleInCanvas via centering effect', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('does NOT center when all nodes are already visible in canvas', () => {
    // Node sits well within a 1000x800 canvas at zoom 1, offset 0.
    const nodes = [{ id: 'node-1', position: { x: 100, y: 100 }, width: 200, height: 60 }];
    const instance = makeInstance();
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes,
          canvasViewportRef: makeCanvas(1000, 800),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    // Since all nodes are visible, the effect returns before setting a timeout
    // and before touching lastCenteredNodeIdRef.
    expect(autoCenterTimeoutRef.current).toBeNull();
    expect(lastCenteredNodeIdRef.current).toBeNull();
    expect(instance.setCenter).not.toHaveBeenCalled();
  });

  it('centers (not visible) when nodes overflow the canvas - empty viewport ref makes visible-check false', () => {
    // canvasViewportRef.current null => areAllNodesVisibleInCanvas returns false,
    // so the effect proceeds to schedule centering.
    const nodes = [{ id: 'node-1', position: { x: 100, y: 100 }, width: 200, height: 60 }];
    const instance = makeInstance();
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes,
          canvasViewportRef: { current: null },
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    // visible-check false -> proceeds; marks lastCentered + schedules timeout.
    expect(lastCenteredNodeIdRef.current).toBe('node-1');
    expect(autoCenterTimeoutRef.current).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(instance.setCenter).toHaveBeenCalledTimes(1);
  });

  it('treats missing/invalid viewport zoom as not visible (proceeds to center)', () => {
    const nodes = [{ id: 'node-1', position: { x: 100, y: 100 }, width: 200, height: 60 }];
    // zoom 0 -> invalid -> areAllNodesVisibleInCanvas false
    const instance = makeInstance({ getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 0 })) });
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes,
          canvasViewportRef: makeCanvas(1000, 800),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    expect(lastCenteredNodeIdRef.current).toBe('node-1');
    expect(autoCenterTimeoutRef.current).not.toBeNull();
  });

  it('treats zero canvas dimensions as not visible (proceeds to center)', () => {
    const nodes = [{ id: 'node-1', position: { x: 100, y: 100 }, width: 200, height: 60 }];
    const instance = makeInstance();
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes,
          canvasViewportRef: makeCanvas(0, 0),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    expect(lastCenteredNodeIdRef.current).toBe('node-1');
    expect(autoCenterTimeoutRef.current).not.toBeNull();
  });

  it('treats nodes positioned off-screen (overflow margin) as not visible', () => {
    // Node far outside canvas -> maxScreenX > canvasWidth-margin -> not visible.
    const nodes = [{ id: 'node-1', position: { x: 5000, y: 5000 }, width: 200, height: 60 }];
    const instance = makeInstance();
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes,
          canvasViewportRef: makeCanvas(1000, 800),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    expect(lastCenteredNodeIdRef.current).toBe('node-1');
    expect(autoCenterTimeoutRef.current).not.toBeNull();
  });

  it('uses measured width/height and Number fallback for missing positions', () => {
    // node.position missing x/y => Number(undefined)||0 => 0; uses measured dims.
    const nodes = [
      { id: 'node-1', position: {}, measured: { width: 300, height: 100 } },
      { id: 'node-2' }, // no position at all -> 0,0 and default 220x72
    ];
    const instance = makeInstance();
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes,
          canvasViewportRef: makeCanvas(1000, 800),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    // Nodes near origin (x=0) => left = 0 < margin(14) => not visible => proceeds.
    expect(lastCenteredNodeIdRef.current).toBe('node-1');
    expect(autoCenterTimeoutRef.current).not.toBeNull();
  });
});

describe('useExecutionAutoCenter - centering effect actions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('returns early when lastCenteredNodeIdRef already equals runningNodeId', () => {
    const nodes = [{ id: 'node-1', position: { x: 5000, y: 5000 }, width: 200, height: 60 }];
    const instance = makeInstance();
    const lastCenteredNodeIdRef = { current: 'node-1' };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes,
          canvasViewportRef: makeCanvas(1000, 800),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    // Already centered for this node -> no timeout scheduled.
    expect(autoCenterTimeoutRef.current).toBeNull();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(instance.setCenter).not.toHaveBeenCalled();
  });

  it('returns early when target node cannot be found (no position)', () => {
    // runningNodeId not in nodes and getNode returns undefined.
    const nodes = [{ id: 'other', position: { x: 5000, y: 5000 }, width: 200, height: 60 }];
    const instance = makeInstance({ getNode: vi.fn(() => undefined) });
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'missing-node',
          nodes,
          canvasViewportRef: makeCanvas(1000, 800),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    // Marks lastCentered, but bails before scheduling timeout since node missing.
    expect(lastCenteredNodeIdRef.current).toBe('missing-node');
    expect(autoCenterTimeoutRef.current).toBeNull();
    expect(instance.setCenter).not.toHaveBeenCalled();
  });

  it('uses getNode result when available and calls setCenter with computed center', () => {
    const foundNode = {
      id: 'node-1',
      position: { x: 5000, y: 4000 },
      measured: { width: 200, height: 80 },
    };
    const instance = makeInstance({
      getNode: vi.fn(() => foundNode),
      getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 2 })),
    });
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes: [],
          canvasViewportRef: makeCanvas(1000, 800),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    expect(autoCenterTimeoutRef.current).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(120);
    });

    // centerX = 5000 + 200/2 = 5100 ; centerY = 4000 + 80/2 = 4040 ; zoom = 2
    expect(instance.setCenter).toHaveBeenCalledWith(5100, 4040, {
      duration: 520,
      zoom: 2,
    });
    expect(instance.fitView).not.toHaveBeenCalled();
  });

  it('falls back to fitView when setCenter is not a function', () => {
    const node = { id: 'node-1', position: { x: 5000, y: 5000 } }; // default dims 220x72
    const instance = {
      getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 1.5 })),
      getNode: vi.fn(() => node),
      setCenter: undefined, // not a function -> fallback path
      fitView: vi.fn(),
    };
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes: [node],
          canvasViewportRef: makeCanvas(1000, 800),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    act(() => {
      vi.advanceTimersByTime(120);
    });

    expect(instance.fitView).toHaveBeenCalledWith({
      nodes: [node],
      padding: 0.4,
      duration: 520,
      includeHiddenNodes: true,
      minZoom: 1.5,
      maxZoom: 1.5,
    });
  });

  it('uses default zoom of 1 when getViewport returns no zoom in fallback', () => {
    const node = { id: 'node-1', position: { x: 5000, y: 5000 } };
    const instance = {
      // getViewport returns undefined -> currentZoom defaults to 1
      getViewport: vi.fn(() => undefined),
      getNode: vi.fn(() => node),
      setCenter: vi.fn(),
      fitView: vi.fn(),
    };
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes: [node],
          // canvas null => visible-check false (avoids reading undefined viewport in visible fn)
          canvasViewportRef: { current: null },
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    act(() => {
      vi.advanceTimersByTime(120);
    });

    expect(instance.setCenter).toHaveBeenCalledWith(5110, 5036, {
      duration: 520,
      zoom: 1,
    });
  });

  it('clears a pre-existing autoCenterTimeoutRef before scheduling a new one', () => {
    const clearSpy = vi.spyOn(window, 'clearTimeout');
    const node = { id: 'node-1', position: { x: 5000, y: 5000 } };
    const instance = makeInstance({ getNode: vi.fn(() => node) });
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: 9999 }; // simulate a stale timeout id

    renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes: [node],
          canvasViewportRef: makeCanvas(1000, 800),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    expect(clearSpy).toHaveBeenCalledWith(9999);
    clearSpy.mockRestore();
  });

  it('cleanup clears the scheduled timeout on unmount and nulls the ref', () => {
    const clearSpy = vi.spyOn(window, 'clearTimeout');
    const node = { id: 'node-1', position: { x: 5000, y: 5000 } };
    const instance = makeInstance({ getNode: vi.fn(() => node) });
    const lastCenteredNodeIdRef = { current: null };
    const autoCenterTimeoutRef = { current: null };

    const { unmount } = renderHook(() =>
      useExecutionAutoCenter(
        makeProps({
          reactFlowInstance: instance,
          runningNodeId: 'node-1',
          nodes: [node],
          canvasViewportRef: makeCanvas(1000, 800),
          lastCenteredNodeIdRef,
          autoCenterTimeoutRef,
        })
      )
    );

    const scheduledId = autoCenterTimeoutRef.current;
    expect(scheduledId).not.toBeNull();

    act(() => {
      unmount();
    });

    expect(clearSpy).toHaveBeenCalledWith(scheduledId);
    expect(autoCenterTimeoutRef.current).toBeNull();
    clearSpy.mockRestore();
  });
});
