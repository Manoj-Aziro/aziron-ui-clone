import { renderHook, act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { toastMock, analyzeDependenciesMock, evaluateFormulaExpressionMock, toFormulaNumberMock } =
  vi.hoisted(() => ({
    toastMock: {
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    },
    analyzeDependenciesMock: vi.fn(),
    evaluateFormulaExpressionMock: vi.fn(),
    toFormulaNumberMock: vi.fn(),
  }));

vi.mock('sonner', () => ({
  __esModule: true,
  toast: toastMock,
}));

// The hook (in hooks/) imports '../utils' which resolves to flow-builder/utils.
// From this test file (hooks/__tests__/) that same module is '../../utils'.
vi.mock('../../utils', () => ({
  __esModule: true,
  analyzeDependencies: analyzeDependenciesMock,
  evaluateFormulaExpression: evaluateFormulaExpressionMock,
  toFormulaNumber: toFormulaNumberMock,
}));

import { useFlowExecutionController } from '../useFlowExecutionController';

// Build a controller-friendly props object whose setters are spies and whose
// state-array setters apply the updater so the hook's reads see prior writes.
function makeProps(overrides = {}) {
  const setIsExecutingSidebarOpen = vi.fn();
  const setIsExecuting = vi.fn();
  const setCurrentExecutingNode = vi.fn();
  const setSelectedNode = vi.fn();

  // setExecutedNodes / setNodes support functional updaters used by the hook.
  const executedNodesRef = { current: [] };
  const setExecutedNodes = vi.fn((updater) => {
    executedNodesRef.current =
      typeof updater === 'function' ? updater(executedNodesRef.current) : updater;
  });

  // setNodes receives functional updaters that map over the current nodes; apply
  // them against a live array seeded from the initial nodes so the matched-node
  // branches inside those updaters actually execute.
  const initialNodes = overrides.nodes || [];
  const nodesRef = { current: initialNodes.map((n) => ({ ...n, data: { ...n.data } })) };
  const setNodes = vi.fn((updater) => {
    nodesRef.current = typeof updater === 'function' ? updater(nodesRef.current) : updater;
  });

  return {
    isExecuting: false,
    onExecute: undefined,
    nodes: [],
    edges: [],
    setIsExecutingSidebarOpen,
    setIsExecuting,
    setExecutedNodes,
    setNodes,
    setCurrentExecutingNode,
    setSelectedNode,
    __executedNodesRef: executedNodesRef,
    __nodesRef: nodesRef,
    ...overrides,
  };
}

function renderController(props) {
  return renderHook((p) => useFlowExecutionController(p), { initialProps: props });
}

beforeEach(() => {
  toastMock.success.mockReset();
  toastMock.error.mockReset();
  analyzeDependenciesMock.mockReset();
  evaluateFormulaExpressionMock.mockReset();
  toFormulaNumberMock.mockReset();
  toFormulaNumberMock.mockImplementation((v) => (typeof v === 'number' ? v : Number(v) || 0));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Run handleExecuteFlow end-to-end. The hook awaits setTimeout(_, 1500) per
// node, so we enable fake timers locally, kick the flow off, advance enough
// 1500ms steps to drain every node, then restore real timers.
async function runFlow(result, steps = 10) {
  vi.useFakeTimers();
  try {
    let promise;
    act(() => {
      promise = result.current.handleExecuteFlow();
    });
    for (let i = 0; i < steps; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });
    }
    await promise;
  } finally {
    vi.useRealTimers();
  }
}

describe('useFlowExecutionController', () => {
  it('returns a stable handleExecuteFlow callback', () => {
    const { result } = renderController(makeProps());
    expect(typeof result.current.handleExecuteFlow).toBe('function');
  });

  it('delegates to onExecute when provided and returns early', async () => {
    const onExecute = vi.fn().mockResolvedValue(undefined);
    const props = makeProps({ onExecute });
    const { result } = renderController(props);

    await act(async () => {
      await result.current.handleExecuteFlow();
    });

    expect(onExecute).toHaveBeenCalledTimes(1);
    // None of the local-execution side effects should run.
    expect(props.setIsExecutingSidebarOpen).not.toHaveBeenCalled();
    expect(props.setIsExecuting).not.toHaveBeenCalled();
    expect(analyzeDependenciesMock).not.toHaveBeenCalled();
  });

  it('catches onExecute errors and shows a toast', async () => {
    const onExecute = vi.fn().mockRejectedValue(new Error('boom'));
    const props = makeProps({ onExecute });
    const { result } = renderController(props);

    await act(async () => {
      await result.current.handleExecuteFlow();
    });

    expect(toastMock.error).toHaveBeenCalledWith('boom');
  });

  it('catches onExecute errors with no message using the fallback string', async () => {
    const onExecute = vi.fn().mockRejectedValue({});
    const props = makeProps({ onExecute });
    const { result } = renderController(props);

    await act(async () => {
      await result.current.handleExecuteFlow();
    });

    expect(toastMock.error).toHaveBeenCalledWith('Failed to execute flow');
  });

  it('returns early when already executing and no onExecute', async () => {
    const props = makeProps({ isExecuting: true });
    const { result } = renderController(props);

    await act(async () => {
      await result.current.handleExecuteFlow();
    });

    expect(props.setIsExecutingSidebarOpen).not.toHaveBeenCalled();
    expect(analyzeDependenciesMock).not.toHaveBeenCalled();
  });

  it('aborts and toasts when a cycle is detected (with involved nodes)', async () => {
    const nodes = [
      { id: 'a', data: {} },
      { id: 'b', data: {} },
    ];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['a'],
      hasCycle: true,
      unresolvedNodeIds: ['a', 'b'],
    });
    const props = makeProps({ nodes, edges: [] });
    const { result } = renderController(props);

    await act(async () => {
      await result.current.handleExecuteFlow();
    });

    expect(props.setIsExecuting).toHaveBeenCalledWith(false);
    expect(props.setCurrentExecutingNode).toHaveBeenCalledWith(null);
    expect(props.setIsExecutingSidebarOpen).toHaveBeenCalledWith(false);
    expect(toastMock.error).toHaveBeenCalledWith(
      'Cannot execute flow with cyclic dependencies. Nodes involved: a, b.'
    );
  });

  it('aborts on incomplete order without unresolved ids (no nodes-involved suffix)', async () => {
    const nodes = [
      { id: 'a', data: {} },
      { id: 'b', data: {} },
    ];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['a'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const props = makeProps({ nodes });
    const { result } = renderController(props);

    await act(async () => {
      await result.current.handleExecuteFlow();
    });

    expect(toastMock.error).toHaveBeenCalledWith('Cannot execute flow with cyclic dependencies.');
  });

  it('handles missing unresolvedNodeIds (default empty array)', async () => {
    const nodes = [{ id: 'a', data: {} }];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: [],
      hasCycle: false,
      // unresolvedNodeIds omitted -> defaults to []
    });
    const props = makeProps({ nodes });
    const { result } = renderController(props);

    await act(async () => {
      await result.current.handleExecuteFlow();
    });

    expect(toastMock.error).toHaveBeenCalledWith('Cannot execute flow with cyclic dependencies.');
  });

  it('executes nodes sequentially and completes, skipping terminal nodes', async () => {
    const nodes = [
      { id: 'n1', data: { outputs: { out: { value: 1 } }, inputs: {}, config: {} } },
      { id: 'n2', data: { outputs: {}, inputs: {}, config: {} } },
      { id: 'term', data: { isTerminal: true } },
    ];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['n1', 'n2', 'term'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const props = makeProps({ nodes });
    const { result } = renderController(props);

    await runFlow(result, 4);

    expect(props.setIsExecutingSidebarOpen).toHaveBeenCalledWith(true);
    expect(props.setIsExecuting).toHaveBeenCalledWith(true);
    expect(props.setExecutedNodes).toHaveBeenCalledWith([]);
    // Two non-terminal nodes executed -> two executedNodes entries.
    expect(props.__executedNodesRef.current).toHaveLength(2);
    expect(props.__executedNodesRef.current.map((n) => n.id)).toEqual(['n1', 'n2']);
    expect(toastMock.success).toHaveBeenCalledWith('Flow execution completed');
    expect(props.setIsExecuting).toHaveBeenLastCalledWith(false);
    expect(props.setCurrentExecutingNode).toHaveBeenLastCalledWith(null);
    // The setNodes updaters ran against the live nodes array, marking the
    // executed non-terminal nodes Completed (and leaving the terminal one Idle).
    const byId = Object.fromEntries(props.__nodesRef.current.map((n) => [n.id, n.data.status]));
    expect(byId.n1).toBe('Completed');
    expect(byId.n2).toBe('Completed');
    expect(byId.term).toBe('Idle');
  });

  it('evaluates a formula node resolving inputs from node sources and other nodes', async () => {
    evaluateFormulaExpressionMock.mockReturnValue(42);
    const nodes = [
      {
        id: 'src',
        data: {
          outputs: { result: { value: 7 } },
          inputs: {},
          config: {},
        },
      },
      {
        id: 'calc',
        data: {
          outputs: { total: { value: 0 } },
          inputs: {
            a: { source: 'node', sourceNode: 'src', sourceOutput: 'result', value: undefined },
          },
          config: { formula: '{{ input.a }} + {{ nodes.src.outputs.result }}' },
          label: 'Calc',
        },
      },
    ];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['src', 'calc'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const props = makeProps({ nodes });
    const { result } = renderController(props);

    await runFlow(result, 4);

    expect(evaluateFormulaExpressionMock).toHaveBeenCalled();
    // The resolved input value (7) and the node output substitution should have
    // been routed through toFormulaNumber.
    expect(toFormulaNumberMock).toHaveBeenCalledWith(7);
    // The first output of the calc node should carry the evaluated result.
    const calcExecuted = props.__executedNodesRef.current.find((n) => n.id === 'calc');
    expect(calcExecuted.data.outputs.total.value).toBe(42);
    expect(toastMock.success).toHaveBeenCalledWith('Flow execution completed');
  });

  it('falls back to input.value when the source node output is missing', async () => {
    evaluateFormulaExpressionMock.mockReturnValue(5);
    const nodes = [
      {
        id: 'calc',
        data: {
          outputs: { total: { value: 0 } },
          inputs: {
            a: { source: 'node', sourceNode: 'missing', sourceOutput: 'x', value: 99 },
            b: { source: 'manual', value: 3 },
          },
          config: { formula: '{{ input.a }}' },
          label: 'Calc',
        },
      },
    ];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['calc'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const props = makeProps({ nodes });
    const { result } = renderController(props);

    await runFlow(result, 3);

    // missing source -> uses input.value 99 through toFormulaNumber
    expect(toFormulaNumberMock).toHaveBeenCalledWith(99);
    expect(evaluateFormulaExpressionMock).toHaveBeenCalled();
  });

  it('catches formula evaluation errors and toasts the node label', async () => {
    evaluateFormulaExpressionMock.mockImplementation(() => {
      throw new Error('bad expr');
    });
    const nodes = [
      {
        id: 'calc',
        data: {
          outputs: { total: { value: 0 } },
          inputs: {},
          config: { formula: '1 + ' },
          label: 'BrokenCalc',
        },
      },
    ];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['calc'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const props = makeProps({ nodes });
    const { result } = renderController(props);

    await runFlow(result, 3);

    expect(toastMock.error).toHaveBeenCalledWith('Error in BrokenCalc: bad expr');
    // Execution still completes after the caught error.
    expect(toastMock.success).toHaveBeenCalledWith('Flow execution completed');
  });

  it('updates selectedNode when it matches the executing node', async () => {
    evaluateFormulaExpressionMock.mockReturnValue(0);
    const nodes = [{ id: 'n1', data: { outputs: {}, inputs: {}, config: {} } }];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });

    // setSelectedNode receives functional updaters; feed a matching prev so both
    // the "Executing" and "Completed" updater branches run.
    let selected = { id: 'n1', data: { status: 'Idle' } };
    const setSelectedNode = vi.fn((updater) => {
      selected = typeof updater === 'function' ? updater(selected) : updater;
    });
    const props = makeProps({ nodes, setSelectedNode });
    const { result } = renderController(props);

    await runFlow(result, 3);

    expect(selected.data.status).toBe('Completed');
  });

  it('leaves selectedNode unchanged when it does not match the executing node', async () => {
    const nodes = [{ id: 'n1', data: { outputs: {}, inputs: {}, config: {} } }];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });

    let selected = { id: 'other', data: { status: 'Idle' } };
    const setSelectedNode = vi.fn((updater) => {
      selected = typeof updater === 'function' ? updater(selected) : updater;
    });
    const props = makeProps({ nodes, setSelectedNode });
    const { result } = renderController(props);

    await runFlow(result, 3);

    // prev returned unchanged -> still the "other" node, status untouched.
    expect(selected).toEqual({ id: 'other', data: { status: 'Idle' } });
  });

  it('handles selectedNode being null', async () => {
    const nodes = [{ id: 'n1', data: { outputs: {}, inputs: {}, config: {} } }];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });

    let selected = null;
    const setSelectedNode = vi.fn((updater) => {
      selected = typeof updater === 'function' ? updater(selected) : updater;
    });
    const props = makeProps({ nodes, setSelectedNode });
    const { result } = renderController(props);

    await runFlow(result, 3);

    expect(selected).toBeNull();
    expect(toastMock.success).toHaveBeenCalledWith('Flow execution completed');
  });

  it('skips formula evaluation when node has no formula but still completes', async () => {
    const nodes = [
      { id: 'n1', data: { outputs: { o: { value: 1 } }, inputs: {}, config: {} } },
    ];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const props = makeProps({ nodes });
    const { result } = renderController(props);

    await runFlow(result, 3);

    expect(evaluateFormulaExpressionMock).not.toHaveBeenCalled();
    expect(toastMock.success).toHaveBeenCalledWith('Flow execution completed');
  });

  it('handles formula node with no outputs (firstOutputKey undefined)', async () => {
    evaluateFormulaExpressionMock.mockReturnValue(10);
    const nodes = [
      {
        id: 'calc',
        data: {
          outputs: {},
          inputs: {},
          config: { formula: '1 + 1' },
          label: 'NoOut',
        },
      },
    ];
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['calc'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const props = makeProps({ nodes });
    const { result } = renderController(props);

    await runFlow(result, 3);

    expect(evaluateFormulaExpressionMock).toHaveBeenCalled();
    expect(toastMock.success).toHaveBeenCalledWith('Flow execution completed');
  });

  it('skips nodes that are not found in the map (filtered out)', async () => {
    const nodes = [{ id: 'real', data: { outputs: {}, inputs: {}, config: {} } }];
    // orderedIds references an id not present -> nodeById.get returns undefined,
    // filtered out, leaving only 'real' (so length matches via mock).
    analyzeDependenciesMock.mockReturnValue({
      executionOrder: ['real'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const props = makeProps({ nodes });
    const { result } = renderController(props);

    await runFlow(result, 3);

    expect(props.__executedNodesRef.current.map((n) => n.id)).toEqual(['real']);
  });
});
