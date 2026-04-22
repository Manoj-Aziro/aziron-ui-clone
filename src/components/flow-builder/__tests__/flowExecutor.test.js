import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

import { useFlowExecutionController } from '../hooks/useFlowExecutionController';

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('../utils', async () => {
  const actual = await vi.importActual('../utils');
  return {
    ...actual,
    analyzeDependencies: vi.fn(),
  };
});

import { analyzeDependencies } from '../utils';
import { toast } from 'sonner';

describe('useFlowExecutionController', () => {
  it('handles onExecute mode and reports failures', async () => {
    const onExecute = vi.fn().mockRejectedValue(new Error('boom'));
    const hook = renderHook(() =>
      useFlowExecutionController({
        isExecuting: false,
        onExecute,
        nodes: [],
        edges: [],
        setIsExecutingSidebarOpen: vi.fn(),
        setIsExecuting: vi.fn(),
        setExecutedNodes: vi.fn(),
        setNodes: vi.fn(),
        setCurrentExecutingNode: vi.fn(),
        setSelectedNode: vi.fn(),
      })
    );

    await hook.result.current.handleExecuteFlow();

    expect(onExecute).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith('boom');
  });

  it('prevents execution for cyclic flows and surfaces an error', async () => {
    analyzeDependencies.mockReturnValue({
      hasCycle: true,
      unresolvedNodeIds: ['x', 'y'],
      executionOrder: [],
      parallelGroups: [],
    });

    const setIsExecutingSidebarOpen = vi.fn();
    const setIsExecuting = vi.fn();
    const setCurrentExecutingNode = vi.fn();

    const hook = renderHook(() =>
      useFlowExecutionController({
        isExecuting: false,
        onExecute: null,
        nodes: [
          { id: 'x', data: {} },
          { id: 'y', data: {} },
        ],
        edges: [{ source: 'x', target: 'y' }],
        setIsExecutingSidebarOpen,
        setIsExecuting,
        setExecutedNodes: vi.fn(),
        setNodes: vi.fn(),
        setCurrentExecutingNode,
        setSelectedNode: vi.fn(),
      })
    );

    await hook.result.current.handleExecuteFlow();

    expect(setIsExecuting).toHaveBeenCalledWith(false);
    expect(setCurrentExecutingNode).toHaveBeenCalledWith(null);
    expect(toast.error).toHaveBeenCalledWith(
      'Cannot execute flow with cyclic dependencies. Nodes involved: x, y.'
    );
  });

  it('completes local execution path and reports success', async () => {
    analyzeDependencies.mockReturnValue({
      hasCycle: false,
      unresolvedNodeIds: [],
      executionOrder: ['input-1'],
    });

    const nodes = [
      {
        id: 'input-1',
        data: {
          isTerminal: false,
          label: 'Input',
          inputs: {},
          outputs: { result: { value: 1 } },
          config: {},
        },
      },
    ];

    const setNodes = vi.fn((updater) => {
      if (typeof updater === 'function') {
        return updater(nodes);
      }
      return updater;
    });
    const setExecutedNodes = vi.fn((updater) => {
      if (typeof updater === 'function') {
        return updater([]);
      }
      return updater;
    });

    const hook = renderHook(() =>
      useFlowExecutionController({
        isExecuting: false,
        onExecute: null,
        nodes,
        edges: [],
        setIsExecutingSidebarOpen: vi.fn(),
        setIsExecuting: vi.fn(),
        setExecutedNodes,
        setNodes,
        setCurrentExecutingNode: vi.fn(),
        setSelectedNode: vi.fn(),
      })
    );

    await hook.result.current.handleExecuteFlow();

    expect(setNodes).toHaveBeenCalled();
    expect(setExecutedNodes).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Flow execution completed');
  });
});
