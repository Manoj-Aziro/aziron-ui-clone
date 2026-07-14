import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowNodeInsertion } from '../useFlowNodeInsertion';

vi.mock('@/utils/agent-assets', () => ({
  getAgentAvatar: vi.fn(() => 'avatar.png'),
}));

vi.mock('../../utils', () => ({
  generateId: vi.fn((prefix) => `${prefix}-id`),
  buildNode: vi.fn((nodeType, position, extra) => ({
    id: `node-${nodeType}`,
    type: nodeType,
    position,
    ...extra,
  })),
  buildNodeDataFromSelection: vi.fn((type, itemData) => ({
    nodeType: type,
    nodeData: { ...itemData, type },
  })),
  defaultEdgeOptions: { animated: true },
}));

const makeArgs = (overrides = {}) => {
  const nodes = overrides.nodes ?? [
    { id: 'a', position: { x: 0, y: 0 } },
    { id: 'b', position: { x: 200, y: 0 } },
  ];
  return {
    nodes,
    setNodes: vi.fn(),
    setEdges: vi.fn(),
    reactFlowInstance: {
      fitView: vi.fn(),
      getNode: vi.fn(),
    },
    ...overrides,
  };
};

beforeEach(() => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    cb();
    return 1;
  });
});

describe('useFlowNodeInsertion', () => {
  it('exposes initial state and setters', () => {
    const { result } = renderHook(() => useFlowNodeInsertion(makeArgs()));
    expect(result.current.addNodeEdge).toBeNull();
    expect(result.current.addBranchMode).toBeNull();
    expect(result.current.agentSearch).toBe('');

    act(() => result.current.setAgentSearch('hello'));
    expect(result.current.agentSearch).toBe('hello');
  });

  it('handles add branch left and right', () => {
    const { result } = renderHook(() => useFlowNodeInsertion(makeArgs()));
    act(() => result.current.handleAddBranchLeft('a'));
    expect(result.current.addBranchMode).toEqual({ nodeId: 'a', direction: 'left' });

    act(() => result.current.handleAddBranchRight('b'));
    expect(result.current.addBranchMode).toEqual({ nodeId: 'b', direction: 'right' });
  });

  it('opens and closes the add-node modal', () => {
    const { result } = renderHook(() => useFlowNodeInsertion(makeArgs()));
    act(() => result.current.handleOpenAddNodeModal(null));
    expect(result.current.addNodeEdge).toBeNull();

    act(() => result.current.handleOpenAddNodeModal({ id: 'e1', source: 'a', target: 'b' }));
    expect(result.current.addNodeEdge).toEqual({ id: 'e1', source: 'a', target: 'b' });

    act(() => result.current.handleCloseNodeDialog());
    expect(result.current.addNodeEdge).toBeNull();
  });

  it('no-ops branch selection when no branch mode is active', () => {
    const args = makeArgs();
    const { result } = renderHook(() => useFlowNodeInsertion(args));
    act(() => result.current.handleAddBranchSelection('agent', { id: 'x' }));
    expect(args.setNodes).not.toHaveBeenCalled();
  });

  it('no-ops branch selection when source node is missing', () => {
    const args = makeArgs();
    const { result } = renderHook(() => useFlowNodeInsertion(args));
    act(() => result.current.handleAddBranchLeft('missing'));
    act(() => result.current.handleAddBranchSelection('tool', { id: 'x' }));
    expect(args.setNodes).not.toHaveBeenCalled();
  });

  it('inserts a left branch node and edge', () => {
    const args = makeArgs();
    const { result } = renderHook(() => useFlowNodeInsertion(args));
    act(() => result.current.handleAddBranchLeft('a'));
    act(() => result.current.handleAddBranchSelection('agent', { id: 'agent-1' }));

    expect(args.setNodes).toHaveBeenCalled();
    expect(args.setEdges).toHaveBeenCalled();
    expect(result.current.addBranchMode).toBeNull();
    expect(args.reactFlowInstance.fitView).toHaveBeenCalled();
  });

  it('inserts a right branch node with provided avatar', () => {
    const args = makeArgs();
    const { result } = renderHook(() => useFlowNodeInsertion(args));
    act(() => result.current.handleAddBranchRight('b'));
    act(() =>
      result.current.handleAddBranchSelection('agent', { id: 'agent-2', agentAvatar: 'x' })
    );
    expect(args.setNodes).toHaveBeenCalled();
  });

  it('no-ops node selection when no edge is selected', () => {
    const args = makeArgs();
    const { result } = renderHook(() => useFlowNodeInsertion(args));
    act(() => result.current.handleAddNodeSelection('agent', { id: 'x' }));
    expect(args.setNodes).not.toHaveBeenCalled();
  });

  it('inserts a node into an edge, splitting it', () => {
    const args = makeArgs();
    const { result } = renderHook(() => useFlowNodeInsertion(args));
    act(() => result.current.handleOpenAddNodeModal({ id: 'e1', source: 'a', target: 'b' }));
    act(() => result.current.handleAddNodeSelection('agent', { id: 'agent-3' }));

    expect(args.setNodes).toHaveBeenCalled();
    // exercise the edge updater function
    const edgeUpdater = args.setEdges.mock.calls.at(-1)[0];
    const nextEdges = edgeUpdater([{ id: 'e1' }, { id: 'other' }]);
    expect(nextEdges.some((e) => e.id === 'e1')).toBe(false);
    expect(nextEdges.length).toBe(3);
    expect(result.current.addNodeEdge).toBeNull();
  });

  it('inserts a node using reactFlowInstance.getNode fallback', () => {
    const args = makeArgs({ nodes: [] });
    args.reactFlowInstance.getNode = vi.fn(() => ({ position: { x: 10, y: 10 } }));
    const { result } = renderHook(() => useFlowNodeInsertion(args));
    act(() => result.current.handleOpenAddNodeModal({ id: 'e9', source: 's', target: 't' }));
    act(() => result.current.handleAddNodeSelection('tool', { id: 'tool-1' }));
    expect(args.setNodes).toHaveBeenCalled();
  });
});
