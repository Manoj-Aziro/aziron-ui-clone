import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowExecutionController } from '../useFlowExecutionController';

const mocks = vi.hoisted(() => ({
  analyzeDependencies: vi.fn(),
  evaluateFormulaExpression: vi.fn(() => 42),
  toFormulaNumber: vi.fn((v) => Number(v) || 0),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('../../utils', () => ({
  analyzeDependencies: mocks.analyzeDependencies,
  evaluateFormulaExpression: mocks.evaluateFormulaExpression,
  toFormulaNumber: mocks.toFormulaNumber,
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

const makeArgs = (overrides = {}) => ({
  isExecuting: false,
  onExecute: null,
  nodes: [],
  edges: [],
  setIsExecutingSidebarOpen: vi.fn(),
  setIsExecuting: vi.fn(),
  setExecutedNodes: vi.fn(),
  setNodes: vi.fn(),
  setCurrentExecutingNode: vi.fn(),
  setSelectedNode: vi.fn(),
  ...overrides,
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe('useFlowExecutionController', () => {
  it('delegates to onExecute when provided', async () => {
    const onExecute = vi.fn().mockResolvedValue(undefined);
    const args = makeArgs({ onExecute });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      await result.current.handleExecuteFlow();
    });
    expect(onExecute).toHaveBeenCalled();
    expect(args.setIsExecuting).not.toHaveBeenCalled();
  });

  it('shows a toast when onExecute throws', async () => {
    const onExecute = vi.fn().mockRejectedValue(new Error('boom'));
    const args = makeArgs({ onExecute });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      await result.current.handleExecuteFlow();
    });
    expect(mocks.toastError).toHaveBeenCalledWith('boom');
  });

  it('uses fallback message when onExecute rejects without a message', async () => {
    const onExecute = vi.fn().mockRejectedValue({});
    const args = makeArgs({ onExecute });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      await result.current.handleExecuteFlow();
    });
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to execute flow');
  });

  it('resolves node-source inputs from a prior node output', async () => {
    const nodes = [
      {
        id: 'src',
        data: { label: 'Source', outputs: { out: { value: 7 } }, inputs: {} },
      },
      {
        id: 'n1',
        data: {
          label: 'Compute',
          inputs: {
            a: { source: 'node', sourceNode: 'src', sourceOutput: 'out', value: 0 },
          },
          outputs: { result: { value: 0 } },
          config: { formula: '{{ input.a }}' },
        },
      },
    ];
    mocks.analyzeDependencies.mockReturnValue({
      executionOrder: ['src', 'n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const args = makeArgs({ nodes });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      const run = result.current.handleExecuteFlow();
      await vi.runAllTimersAsync();
      await run;
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Flow execution completed');
  });

  it('returns early if already executing with no onExecute', async () => {
    const args = makeArgs({ isExecuting: true, onExecute: null });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      await result.current.handleExecuteFlow();
    });
    expect(args.setIsExecuting).not.toHaveBeenCalled();
  });

  it('aborts on cyclic dependencies', async () => {
    mocks.analyzeDependencies.mockReturnValue({
      executionOrder: [],
      hasCycle: true,
      unresolvedNodeIds: ['x', 'y'],
    });
    const args = makeArgs({ nodes: [{ id: 'x', data: {} }] });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      await result.current.handleExecuteFlow();
    });
    expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining('cyclic dependencies'));
  });

  it('runs the local executor across nodes with a formula', async () => {
    const nodes = [
      {
        id: 'n1',
        data: {
          label: 'Compute',
          inputs: {
            a: { source: 'manual', value: 5 },
            b: { source: 'node', sourceNode: 'src', sourceOutput: 'out' },
          },
          outputs: { result: { value: 0 } },
          config: { formula: '{{ input.a }} + {{ nodes.src.outputs.out }}' },
        },
      },
    ];
    mocks.analyzeDependencies.mockReturnValue({
      executionOrder: ['n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const args = makeArgs({ nodes });
    const { result } = renderHook(() => useFlowExecutionController(args));

    const promise = act(async () => {
      const run = result.current.handleExecuteFlow();
      await vi.runAllTimersAsync();
      await run;
    });
    await promise;

    expect(args.setIsExecuting).toHaveBeenCalledWith(true);
    expect(args.setExecutedNodes).toHaveBeenCalled();
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Flow execution completed');
  });

  it('aborts when execution order does not cover all nodes', async () => {
    mocks.analyzeDependencies.mockReturnValue({
      executionOrder: ['a'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const args = makeArgs({
      nodes: [
        { id: 'a', data: {} },
        { id: 'b', data: {} },
      ],
    });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      await result.current.handleExecuteFlow();
    });
    expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining('cyclic dependencies'));
  });

  it('skips terminal nodes and runs nodes without a formula', async () => {
    const nodes = [
      { id: 't', data: { label: 'Terminal', isTerminal: true } },
      { id: 'n1', data: { label: 'Plain', inputs: {}, outputs: {} } },
    ];
    mocks.analyzeDependencies.mockReturnValue({
      executionOrder: ['t', 'n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const args = makeArgs({ nodes });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      const run = result.current.handleExecuteFlow();
      await vi.runAllTimersAsync();
      await run;
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Flow execution completed');
    // terminal node should not be among executed nodes setter calls' new entries
    expect(args.setExecutedNodes).toHaveBeenCalled();
  });

  it('falls back to input.value when source node output is missing', async () => {
    const nodes = [
      {
        id: 'n1',
        data: {
          label: 'Compute',
          inputs: {
            a: { source: 'node', sourceNode: 'ghost', sourceOutput: 'nope', value: 'fallback' },
          },
          outputs: { result: { value: 0 } },
          config: { formula: '{{ input.a }}' },
        },
      },
    ];
    mocks.analyzeDependencies.mockReturnValue({
      executionOrder: ['n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const args = makeArgs({ nodes });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      const run = result.current.handleExecuteFlow();
      await vi.runAllTimersAsync();
      await run;
    });
    expect(mocks.evaluateFormulaExpression).toHaveBeenCalled();
  });

  it('updates the selected node when it is the currently executing node', async () => {
    const nodes = [{ id: 'n1', data: { label: 'Sel', inputs: {}, outputs: {} } }];
    mocks.analyzeDependencies.mockReturnValue({
      executionOrder: ['n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const args = makeArgs({ nodes });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      const run = result.current.handleExecuteFlow();
      await vi.runAllTimersAsync();
      await run;
    });
    // exercise the setSelectedNode updater functions for both matching and non-matching prev
    const updaters = args.setSelectedNode.mock.calls.map((c) => c[0]);
    expect(updaters.length).toBeGreaterThan(0);
    const matching = updaters[0]({ id: 'n1', data: {} });
    expect(matching.data.status).toBeDefined();
    const nonMatching = updaters[0]({ id: 'other', data: {} });
    expect(nonMatching.id).toBe('other');
    // null prev path
    expect(updaters[0](null)).toBeNull();
  });

  it('invokes the state updater callbacks passed to setters', async () => {
    const nodes = [
      {
        id: 'n1',
        data: {
          label: 'Compute',
          status: 'Idle',
          inputs: {},
          outputs: { result: { value: 0 } },
          config: { formula: '1+1' },
        },
      },
    ];
    mocks.analyzeDependencies.mockReturnValue({
      executionOrder: ['n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const args = makeArgs({ nodes });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      const run = result.current.handleExecuteFlow();
      await vi.runAllTimersAsync();
      await run;
    });

    // setNodes updaters: reset-to-idle, set-executing, set-completed
    const nodeUpdaters = args.setNodes.mock.calls
      .map((c) => c[0])
      .filter((u) => typeof u === 'function');
    expect(nodeUpdaters.length).toBeGreaterThan(0);
    nodeUpdaters.forEach((u) => {
      const out = u(nodes);
      expect(Array.isArray(out)).toBe(true);
      // also exercise with a non-matching node id list
      u([{ id: 'other', data: { status: 'Idle' } }]);
    });

    // setExecutedNodes updater appends to previous list
    const execUpdater = args.setExecutedNodes.mock.calls
      .map((c) => c[0])
      .find((u) => typeof u === 'function');
    expect(execUpdater([])).toHaveLength(1);

    // setSelectedNode updaters for matching, non-matching and null prev
    const selUpdaters = args.setSelectedNode.mock.calls.map((c) => c[0]);
    selUpdaters.forEach((u) => {
      u({ id: 'n1', data: {} });
      u({ id: 'zzz', data: {} });
      expect(u(null)).toBeNull();
    });
  });

  it('handles formula evaluation errors gracefully', async () => {
    mocks.evaluateFormulaExpression.mockImplementationOnce(() => {
      throw new Error('bad formula');
    });
    const nodes = [
      {
        id: 'n1',
        data: {
          label: 'Compute',
          inputs: {},
          outputs: { result: { value: 0 } },
          config: { formula: '1 + 1' },
        },
      },
    ];
    mocks.analyzeDependencies.mockReturnValue({
      executionOrder: ['n1'],
      hasCycle: false,
      unresolvedNodeIds: [],
    });
    const args = makeArgs({ nodes });
    const { result } = renderHook(() => useFlowExecutionController(args));
    await act(async () => {
      const run = result.current.handleExecuteFlow();
      await vi.runAllTimersAsync();
      await run;
    });
    expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining('Error in Compute'));
  });
});
