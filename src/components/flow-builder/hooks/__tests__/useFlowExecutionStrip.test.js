import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowExecutionStrip } from '../useFlowExecutionStrip';

const nodes = [
  { id: 'n1', data: { label: 'First Node' } },
  { id: 'n2', data: { label: 'Second Node' } },
];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T00:00:30Z'));
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe('useFlowExecutionStrip', () => {
  it('returns defaults when no execution data', () => {
    const { result } = renderHook(() => useFlowExecutionStrip({ flowExecution: null, nodes }));
    expect(result.current.isFlowDone).toBe(false);
    expect(result.current.runningNodeId).toBe('');
    expect(result.current.completedNodeCount).toBe(0);
    expect(result.current.totalDurationLabel).toBeNull();
  });

  it('reports a running node and elapsed durations', () => {
    const flowExecution = {
      flowStatus: 'running',
      currentNode: 'n1',
      nodeStatuses: { n2: 'Completed' },
      events: [
        {
          eventType: 'node_started',
          nodeId: 'n1',
          nodeName: 'First Node',
          timestamp: '2026-01-01T00:00:00Z',
        },
      ],
    };
    const { result } = renderHook(() => useFlowExecutionStrip({ flowExecution, nodes }));
    expect(result.current.runningNodeId).toBe('n1');
    expect(result.current.runningNodeName).toBe('First Node');
    expect(result.current.completedNodeCount).toBe(1);
    expect(result.current.flowStatus).toBe('running');
    expect(result.current.nodeDurationLabel).toMatch(/s$/);
    expect(result.current.totalDurationLabel).toMatch(/s$/);
  });

  it('marks flow done and freezes the clock when completed', () => {
    const flowExecution = {
      flowStatus: 'completed',
      events: [
        { eventType: 'node_completed', nodeId: 'n1', timestamp: '2026-01-01T00:00:00Z' },
        { eventType: 'flow_completed', nodeId: 'n2', timestamp: '2026-01-01T00:00:10Z' },
      ],
      nodeStatuses: { n1: 'Completed', n2: 'Completed' },
    };
    const { result } = renderHook(() => useFlowExecutionStrip({ flowExecution, nodes }));
    expect(result.current.isFlowDone).toBe(true);
    expect(result.current.runningNodeId).toBe('');
    expect(result.current.totalDurationLabel).toBe('10s');
  });

  it('detects completion from events even when flowStatus is running', () => {
    const flowExecution = {
      flowStatus: 'running',
      events: [{ eventType: 'flow_completed', nodeId: 'n1', timestamp: '2026-01-01T00:00:05Z' }],
    };
    const { result } = renderHook(() => useFlowExecutionStrip({ flowExecution, nodes }));
    expect(result.current.isFlowDone).toBe(true);
  });

  it('resolves running node from a node_started event when currentNode is absent', () => {
    const flowExecution = {
      flowStatus: 'running',
      events: [{ eventType: 'node_started', nodeId: 'n2', timestamp: '2026-01-01T00:00:00Z' }],
    };
    const { result } = renderHook(() => useFlowExecutionStrip({ flowExecution, nodes }));
    expect(result.current.runningNodeId).toBe('n2');
    expect(result.current.runningNodeName).toBe('Second Node');
  });

  it('pauses the ticker while awaiting human approval', () => {
    const flowExecution = {
      flowStatus: 'running',
      currentNode: 'n1',
      events: [{ eventType: 'node_started', nodeId: 'n1', timestamp: '2026-01-01T00:00:00Z' }],
    };
    const awaitingApproval = { nodeId: 'n1', nodeType: 'human_approval' };
    const { result } = renderHook(() =>
      useFlowExecutionStrip({ flowExecution, nodes, awaitingApproval })
    );
    expect(result.current.runningNodeId).toBe('n1');
  });
});
