import { describe, expect, it, vi } from 'vitest';

import {
  canNodeExecute,
  estimateFlowDuration,
  exampleCalculationExecutor,
  executeFlow,
} from '../flowExecutor';

vi.mock('../utils', async () => {
  const actual = await vi.importActual('../utils');
  return {
    ...actual,
    analyzeDependencies: vi.fn(),
  };
});

import { analyzeDependencies } from '../utils';

describe('flowExecutor', () => {
  it('executes parallel and sequential groups in dependency order', async () => {
    analyzeDependencies.mockReturnValue({
      hasCycle: false,
      unresolvedNodeIds: [],
      executionOrder: ['a', 'b', 'c'],
      parallelGroups: [
        { nodes: ['a', 'b'], canRunInParallel: true },
        { nodes: ['c'], canRunInParallel: false },
      ],
    });

    const nodes = [
      { id: 'a', data: { inputs: { x: { source: 'user', value: 2 } } } },
      { id: 'b', data: { inputs: { y: { source: 'global', value: 5 } } } },
      {
        id: 'c',
        data: {
          inputs: {
            sum: { source: 'node', sourceNode: 'a', sourceOutput: 'result' },
            y: { source: 'node', sourceNode: 'b', sourceOutput: 'result' },
          },
        },
      },
    ];

    const executeNode = vi.fn(async (node, inputs) => {
      if (node.id === 'a') return { result: inputs.x + 1 };
      if (node.id === 'b') return { result: inputs.y * 2 };
      return { result: inputs.sum + inputs.y };
    });
    const onProgress = vi.fn();

    const result = await executeFlow(nodes, [], executeNode, onProgress);

    expect(executeNode).toHaveBeenCalledTimes(3);
    expect(result.status).toBe('completed');
    expect(result.executionOrder).toEqual(['a', 'b', 'c']);
    expect(result.nodeResults.c.outputs.result).toBe(13);
    expect(onProgress).toHaveBeenCalledWith(
      expect.objectContaining({ nodeId: 'c', status: 'completed' })
    );
  });

  it('throws when dependency analysis detects a cycle', async () => {
    analyzeDependencies.mockReturnValue({
      hasCycle: true,
      unresolvedNodeIds: ['x', 'y'],
      executionOrder: [],
      parallelGroups: [],
    });

    await expect(executeFlow([], [], vi.fn(), vi.fn())).rejects.toThrow(
      'Flow contains cyclic dependencies and cannot execute. Nodes involved: x, y.'
    );
  });

  it('tracks failed node execution and rejects', async () => {
    analyzeDependencies.mockReturnValue({
      hasCycle: false,
      unresolvedNodeIds: [],
      executionOrder: ['f'],
      parallelGroups: [{ nodes: ['f'], canRunInParallel: false }],
    });

    const nodes = [{ id: 'f', data: { inputs: {} } }];
    const executeNode = vi.fn(async () => {
      throw new Error('boom');
    });
    const onProgress = vi.fn();

    await expect(executeFlow(nodes, [], executeNode, onProgress)).rejects.toThrow('boom');
    expect(onProgress).toHaveBeenCalledWith(
      expect.objectContaining({ nodeId: 'f', status: 'failed' })
    );
  });

  it('validates dependencies for canNodeExecute', () => {
    const node = { id: 'n2', data: { dependencies: ['n0', 'n1'] } };
    const results = new Map([
      ['n0', { status: 'completed' }],
      ['n1', { status: 'completed' }],
    ]);

    expect(canNodeExecute(node, results)).toBe(true);

    results.set('n1', { status: 'failed' });
    expect(canNodeExecute(node, results)).toBe(false);
  });

  it('estimates duration using max timeout per parallel group', () => {
    analyzeDependencies.mockReturnValue({
      parallelGroups: [{ nodes: ['a', 'b'] }, { nodes: ['c'] }],
    });

    const nodes = [
      { id: 'a', data: { config: { timeout: 2000 } } },
      { id: 'b', data: { config: { timeout: 5000 } } },
      { id: 'c', data: { config: { timeout: 1000 } } },
    ];

    expect(estimateFlowDuration(nodes, [])).toBe(6000);
  });

  it('executes exampleCalculationExecutor operations', async () => {
    const add = await exampleCalculationExecutor(
      { data: { config: { operation: 'add' } } },
      { a: 2, b: 3 }
    );
    const divide = await exampleCalculationExecutor(
      { data: { config: { operation: 'divide' } } },
      { inputValue: 10, divisor: 2 }
    );
    const fallback = await exampleCalculationExecutor(
      { data: { config: { operation: 'unknown' } } },
      {}
    );

    expect(add.result).toBe(5);
    expect(divide.result).toBe(5);
    expect(fallback.result).toBe(0);
  });
});
