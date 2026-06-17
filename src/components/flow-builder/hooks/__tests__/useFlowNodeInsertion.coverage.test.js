import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowNodeInsertion } from '../useFlowNodeInsertion';

// ---- Mocks ---------------------------------------------------------------

let idCounter = 0;
vi.mock('@/components/flow-builder/utils', () => ({
  generateId: (prefix) => `${prefix}-${++idCounter}`,
  buildNode: (type, position, overrides = {}) => ({
    id: `node-${type}-${position.x}-${position.y}`,
    type,
    position,
    ...overrides,
  }),
  buildNodeDataFromSelection: (type, itemData) => ({
    nodeType: `type:${type}`,
    nodeData: { type, itemData },
  }),
  defaultEdgeOptions: { animated: true, type: 'smoothstep' },
}));

vi.mock('@/utils/agent-assets', () => ({
  getAgentAvatar: (agent) => ({ type: 'icon', alt: agent?.name ?? 'agent' }),
}));

// ---- Helpers -------------------------------------------------------------

function makeHarness(overrides = {}) {
  const setNodes = vi.fn();
  const setEdges = vi.fn();
  const reactFlowInstance = {
    fitView: vi.fn(),
    getNode: vi.fn(),
    ...overrides.reactFlowInstance,
  };
  const nodes = overrides.nodes ?? [
    { id: 'a', position: { x: 100, y: 50 } },
    { id: 'b', position: { x: 400, y: 50 } },
  ];

  const props = {
    nodes,
    setNodes,
    setEdges,
    reactFlowInstance:
      overrides.reactFlowInstance === null ? undefined : reactFlowInstance,
  };

  const view = renderHook((p) => useFlowNodeInsertion(p), {
    initialProps: props,
  });

  return { view, setNodes, setEdges, reactFlowInstance, nodes, props };
}

// Make requestAnimationFrame run synchronously so the fitView callback executes.
let rafSpy;

beforeEach(() => {
  idCounter = 0;
  rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    cb();
    return 1;
  });
});

afterEach(() => {
  rafSpy.mockRestore();
  vi.clearAllMocks();
});

// ---- Tests ---------------------------------------------------------------

describe('useFlowNodeInsertion - initial state and simple setters', () => {
  it('returns initial state values', () => {
    const { view } = makeHarness();
    expect(view.result.current.addNodeEdge).toBeNull();
    expect(view.result.current.addBranchMode).toBeNull();
    expect(view.result.current.agentSearch).toBe('');
    expect(typeof view.result.current.handleAddBranchLeft).toBe('function');
  });

  it('updates agentSearch via setAgentSearch', () => {
    const { view } = makeHarness();
    act(() => view.result.current.setAgentSearch('hello'));
    expect(view.result.current.agentSearch).toBe('hello');
  });
});

describe('useFlowNodeInsertion - branch mode toggles', () => {
  it('handleAddBranchLeft sets left branch mode', () => {
    const { view } = makeHarness();
    act(() => view.result.current.handleAddBranchLeft('a'));
    expect(view.result.current.addBranchMode).toEqual({
      nodeId: 'a',
      direction: 'left',
    });
  });

  it('handleAddBranchRight sets right branch mode', () => {
    const { view } = makeHarness();
    act(() => view.result.current.handleAddBranchRight('b'));
    expect(view.result.current.addBranchMode).toEqual({
      nodeId: 'b',
      direction: 'right',
    });
  });
});

describe('useFlowNodeInsertion - add node modal open/close', () => {
  it('handleOpenAddNodeModal sets addNodeEdge', () => {
    const { view } = makeHarness();
    const edgeMeta = { id: 'e1', source: 'a', target: 'b' };
    act(() => view.result.current.handleOpenAddNodeModal(edgeMeta));
    expect(view.result.current.addNodeEdge).toEqual(edgeMeta);
  });

  it('handleOpenAddNodeModal ignores falsy edgeMeta', () => {
    const { view } = makeHarness();
    act(() => view.result.current.handleOpenAddNodeModal(null));
    expect(view.result.current.addNodeEdge).toBeNull();
  });

  it('handleCloseNodeDialog clears both addNodeEdge and addBranchMode', () => {
    const { view } = makeHarness();
    act(() => view.result.current.handleOpenAddNodeModal({ id: 'e1', source: 'a', target: 'b' }));
    act(() => view.result.current.handleAddBranchLeft('a'));
    expect(view.result.current.addNodeEdge).not.toBeNull();
    expect(view.result.current.addBranchMode).not.toBeNull();

    act(() => view.result.current.handleCloseNodeDialog());
    expect(view.result.current.addNodeEdge).toBeNull();
    expect(view.result.current.addBranchMode).toBeNull();
  });
});

describe('useFlowNodeInsertion - handleAddBranchSelection', () => {
  it('does nothing when no branch mode active', () => {
    const { view, setNodes, setEdges } = makeHarness();
    act(() => view.result.current.handleAddBranchSelection('action'));
    expect(setNodes).not.toHaveBeenCalled();
    expect(setEdges).not.toHaveBeenCalled();
  });

  it('does nothing when source node not found', () => {
    const { view, setNodes, setEdges } = makeHarness();
    act(() => view.result.current.handleAddBranchLeft('does-not-exist'));
    act(() => view.result.current.handleAddBranchSelection('action'));
    expect(setNodes).not.toHaveBeenCalled();
    expect(setEdges).not.toHaveBeenCalled();
  });

  it('inserts a node to the LEFT with edge new->source and fits view', () => {
    const { view, setNodes, setEdges, reactFlowInstance } = makeHarness();
    act(() => view.result.current.handleAddBranchLeft('a'));
    act(() => view.result.current.handleAddBranchSelection('action', null));

    // setNodes called with concat updater
    expect(setNodes).toHaveBeenCalledTimes(1);
    const nodeUpdater = setNodes.mock.calls[0][0];
    const resultNodes = nodeUpdater([{ id: 'existing' }]);
    expect(resultNodes).toHaveLength(2);
    const newNode = resultNodes[1];
    // left offset: 100 - 300 = -200, same y
    expect(newNode.position).toEqual({ x: -200, y: 50 });
    expect(newNode.type).toBe('type:action');

    // edge: left => source = newNode, target = sourceNode 'a'
    const edgeUpdater = setEdges.mock.calls[0][0];
    const resultEdges = edgeUpdater([]);
    expect(resultEdges).toHaveLength(1);
    expect(resultEdges[0].source).toBe(newNode.id);
    expect(resultEdges[0].target).toBe('a');
    expect(resultEdges[0].animated).toBe(true); // from defaultEdgeOptions

    // branch mode reset and fitView called
    expect(view.result.current.addBranchMode).toBeNull();
    expect(reactFlowInstance.fitView).toHaveBeenCalledWith({
      padding: 0.2,
      includeHiddenNodes: true,
    });
  });

  it('inserts a node to the RIGHT with edge source->new', () => {
    const { view, setNodes, setEdges } = makeHarness();
    act(() => view.result.current.handleAddBranchRight('a'));
    act(() => view.result.current.handleAddBranchSelection('action', null));

    const nodeUpdater = setNodes.mock.calls[0][0];
    const resultNodes = nodeUpdater([]);
    const newNode = resultNodes[0];
    // right offset: 100 + 300 = 400
    expect(newNode.position).toEqual({ x: 400, y: 50 });

    const edgeUpdater = setEdges.mock.calls[0][0];
    const resultEdges = edgeUpdater([]);
    expect(resultEdges[0].source).toBe('a'); // sourceNode
    expect(resultEdges[0].target).toBe(newNode.id);
  });

  it('resolves agent avatar when type=agent and no agentAvatar present', () => {
    const { view, setNodes } = makeHarness();
    act(() => view.result.current.handleAddBranchRight('a'));
    act(() =>
      view.result.current.handleAddBranchSelection('agent', { name: 'Bot' })
    );
    const nodeUpdater = setNodes.mock.calls[0][0];
    const newNode = nodeUpdater([])[0];
    // buildNodeDataFromSelection echoes itemData; agentAvatar should be set
    expect(newNode.data.itemData.agentAvatar).toEqual({
      type: 'icon',
      alt: 'Bot',
    });
  });

  it('does NOT overwrite an existing agentAvatar', () => {
    const existingAvatar = { type: 'base64', src: 'x' };
    const { view, setNodes } = makeHarness();
    act(() => view.result.current.handleAddBranchRight('a'));
    act(() =>
      view.result.current.handleAddBranchSelection('agent', {
        name: 'Bot',
        agentAvatar: existingAvatar,
      })
    );
    const newNode = setNodes.mock.calls[0][0]([])[0];
    expect(newNode.data.itemData.agentAvatar).toBe(existingAvatar);
  });

  it('does not resolve avatar for non-agent type', () => {
    const { view, setNodes } = makeHarness();
    act(() => view.result.current.handleAddBranchRight('a'));
    act(() =>
      view.result.current.handleAddBranchSelection('action', { name: 'Foo' })
    );
    const newNode = setNodes.mock.calls[0][0]([])[0];
    expect(newNode.data.itemData.agentAvatar).toBeUndefined();
  });

  it('works when reactFlowInstance is undefined (optional chaining)', () => {
    const { view, setNodes } = makeHarness({ reactFlowInstance: null });
    act(() => view.result.current.handleAddBranchRight('a'));
    expect(() =>
      act(() => view.result.current.handleAddBranchSelection('action', null))
    ).not.toThrow();
    expect(setNodes).toHaveBeenCalledTimes(1);
  });
});

describe('useFlowNodeInsertion - handleAddNodeSelection', () => {
  it('does nothing when no addNodeEdge active', () => {
    const { view, setNodes, setEdges } = makeHarness();
    act(() => view.result.current.handleAddNodeSelection('action'));
    expect(setNodes).not.toHaveBeenCalled();
    expect(setEdges).not.toHaveBeenCalled();
  });

  it('inserts node between source and target, replacing edge and fits view', () => {
    const { view, setNodes, setEdges, reactFlowInstance } = makeHarness();
    const edgeMeta = { id: 'edge-orig', source: 'a', target: 'b' };
    act(() => view.result.current.handleOpenAddNodeModal(edgeMeta));
    act(() => view.result.current.handleAddNodeSelection('action', null));

    // Node placed at midpoint of a(100,50) and b(400,50)
    const newNode = setNodes.mock.calls[0][0]([])[0];
    expect(newNode.position).toEqual({ x: 250, y: 50 });

    // edge updater removes original edge and adds two
    const edgeUpdater = setEdges.mock.calls[0][0];
    const result = edgeUpdater([
      { id: 'edge-orig', source: 'a', target: 'b' },
      { id: 'other', source: 'x', target: 'y' },
    ]);
    // original removed, other kept, two new
    expect(result.find((e) => e.id === 'edge-orig')).toBeUndefined();
    expect(result.find((e) => e.id === 'other')).toBeDefined();
    const newEdges = result.filter((e) => e.id !== 'other');
    expect(newEdges).toHaveLength(2);
    expect(newEdges[0].source).toBe('a');
    expect(newEdges[0].target).toBe(newNode.id);
    expect(newEdges[1].source).toBe(newNode.id);
    expect(newEdges[1].target).toBe('b');
    expect(newEdges[0].animated).toBe(true);

    // modal closed + fitView called
    expect(view.result.current.addNodeEdge).toBeNull();
    expect(reactFlowInstance.fitView).toHaveBeenCalled();
  });

  it('falls back to reactFlowInstance.getNode when node not in nodes array', () => {
    const getNode = vi.fn((id) => {
      if (id === 's') return { position: { x: 0, y: 0 } };
      if (id === 't') return { position: { x: 200, y: 100 } };
      return undefined;
    });
    const { view, setNodes } = makeHarness({
      nodes: [],
      reactFlowInstance: { getNode },
    });
    act(() =>
      view.result.current.handleOpenAddNodeModal({ id: 'e', source: 's', target: 't' })
    );
    act(() => view.result.current.handleAddNodeSelection('action', null));

    expect(getNode).toHaveBeenCalledWith('s');
    expect(getNode).toHaveBeenCalledWith('t');
    const newNode = setNodes.mock.calls[0][0]([])[0];
    // midpoint of (0,0) and (200,100)
    expect(newNode.position).toEqual({ x: 100, y: 50 });
  });

  it('uses 0 fallback positions when nodes/getNode return nothing', () => {
    const { view, setNodes } = makeHarness({
      nodes: [],
      reactFlowInstance: { getNode: vi.fn(() => undefined) },
    });
    act(() =>
      view.result.current.handleOpenAddNodeModal({ id: 'e', source: 's', target: 't' })
    );
    act(() => view.result.current.handleAddNodeSelection('action', null));
    const newNode = setNodes.mock.calls[0][0]([])[0];
    expect(newNode.position).toEqual({ x: 0, y: 0 });
  });

  it('resolves agent avatar for agent type without existing avatar', () => {
    const { view, setNodes } = makeHarness();
    act(() =>
      view.result.current.handleOpenAddNodeModal({ id: 'e', source: 'a', target: 'b' })
    );
    act(() =>
      view.result.current.handleAddNodeSelection('agent', { name: 'Helper' })
    );
    const newNode = setNodes.mock.calls[0][0]([])[0];
    expect(newNode.data.itemData.agentAvatar).toEqual({
      type: 'icon',
      alt: 'Helper',
    });
  });

  it('keeps existing agentAvatar untouched for agent type', () => {
    const existing = { type: 'base64', src: 'abc' };
    const { view, setNodes } = makeHarness();
    act(() =>
      view.result.current.handleOpenAddNodeModal({ id: 'e', source: 'a', target: 'b' })
    );
    act(() =>
      view.result.current.handleAddNodeSelection('agent', {
        name: 'Helper',
        agentAvatar: existing,
      })
    );
    const newNode = setNodes.mock.calls[0][0]([])[0];
    expect(newNode.data.itemData.agentAvatar).toBe(existing);
  });

  it('does not resolve avatar for non-agent type', () => {
    const { view, setNodes } = makeHarness();
    act(() =>
      view.result.current.handleOpenAddNodeModal({ id: 'e', source: 'a', target: 'b' })
    );
    act(() =>
      view.result.current.handleAddNodeSelection('tool', { name: 'X' })
    );
    const newNode = setNodes.mock.calls[0][0]([])[0];
    expect(newNode.data.itemData.agentAvatar).toBeUndefined();
  });

  it('does not throw when reactFlowInstance is undefined', async () => {
    const { view, setNodes } = makeHarness({ reactFlowInstance: null });
    act(() =>
      view.result.current.handleOpenAddNodeModal({ id: 'e', source: 'a', target: 'b' })
    );
    expect(() =>
      act(() => view.result.current.handleAddNodeSelection('action', null))
    ).not.toThrow();
    await waitFor(() => expect(setNodes).toHaveBeenCalled());
    expect(view.result.current.addNodeEdge).toBeNull();
  });
});
