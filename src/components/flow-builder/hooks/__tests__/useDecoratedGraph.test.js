import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useDecoratedGraph } from '../useDecoratedGraph';

vi.mock('../../normalizers', () => ({
  buildFlowEdgeStatusMap: vi.fn(() => ({ 'a::b': 'executing' })),
  getFlowEdgeStatus: vi.fn(() => 'idle'),
}));

vi.mock('../../utils', () => ({
  resolveRelativeHandleSide: vi.fn(() => 'right'),
  resolveRenderableEdgeHandles: vi.fn(({ sourceHandle, targetHandle }) => ({
    sourceHandle: sourceHandle ?? null,
    targetHandle: targetHandle ?? null,
  })),
}));

const baseNodes = [
  { id: 'a', data: { label: 'A', status: 'Completed' }, position: { x: 0, y: 0 } },
  { id: 'b', data: { label: 'B', status: 'Idle' }, position: { x: 200, y: 0 } },
  { id: 'c', data: { label: 'C', status: 'Idle' }, position: { x: 400, y: 0 } },
];

const baseEdges = [
  { id: 'e1', source: 'a', target: 'b', sourceHandle: 'true' },
  { id: 'e2', source: 'c', target: 'b', sourceHandle: 'false' },
];

const makeArgs = (overrides = {}) => ({
  nodes: baseNodes,
  edges: baseEdges,
  isExecuting: false,
  flowExecution: { events: [], flowStatus: 'running' },
  handleOpenAddNodeModal: vi.fn(),
  handleDeleteNode: vi.fn(),
  handleCopyNode: vi.fn(),
  handlePlayNode: vi.fn(),
  handleAddBranchLeft: vi.fn(),
  handleAddBranchRight: vi.fn(),
  ...overrides,
});

describe('useDecoratedGraph', () => {
  it('decorates edges with status and insert handler', () => {
    const args = makeArgs();
    const { result } = renderHook(() => useDecoratedGraph(args));
    const e1 = result.current.decoratedEdges.find((e) => e.id === 'e1');
    expect(e1['data-status']).toBe('executing');
    expect(typeof e1.data.onRequestInsert).toBe('function');
    e1.data.onRequestInsert();
    expect(args.handleOpenAddNodeModal).toHaveBeenCalledWith({
      id: 'e1',
      source: 'a',
      target: 'b',
    });
  });

  it('decorates nodes with index and action callbacks', () => {
    const args = makeArgs();
    const { result } = renderHook(() => useDecoratedGraph(args));
    const nodeA = result.current.decoratedNodes[0];
    expect(nodeA.data.nodeIndex).toBe(0);
    nodeA.data.onDelete();
    nodeA.data.onCopy();
    nodeA.data.onPlay();
    nodeA.data.onAddBranchLeft();
    nodeA.data.onAddBranchRight();
    expect(args.handleDeleteNode).toHaveBeenCalledWith('a');
    expect(args.handleCopyNode).toHaveBeenCalledWith('a');
    expect(args.handlePlayNode).toHaveBeenCalledWith('a');
  });

  it('downgrades executing edges to completed when flow finished', () => {
    const args = makeArgs({ flowExecution: { events: [], flowStatus: 'completed' } });
    const { result } = renderHook(() => useDecoratedGraph(args));
    const e1 = result.current.decoratedEdges.find((e) => e.id === 'e1');
    expect(e1['data-status']).toBe('completed');
  });

  it('downgrades executing edges to failed on error status', () => {
    const args = makeArgs({ flowExecution: { events: [], flowStatus: 'failed' } });
    const { result } = renderHook(() => useDecoratedGraph(args));
    const e1 = result.current.decoratedEdges.find((e) => e.id === 'e1');
    expect(e1['data-status']).toBe('failed');
  });

  it('marks idle when target has multiple incoming edges with a tracked path', async () => {
    const { buildFlowEdgeStatusMap, getFlowEdgeStatus } = await import('../../normalizers');
    // only a::b is tracked; b has 2 incoming edges (a->b and c->b)
    buildFlowEdgeStatusMap.mockReturnValueOnce({ 'a::b': 'executing' });
    getFlowEdgeStatus.mockReturnValue('idle');
    const args = makeArgs();
    const { result } = renderHook(() => useDecoratedGraph(args));
    const e2 = result.current.decoratedEdges.find((e) => e.id === 'e2');
    // c::b not in status map but b is a tracked target with multiple incoming -> 'idle'
    expect(e2['data-status']).toBe('idle');
  });

  it('falls back to node-derived status when no tracked path', async () => {
    const { buildFlowEdgeStatusMap, getFlowEdgeStatus } = await import('../../normalizers');
    buildFlowEdgeStatusMap.mockReturnValueOnce({});
    getFlowEdgeStatus.mockReturnValue('completed');
    const args = makeArgs({
      edges: [{ id: 'solo', source: 'a', target: 'c' }],
      flowExecution: { events: [], flowStatus: '' },
    });
    const { result } = renderHook(() => useDecoratedGraph(args));
    expect(result.current.decoratedEdges[0]['data-status']).toBe('completed');
  });

  it('resolves branch handle positions for approved/rejected handles', async () => {
    const { resolveRelativeHandleSide } = await import('../../utils');
    const args = makeArgs({
      edges: [
        { id: 'eA', source: 'a', target: 'b', sourceHandle: 'approved' },
        { id: 'eR', source: 'a', target: 'c', sourceHandle: 'rejected' },
        { id: 'eP', source: 'a', target: 'b', sourceHandle: 'plain' },
      ],
    });
    const { result } = renderHook(() => useDecoratedGraph(args));
    const nodeA = result.current.decoratedNodes.find((n) => n.id === 'a');
    expect(nodeA.data.branchSourceHandlePositions).toHaveProperty('approved');
    expect(nodeA.data.branchSourceHandlePositions).toHaveProperty('rejected');
    expect(nodeA.data.connectedSourceHandles).toContain('plain');
    expect(resolveRelativeHandleSide).toHaveBeenCalled();
  });

  it('ignores edges with missing source/target ids', () => {
    const args = makeArgs({
      edges: [{ id: 'bad', source: '', target: '', sourceHandle: '' }],
    });
    const { result } = renderHook(() => useDecoratedGraph(args));
    expect(result.current.decoratedEdges).toHaveLength(1);
  });

  it('omits callbacks when handlers are not provided', () => {
    const args = makeArgs({
      handleOpenAddNodeModal: undefined,
      handleDeleteNode: undefined,
      handleCopyNode: undefined,
      handlePlayNode: undefined,
      handleAddBranchLeft: undefined,
      handleAddBranchRight: undefined,
    });
    const { result } = renderHook(() => useDecoratedGraph(args));
    expect(result.current.decoratedEdges[0].data.onRequestInsert).toBeUndefined();
    expect(result.current.decoratedNodes[0].data.onDelete).toBeUndefined();
  });
});
