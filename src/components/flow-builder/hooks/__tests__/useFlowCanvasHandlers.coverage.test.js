import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// ── Mocks ────────────────────────────────────────────────────────────────────
vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  },
}));

// Keep the real module (utils.js needs MarkerType at load) and only override
// addEdge with a lightweight implementation matching its semantics.
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    addEdge: vi.fn((edge, edges) => edges.concat(edge)),
  };
});

import { toast } from 'sonner';
import { addEdge } from '@xyflow/react';
import { useFlowCanvasHandlers } from '../useFlowCanvasHandlers';

// ── Helpers ──────────────────────────────────────────────────────────────────
function makeNode(id, overrides = {}) {
  return {
    id,
    position: { x: 0, y: 0 },
    data: { nodeType: 'agent', label: `Label ${id}`, ...(overrides.data || {}) },
    ...overrides,
  };
}

function setup(custom = {}) {
  const setNodes = vi.fn();
  const setEdges = vi.fn();
  const setSelectedNode = vi.fn();
  const clearSelectedNode = vi.fn();

  const props = {
    nodes: custom.nodes ?? [],
    edges: custom.edges ?? [],
    setNodes: custom.setNodes ?? setNodes,
    setEdges: custom.setEdges ?? setEdges,
    pageMode: custom.pageMode ?? 'edit',
    setSelectedNode: custom.setSelectedNode ?? setSelectedNode,
    clearSelectedNode: custom.hasOwnProperty('clearSelectedNode')
      ? custom.clearSelectedNode
      : clearSelectedNode,
  };

  const view = renderHook((p) => useFlowCanvasHandlers(p), { initialProps: props });
  return { view, props, setNodes, setEdges, setSelectedNode, clearSelectedNode };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useFlowCanvasHandlers', () => {
  it('exposes the full handler surface', () => {
    const { view } = setup();
    const api = view.result.current;
    expect(api.reactFlowInstance).toBeNull();
    [
      'handleInit',
      'onConnect',
      'handleDrop',
      'handleDragOver',
      'handleDeleteNode',
      'handleCopyNode',
      'handlePlayNode',
      'handleUpdateNode',
      'addNodeEdge',
      'addBranchMode',
      'handleAddBranchLeft',
      'handleAddBranchRight',
      'handleOpenAddNodeModal',
      'handleAddBranchSelection',
      'handleAddNodeSelection',
      'handleCloseNodeDialog',
    ].forEach((key) => expect(key in api).toBe(true));
  });

  it('handleInit stores the react flow instance', () => {
    const { view } = setup();
    const instance = { screenToFlowPosition: vi.fn() };
    act(() => view.result.current.handleInit(instance));
    expect(view.result.current.reactFlowInstance).toBe(instance);
  });

  // ── onConnect ──────────────────────────────────────────────────────────────
  describe('onConnect', () => {
    it('adds a valid edge', () => {
      const nodes = [makeNode('a'), makeNode('b')];
      const { view, setEdges } = setup({ nodes, edges: [] });
      act(() =>
        view.result.current.onConnect({ source: 'a', target: 'b' })
      );
      expect(setEdges).toHaveBeenCalledTimes(1);
      // run the updater fn it was given
      const updater = setEdges.mock.calls[0][0];
      const result = updater([]);
      expect(addEdge).toHaveBeenCalled();
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({ source: 'a', target: 'b' });
      expect(result[0].id).toMatch(/^edge/);
      expect(result[0].data.mappings).toEqual([]);
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('rejects self-connection with specific message', () => {
      const nodes = [makeNode('a')];
      const { view, setEdges } = setup({ nodes });
      act(() => view.result.current.onConnect({ source: 'a', target: 'a' }));
      expect(toast.error).toHaveBeenCalledWith('You cannot connect a node to itself.');
      expect(setEdges).not.toHaveBeenCalled();
    });

    it('rejects duplicate connection', () => {
      const nodes = [makeNode('a'), makeNode('b')];
      const edges = [{ source: 'a', target: 'b', sourceHandle: 'source', targetHandle: 'target' }];
      const { view } = setup({ nodes, edges });
      act(() => view.result.current.onConnect({ source: 'a', target: 'b' }));
      expect(toast.error).toHaveBeenCalledWith('This connection already exists.');
    });

    it('rejects connecting out of a terminal node', () => {
      const nodes = [
        makeNode('term', { data: { isTerminal: true, nodeType: 'rca_complete' } }),
        makeNode('b'),
      ];
      const { view } = setup({ nodes });
      act(() => view.result.current.onConnect({ source: 'term', target: 'b' }));
      expect(toast.error).toHaveBeenCalledWith('RCA Complete cannot have outgoing edges.');
    });

    it('rejects connecting into a starter node', () => {
      const nodes = [
        makeNode('a'),
        makeNode('start', { data: { isStarter: true, nodeType: 'trigger_api' } }),
      ];
      const { view } = setup({ nodes });
      act(() => view.result.current.onConnect({ source: 'a', target: 'start' }));
      expect(toast.error).toHaveBeenCalledWith('Trigger API cannot accept incoming edges.');
    });

    it('rejects an already-mapped exclusive branch handle', () => {
      const nodes = [
        makeNode('cond', { data: { nodeType: 'if_else' } }),
        makeNode('b'),
        makeNode('c'),
      ];
      const edges = [{ source: 'cond', target: 'b', sourceHandle: 'true' }];
      const { view } = setup({ nodes, edges });
      act(() =>
        view.result.current.onConnect({ source: 'cond', target: 'c', sourceHandle: 'true' })
      );
      expect(toast.error).toHaveBeenCalledWith(
        'This branch is already mapped. Remove the existing connection first.'
      );
    });

    it('falls back to a generic message for unknown validation codes', () => {
      // missing source/target → validateConnection returns 'missing' (no mapped message)
      const { view } = setup({ nodes: [] });
      act(() => view.result.current.onConnect({ source: '', target: '' }));
      expect(toast.error).toHaveBeenCalledWith('Unable to create this connection.');
    });
  });

  // ── handleDrop / handleDragOver ──────────────────────────────────────────────
  describe('handleDrop', () => {
    function makeDropEvent(type, transferOverrides = {}) {
      const dataTransfer = {
        getData: vi.fn((key) => {
          if (key === 'application/reactflow') return type ?? '';
          if (key === 'text/plain') return transferOverrides.textPlain ?? '';
          return '';
        }),
        dropEffect: '',
        ...transferOverrides,
      };
      return {
        preventDefault: vi.fn(),
        clientX: 100,
        clientY: 200,
        dataTransfer,
      };
    }

    it('does nothing when not in edit mode', () => {
      const { view, setNodes } = setup({ pageMode: 'view' });
      const event = makeDropEvent('agent');
      act(() => view.result.current.handleDrop(event));
      expect(event.preventDefault).toHaveBeenCalled();
      expect(setNodes).not.toHaveBeenCalled();
    });

    it('errors when type cannot be determined', () => {
      const { view, setNodes } = setup({ pageMode: 'edit' });
      const event = makeDropEvent('');
      act(() => view.result.current.handleDrop(event));
      expect(toast.error).toHaveBeenCalledWith('Unable to determine node type.');
      expect(setNodes).not.toHaveBeenCalled();
    });

    it('returns silently when no react flow instance is set (type present)', () => {
      const { view, setNodes } = setup({ pageMode: 'edit' });
      const event = makeDropEvent('agent');
      act(() => view.result.current.handleDrop(event));
      // type was present so no error toast, but no instance → bail out
      expect(toast.error).not.toHaveBeenCalled();
      expect(setNodes).not.toHaveBeenCalled();
    });

    it('creates a node at the projected position when instance is ready', () => {
      const screenToFlowPosition = vi.fn(() => ({ x: 5, y: 6 }));
      const { view, setNodes } = setup({ pageMode: 'edit' });
      act(() => view.result.current.handleInit({ screenToFlowPosition }));
      const event = makeDropEvent('agent');
      act(() => view.result.current.handleDrop(event));
      expect(screenToFlowPosition).toHaveBeenCalledWith({ x: 100, y: 200 });
      expect(setNodes).toHaveBeenCalledTimes(1);
      const updater = setNodes.mock.calls[0][0];
      const result = updater([]);
      expect(result).toHaveLength(1);
      expect(result[0].data.nodeType).toBe('agent');
      expect(result[0].position).toEqual({ x: 5, y: 6 });
    });

    it('falls back to text/plain transfer data', () => {
      const screenToFlowPosition = vi.fn(() => ({ x: 0, y: 0 }));
      const { view, setNodes } = setup({ pageMode: 'edit' });
      act(() => view.result.current.handleInit({ screenToFlowPosition }));
      const event = makeDropEvent('', { textPlain: 'calculation' });
      act(() => view.result.current.handleDrop(event));
      expect(setNodes).toHaveBeenCalledTimes(1);
      const result = setNodes.mock.calls[0][0]([]);
      expect(result[0].data.nodeType).toBe('calculation');
    });

    it('surfaces buildNode/setNodes errors via toast', () => {
      const screenToFlowPosition = vi.fn(() => ({ x: 0, y: 0 }));
      const throwingSetNodes = vi.fn(() => {
        throw new Error('boom');
      });
      const { view } = setup({ pageMode: 'edit', setNodes: throwingSetNodes });
      act(() => view.result.current.handleInit({ screenToFlowPosition }));
      const event = makeDropEvent('agent');
      act(() => view.result.current.handleDrop(event));
      expect(toast.error).toHaveBeenCalledWith('boom');
    });

    it('handleDragOver prevents default and sets copy effect', () => {
      const { view } = setup();
      const event = { preventDefault: vi.fn(), dataTransfer: { dropEffect: '' } };
      act(() => view.result.current.handleDragOver(event));
      expect(event.preventDefault).toHaveBeenCalled();
      expect(event.dataTransfer.dropEffect).toBe('copy');
    });
  });

  // ── Node CRUD ────────────────────────────────────────────────────────────────
  describe('node CRUD', () => {
    it('handleDeleteNode removes node + its edges and clears selection', () => {
      const { view, setNodes, setEdges, clearSelectedNode } = setup();
      act(() => view.result.current.handleDeleteNode('n1'));

      const nodesUpdater = setNodes.mock.calls[0][0];
      expect(nodesUpdater([{ id: 'n1' }, { id: 'n2' }])).toEqual([{ id: 'n2' }]);

      const edgesUpdater = setEdges.mock.calls[0][0];
      expect(
        edgesUpdater([
          { source: 'n1', target: 'x' },
          { source: 'a', target: 'n1' },
          { source: 'a', target: 'b' },
        ])
      ).toEqual([{ source: 'a', target: 'b' }]);

      expect(clearSelectedNode).toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith('Node deleted.');
    });

    it('handleDeleteNode tolerates a missing clearSelectedNode', () => {
      const { view } = setup({ clearSelectedNode: undefined });
      expect(() => act(() => view.result.current.handleDeleteNode('n1'))).not.toThrow();
      expect(toast.success).toHaveBeenCalledWith('Node deleted.');
    });

    it('handleCopyNode duplicates an existing node offset by 50px', () => {
      const source = makeNode('s', {
        position: { x: 10, y: 20 },
        data: { nodeType: 'agent', label: 'Src' },
      });
      const { view, setNodes } = setup({ nodes: [source] });
      act(() => view.result.current.handleCopyNode('s'));
      expect(setNodes).toHaveBeenCalledTimes(1);
      const result = setNodes.mock.calls[0][0]([source]);
      expect(result).toHaveLength(2);
      const clone = result[1];
      expect(clone.position).toEqual({ x: 60, y: 70 });
      expect(clone.data.nodeType).toBe('agent');
      expect(clone.id).not.toBe('s');
      expect(toast.success).toHaveBeenCalledWith('Node duplicated.');
    });

    it('handleCopyNode is a no-op when node is not found', () => {
      const { view, setNodes } = setup({ nodes: [makeNode('s')] });
      act(() => view.result.current.handleCopyNode('missing'));
      expect(setNodes).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('handlePlayNode toasts the running label for an existing node', () => {
      const { view } = setup({ nodes: [makeNode('p', { data: { label: 'My Node' } })] });
      act(() => view.result.current.handlePlayNode('p'));
      expect(toast.info).toHaveBeenCalledWith('Running: My Node');
    });

    it('handlePlayNode does nothing for a missing node', () => {
      const { view } = setup({ nodes: [makeNode('p')] });
      act(() => view.result.current.handlePlayNode('nope'));
      expect(toast.info).not.toHaveBeenCalled();
    });

    it('handleUpdateNode replaces a node and selects it', () => {
      const { view, setNodes, setSelectedNode } = setup();
      const updated = { id: 'u1', data: { label: 'Updated' } };
      act(() => view.result.current.handleUpdateNode(updated));

      const updater = setNodes.mock.calls[0][0];
      expect(updater([{ id: 'u1', data: { label: 'old' } }, { id: 'u2' }])).toEqual([
        updated,
        { id: 'u2' },
      ]);
      expect(setSelectedNode).toHaveBeenCalledWith(updated);
    });
  });

  // ── Forwarded insertion handlers ─────────────────────────────────────────────
  describe('forwarded node-insertion handlers', () => {
    it('handleAddBranchLeft / Right toggle addBranchMode', () => {
      const { view } = setup({ nodes: [makeNode('a')] });
      act(() => view.result.current.handleAddBranchLeft('a'));
      expect(view.result.current.addBranchMode).toEqual({ nodeId: 'a', direction: 'left' });

      act(() => view.result.current.handleAddBranchRight('a'));
      expect(view.result.current.addBranchMode).toEqual({ nodeId: 'a', direction: 'right' });
    });

    it('handleOpenAddNodeModal sets addNodeEdge', () => {
      const { view } = setup();
      const meta = { id: 'e1', source: 'a', target: 'b' };
      act(() => view.result.current.handleOpenAddNodeModal(meta));
      expect(view.result.current.addNodeEdge).toEqual(meta);
    });

    it('handleCloseNodeDialog clears both insertion states', () => {
      const { view } = setup({ nodes: [makeNode('a')] });
      act(() => view.result.current.handleOpenAddNodeModal({ id: 'e1', source: 'a', target: 'b' }));
      act(() => view.result.current.handleAddBranchLeft('a'));
      act(() => view.result.current.handleCloseNodeDialog());
      expect(view.result.current.addNodeEdge).toBeNull();
      expect(view.result.current.addBranchMode).toBeNull();
    });

    it('handleAddBranchSelection inserts a node + edge then clears the branch mode', () => {
      const rafSpy = vi
        .spyOn(window, 'requestAnimationFrame')
        .mockImplementation((cb) => {
          cb();
          return 1;
        });
      const fitView = vi.fn();
      const source = makeNode('a', { position: { x: 100, y: 100 } });
      const { view, setNodes, setEdges } = setup({ nodes: [source] });
      act(() => view.result.current.handleInit({ fitView }));
      act(() => view.result.current.handleAddBranchRight('a'));
      act(() => view.result.current.handleAddBranchSelection('agent', null));

      expect(setNodes).toHaveBeenCalled();
      expect(setEdges).toHaveBeenCalled();
      expect(view.result.current.addBranchMode).toBeNull();
      expect(fitView).toHaveBeenCalledWith({ padding: 0.2, includeHiddenNodes: true });
      rafSpy.mockRestore();
    });

    it('handleAddNodeSelection splits an edge into two around the new node', () => {
      const rafSpy = vi
        .spyOn(window, 'requestAnimationFrame')
        .mockImplementation((cb) => {
          cb();
          return 1;
        });
      const source = makeNode('a', { position: { x: 0, y: 0 } });
      const target = makeNode('b', { position: { x: 200, y: 0 } });
      const { view, setNodes, setEdges } = setup({ nodes: [source, target] });
      act(() => view.result.current.handleInit({ fitView: vi.fn() }));
      act(() =>
        view.result.current.handleOpenAddNodeModal({ id: 'e1', source: 'a', target: 'b' })
      );
      act(() => view.result.current.handleAddNodeSelection('calculation', null));

      expect(setNodes).toHaveBeenCalled();
      // edge updater should drop e1 and add two new edges
      const edgesUpdater = setEdges.mock.calls.at(-1)[0];
      const out = edgesUpdater([{ id: 'e1', source: 'a', target: 'b' }]);
      expect(out.find((e) => e.id === 'e1')).toBeUndefined();
      expect(out).toHaveLength(2);
      expect(view.result.current.addNodeEdge).toBeNull();
      rafSpy.mockRestore();
    });
  });
});
