import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

import { useDecoratedGraph } from '../useDecoratedGraph';

// These tests exercise the real `normalizers` and `utils` helpers because they
// are pure/deterministic. No mocking is required to drive the hook's branches.

/**
 * Helper to build a node with an explicit position so handle-side resolution is
 * deterministic. Positions matter for resolveRelativeHandleSide which compares
 * node centers.
 */
const makeNode = (id, { x = 0, y = 0, type = 'agent', status, extraData = {} } = {}) => ({
  id,
  type,
  position: { x, y },
  data: { status, ...extraData },
});

const makeEdge = (id, source, target, overrides = {}) => ({
  id,
  source,
  target,
  ...overrides,
});

describe('useDecoratedGraph', () => {
  it('returns empty decorated arrays when given empty nodes and edges', () => {
    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes: [],
        edges: [],
        isExecuting: false,
        flowExecution: null,
      })
    );

    expect(result.current.decoratedEdges).toEqual([]);
    expect(result.current.decoratedNodes).toEqual([]);
  });

  it('decorates edges with idle status by default and injects an onRequestInsert handler', () => {
    const handleOpenAddNodeModal = vi.fn();
    const nodes = [makeNode('a', { x: 0, y: 0 }), makeNode('b', { x: 400, y: 0 })];
    const edges = [makeEdge('e1', 'a', 'b')];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
        handleOpenAddNodeModal,
      })
    );

    const [decorated] = result.current.decoratedEdges;
    expect(decorated.id).toBe('e1');
    expect(decorated['data-status']).toBe('idle');
    expect(decorated.data.status).toBe('idle');
    expect(decorated.data.isExecuting).toBe(false);
    expect(typeof decorated.data.onRequestInsert).toBe('function');

    decorated.data.onRequestInsert();
    expect(handleOpenAddNodeModal).toHaveBeenCalledWith({
      id: 'e1',
      source: 'a',
      target: 'b',
    });
  });

  it('leaves onRequestInsert undefined when no handleOpenAddNodeModal is provided', () => {
    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [makeEdge('e1', 'a', 'b')];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: true,
        flowExecution: null,
      })
    );

    const [decorated] = result.current.decoratedEdges;
    expect(decorated.data.onRequestInsert).toBeUndefined();
    expect(decorated.data.isExecuting).toBe(true);
  });

  it('skips edges with a blank target when computing incoming edge counts', () => {
    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [makeEdge('e1', 'a', 'b'), makeEdge('e2', 'a', '   ')];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
      })
    );

    // Both edges still get decorated, the blank-target one just contributes no count.
    expect(result.current.decoratedEdges).toHaveLength(2);
    expect(result.current.decoratedEdges[0]['data-status']).toBe('idle');
  });

  it('derives edge status from the target node status via getFlowEdgeStatus', () => {
    const nodes = [
      makeNode('a'),
      makeNode('b', { x: 400, status: 'Completed' }),
    ];
    const edges = [makeEdge('e1', 'a', 'b')];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
      })
    );

    expect(result.current.decoratedEdges[0]['data-status']).toBe('completed');
  });

  it('marks an edge executing when a node_started event tracks its path', () => {
    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [makeEdge('e1', 'a', 'b')];
    const flowExecution = {
      flowStatus: 'running',
      events: [
        { eventType: 'node_started', nodeId: 'b', prevNodeId: 'a' },
      ],
    };

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: true,
        flowExecution,
      })
    );

    expect(result.current.decoratedEdges[0]['data-status']).toBe('executing');
  });

  it('falls back to idle for additional incoming edges when one path is tracked', () => {
    // Target "c" has two incoming edges; one path (a->c) is tracked as executing,
    // so the OTHER untracked incoming edge (b->c) becomes "idle".
    const nodes = [
      makeNode('a', { x: 0, y: 0 }),
      makeNode('b', { x: 0, y: 200 }),
      makeNode('c', { x: 400, y: 100 }),
    ];
    const edges = [makeEdge('e1', 'a', 'c'), makeEdge('e2', 'b', 'c')];
    const flowExecution = {
      flowStatus: 'running',
      events: [{ eventType: 'node_started', nodeId: 'c', prevNodeId: 'a' }],
    };

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: true,
        flowExecution,
      })
    );

    const byId = Object.fromEntries(
      result.current.decoratedEdges.map((edge) => [edge.id, edge])
    );
    expect(byId.e1['data-status']).toBe('executing');
    expect(byId.e2['data-status']).toBe('idle');
  });

  it('overrides a stale executing edge to completed when flow already finished', () => {
    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [makeEdge('e1', 'a', 'b')];
    const flowExecution = {
      flowStatus: 'Completed',
      events: [{ eventType: 'node_started', nodeId: 'b', prevNodeId: 'a' }],
    };

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution,
      })
    );

    expect(result.current.decoratedEdges[0]['data-status']).toBe('completed');
  });

  it('overrides a stale executing edge to failed when flow status is failed', () => {
    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [makeEdge('e1', 'a', 'b')];
    const flowExecution = {
      flowStatus: 'failed',
      events: [{ eventType: 'node_started', nodeId: 'b', prevNodeId: 'a' }],
    };

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution,
      })
    );

    expect(result.current.decoratedEdges[0]['data-status']).toBe('failed');
  });

  it('overrides a stale executing edge to failed when flow status is error', () => {
    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [makeEdge('e1', 'a', 'b')];
    const flowExecution = {
      flowStatus: 'error',
      events: [{ eventType: 'node_started', nodeId: 'b', prevNodeId: 'a' }],
    };

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution,
      })
    );

    expect(result.current.decoratedEdges[0]['data-status']).toBe('failed');
  });

  it('preserves resolved source/target handles on the decorated edge', () => {
    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [
      makeEdge('e1', 'a', 'b', { sourceHandle: 'source', targetHandle: 'target' }),
    ];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
      })
    );

    const [decorated] = result.current.decoratedEdges;
    expect(typeof decorated.sourceHandle).toBe('string');
    expect(typeof decorated.targetHandle).toBe('string');
  });

  it('spreads existing edge.data and overrides status/isExecuting', () => {
    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [
      makeEdge('e1', 'a', 'b', { data: { customField: 'keep-me', status: 'stale' } }),
    ];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
      })
    );

    const [decorated] = result.current.decoratedEdges;
    expect(decorated.data.customField).toBe('keep-me');
    expect(decorated.data.status).toBe('idle');
  });
});

describe('useDecoratedGraph - decoratedNodes', () => {
  it('attaches node index, callbacks, and connected source handles', () => {
    const handleDeleteNode = vi.fn();
    const handleCopyNode = vi.fn();
    const handlePlayNode = vi.fn();
    const handleAddBranchLeft = vi.fn();
    const handleAddBranchRight = vi.fn();

    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [makeEdge('e1', 'a', 'b', { sourceHandle: 'source' })];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
        handleDeleteNode,
        handleCopyNode,
        handlePlayNode,
        handleAddBranchLeft,
        handleAddBranchRight,
      })
    );

    const [nodeA, nodeB] = result.current.decoratedNodes;
    expect(nodeA.data.nodeIndex).toBe(0);
    expect(nodeB.data.nodeIndex).toBe(1);
    expect(nodeA.data.connectedSourceHandles).toEqual(['source']);
    expect(nodeB.data.connectedSourceHandles).toEqual([]);

    nodeA.data.onDelete();
    nodeA.data.onCopy();
    nodeA.data.onPlay();
    nodeA.data.onAddBranchLeft();
    nodeA.data.onAddBranchRight();

    expect(handleDeleteNode).toHaveBeenCalledWith('a');
    expect(handleCopyNode).toHaveBeenCalledWith('a');
    expect(handlePlayNode).toHaveBeenCalledWith('a');
    expect(handleAddBranchLeft).toHaveBeenCalledWith('a');
    expect(handleAddBranchRight).toHaveBeenCalledWith('a');
  });

  it('leaves node callbacks undefined when no handlers are provided', () => {
    const nodes = [makeNode('a')];
    const edges = [];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
      })
    );

    const [nodeA] = result.current.decoratedNodes;
    expect(nodeA.data.onDelete).toBeUndefined();
    expect(nodeA.data.onCopy).toBeUndefined();
    expect(nodeA.data.onPlay).toBeUndefined();
    expect(nodeA.data.onAddBranchLeft).toBeUndefined();
    expect(nodeA.data.onAddBranchRight).toBeUndefined();
    expect(nodeA.data.branchSourceHandlePositions).toEqual({});
  });

  it('records branch source handle positions for branch handles', () => {
    // Branch handles ("true"/"false"/"approved"/"rejected") trigger position
    // resolution per the target node's relative location.
    const nodes = [
      makeNode('cond', { x: 0, y: 0, type: 'condition' }),
      makeNode('yes', { x: 400, y: 0 }), // to the right -> 'right'
      makeNode('no', { x: 0, y: 400 }), // below -> 'bottom'
    ];
    const edges = [
      makeEdge('e1', 'cond', 'yes', { sourceHandle: 'true' }),
      makeEdge('e2', 'cond', 'no', { sourceHandle: 'false' }),
    ];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
      })
    );

    const condNode = result.current.decoratedNodes.find((n) => n.id === 'cond');
    expect(condNode.data.branchSourceHandlePositions.true).toBe('right');
    expect(condNode.data.branchSourceHandlePositions.false).toBe('bottom');
    expect(condNode.data.connectedSourceHandles.sort()).toEqual(['false', 'true']);
  });

  it('handles approved and rejected branch handles', () => {
    const nodes = [
      makeNode('approval', { x: 0, y: 0, type: 'approval' }),
      makeNode('ok', { x: 400, y: 0 }),
      makeNode('bad', { x: -400, y: 0 }),
    ];
    const edges = [
      makeEdge('e1', 'approval', 'ok', { sourceHandle: 'approved' }),
      makeEdge('e2', 'approval', 'bad', { sourceHandle: 'rejected' }),
    ];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
      })
    );

    const approvalNode = result.current.decoratedNodes.find((n) => n.id === 'approval');
    expect(approvalNode.data.branchSourceHandlePositions.approved).toBe('right');
    expect(approvalNode.data.branchSourceHandlePositions.rejected).toBe('left');
  });

  it('skips edges with empty source or empty sourceHandle when building node maps', () => {
    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [
      makeEdge('e1', '', 'b', { sourceHandle: 'source' }), // empty source -> skipped
      makeEdge('e2', 'a', 'b', { sourceHandle: '   ' }), // blank handle -> skipped
    ];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
      })
    );

    const nodeA = result.current.decoratedNodes.find((n) => n.id === 'a');
    expect(nodeA.data.connectedSourceHandles).toEqual([]);
  });

  it('spreads existing node.data while overriding decoration fields', () => {
    const nodes = [
      makeNode('a', { extraData: { label: 'My Node', custom: 42 } }),
    ];
    const edges = [];

    const { result } = renderHook(() =>
      useDecoratedGraph({
        nodes,
        edges,
        isExecuting: false,
        flowExecution: null,
      })
    );

    const [nodeA] = result.current.decoratedNodes;
    expect(nodeA.data.label).toBe('My Node');
    expect(nodeA.data.custom).toBe(42);
    expect(nodeA.data.nodeIndex).toBe(0);
  });

  it('memoizes results across re-renders with identical inputs', () => {
    const nodes = [makeNode('a'), makeNode('b', { x: 400 })];
    const edges = [makeEdge('e1', 'a', 'b')];
    const props = {
      nodes,
      edges,
      isExecuting: false,
      flowExecution: null,
    };

    const { result, rerender } = renderHook((p) => useDecoratedGraph(p), {
      initialProps: props,
    });

    const firstEdges = result.current.decoratedEdges;
    const firstNodes = result.current.decoratedNodes;

    rerender(props);

    expect(result.current.decoratedEdges).toBe(firstEdges);
    expect(result.current.decoratedNodes).toBe(firstNodes);
  });
});
