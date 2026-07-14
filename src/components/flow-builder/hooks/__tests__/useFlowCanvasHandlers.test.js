import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useFlowCanvasHandlers } from '../useFlowCanvasHandlers';

vi.mock('@xyflow/react', () => ({
  addEdge: (edge, cur) => [...cur, edge],
}));

const toastMock = vi.hoisted(() => ({
  info: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: toastMock }));

const utilsMock = vi.hoisted(() => ({
  validation: true,
}));
vi.mock('../../utils', () => ({
  buildNode: vi.fn((type, position, extra) => ({
    id: `built-${type}`,
    position,
    data: { nodeType: type, label: type, ...(extra?.data || {}) },
  })),
  defaultEdgeOptions: { type: 'smoothstep' },
  generateId: (p) => `${p}-id`,
  validateConnection: vi.fn(() => utilsMock.validation),
}));

vi.mock('../useFlowNodeInsertion', () => ({
  useFlowNodeInsertion: () => ({
    addNodeEdge: 'addNodeEdge',
    addBranchMode: 'addBranchMode',
    handleAddBranchLeft: vi.fn(),
    handleAddBranchRight: vi.fn(),
    handleOpenAddNodeModal: vi.fn(),
    handleAddBranchSelection: vi.fn(),
    handleAddNodeSelection: vi.fn(),
    handleCloseNodeDialog: vi.fn(),
  }),
}));

const NODES = [
  { id: 'n1', position: { x: 0, y: 0 }, data: { nodeType: 'agent', label: 'Agent 1' } },
];
const EDGES = [{ id: 'e1', source: 'n1', target: 'n2' }];

function setup(overrides = {}) {
  const setNodes = vi.fn();
  const setEdges = vi.fn();
  const setSelectedNode = vi.fn();
  const clearSelectedNode = vi.fn();
  const hook = renderHook(() =>
    useFlowCanvasHandlers({
      nodes: NODES,
      edges: EDGES,
      setNodes,
      setEdges,
      pageMode: 'edit',
      setSelectedNode,
      clearSelectedNode,
      ...overrides,
    })
  );
  return { hook, setNodes, setEdges, setSelectedNode, clearSelectedNode };
}

describe('useFlowCanvasHandlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    utilsMock.validation = true;
  });

  it('exposes forwarded insertion handlers', () => {
    const { hook } = setup();
    expect(hook.result.current.addNodeEdge).toBe('addNodeEdge');
    expect(typeof hook.result.current.handleOpenAddNodeModal).toBe('function');
  });

  it('handleInit stores reactflow instance', () => {
    const { hook } = setup();
    act(() => hook.result.current.handleInit({ id: 'instance' }));
    expect(hook.result.current.reactFlowInstance).toEqual({ id: 'instance' });
  });

  it('onConnect adds an edge when valid', () => {
    const { hook, setEdges } = setup();
    act(() => hook.result.current.onConnect({ source: 'n1', target: 'n3' }));
    expect(setEdges).toHaveBeenCalled();
    const updater = setEdges.mock.calls[0][0];
    expect(updater([]).length).toBe(1);
  });

  it('onConnect shows mapped error message for branch-occupied', () => {
    utilsMock.validation = 'branch-occupied';
    const { hook, setEdges } = setup();
    act(() => hook.result.current.onConnect({ source: 'n1', target: 'n1' }));
    expect(toastMock.error).toHaveBeenCalledWith(
      expect.stringContaining('branch is already mapped')
    );
    expect(setEdges).not.toHaveBeenCalled();
  });

  it('onConnect falls back to generic error for unknown validation', () => {
    utilsMock.validation = 'mystery';
    const { hook } = setup();
    act(() => hook.result.current.onConnect({ source: 'n1', target: 'n2' }));
    expect(toastMock.error).toHaveBeenCalledWith('Unable to create this connection.');
  });

  it('handleDrop ignores drops when not in edit mode', () => {
    const { hook, setNodes } = setup({ pageMode: 'view' });
    const event = { preventDefault: vi.fn(), dataTransfer: { getData: vi.fn() } };
    act(() => hook.result.current.handleDrop(event));
    expect(setNodes).not.toHaveBeenCalled();
  });

  it('handleDrop errors when type cannot be determined', () => {
    const { hook } = setup();
    const event = {
      preventDefault: vi.fn(),
      dataTransfer: { getData: vi.fn(() => '') },
    };
    act(() => hook.result.current.handleDrop(event));
    expect(toastMock.error).toHaveBeenCalledWith('Unable to determine node type.');
  });

  it('handleDrop returns silently when no reactflow instance', () => {
    const { hook, setNodes } = setup();
    const event = {
      preventDefault: vi.fn(),
      dataTransfer: { getData: vi.fn(() => 'agent') },
    };
    act(() => hook.result.current.handleDrop(event));
    expect(setNodes).not.toHaveBeenCalled();
  });

  it('handleDrop creates a node when instance is set', () => {
    const { hook, setNodes } = setup();
    act(() =>
      hook.result.current.handleInit({
        screenToFlowPosition: ({ x, y }) => ({ x, y }),
      })
    );
    const event = {
      preventDefault: vi.fn(),
      clientX: 10,
      clientY: 20,
      dataTransfer: { getData: (k) => (k === 'application/reactflow' ? 'agent' : '') },
    };
    act(() => hook.result.current.handleDrop(event));
    expect(setNodes).toHaveBeenCalled();
    const updater = setNodes.mock.calls[0][0];
    expect(updater([]).length).toBe(1);
  });

  it('handleDragOver sets copy drop effect', () => {
    const { hook } = setup();
    const event = { preventDefault: vi.fn(), dataTransfer: {} };
    act(() => hook.result.current.handleDragOver(event));
    expect(event.dataTransfer.dropEffect).toBe('copy');
  });

  it('handleDeleteNode removes node and related edges', () => {
    const { hook, setNodes, setEdges, clearSelectedNode } = setup();
    act(() => hook.result.current.handleDeleteNode('n1'));
    expect(setNodes.mock.calls[0][0](NODES)).toEqual([]);
    expect(setEdges.mock.calls[0][0](EDGES)).toEqual([]);
    expect(clearSelectedNode).toHaveBeenCalled();
    expect(toastMock.success).toHaveBeenCalledWith('Node deleted.');
  });

  it('handleCopyNode duplicates an existing node', () => {
    const { hook, setNodes } = setup();
    act(() => hook.result.current.handleCopyNode('n1'));
    expect(setNodes).toHaveBeenCalled();
    expect(toastMock.success).toHaveBeenCalledWith('Node duplicated.');
  });

  it('handleCopyNode does nothing for unknown node', () => {
    const { hook, setNodes } = setup();
    act(() => hook.result.current.handleCopyNode('missing'));
    expect(setNodes).not.toHaveBeenCalled();
  });

  it('handlePlayNode shows info toast for found node', () => {
    const { hook } = setup();
    act(() => hook.result.current.handlePlayNode('n1'));
    expect(toastMock.info).toHaveBeenCalledWith('Running: Agent 1');
  });

  it('handlePlayNode no-ops for missing node', () => {
    const { hook } = setup();
    act(() => hook.result.current.handlePlayNode('missing'));
    expect(toastMock.info).not.toHaveBeenCalled();
  });

  it('handleUpdateNode replaces node and selects it', () => {
    const { hook, setNodes, setSelectedNode } = setup();
    const updated = { id: 'n1', data: { label: 'Updated' } };
    act(() => hook.result.current.handleUpdateNode(updated));
    expect(setNodes.mock.calls[0][0](NODES)[0]).toBe(updated);
    expect(setSelectedNode).toHaveBeenCalledWith(updated);
  });
});
