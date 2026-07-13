import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowNodeSync } from '../hooks/useFlowNodeSync';

describe('useFlowNodeSync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('resets node and selected state to Idle when execution changes and when cleared', async () => {
    let nodes = [
      { id: 'n1', data: { status: 'Executing', executionDetails: { eventId: 'evt-1' } } },
    ];
    let selectedNode = {
      id: 'n1',
      data: { status: 'Executing', executionDetails: { eventId: 'evt-1' } },
    };

    const setNodes = vi.fn((updater) => {
      nodes = updater(nodes);
    });
    const setSelectedNode = vi.fn((updater) => {
      selectedNode = updater(selectedNode);
    });

    const { rerender } = renderHook(
      ({ flowExecution }) => useFlowNodeSync({ flowExecution, setNodes, setSelectedNode }),
      {
        initialProps: {
          flowExecution: {
            executionId: 'exec-1',
            flowStatus: 'running',
            nodeStatuses: {},
            nodeDetails: {},
          },
        },
      }
    );

    expect(nodes[0].data.status).toBe('Idle');
    expect(selectedNode.data.status).toBe('Idle');

    rerender({
      flowExecution: {
        executionId: null,
        flowStatus: '',
        nodeStatuses: {},
        nodeDetails: {},
      },
    });

    expect(nodes[0].data.status).toBe('Idle');
    expect(nodes[0].data.executionDetails).toBeNull();
    expect(selectedNode.data.executionDetails).toBeNull();
  });

  it('syncs stream statuses/details and updates isExecuting lifecycle', async () => {
    let nodes = [
      { id: 'n1', data: { status: 'Idle', executionDetails: null } },
      { id: 'n2', data: { status: 'Idle', executionDetails: null } },
    ];
    let selectedNode = { id: 'n1', data: { status: 'Idle', executionDetails: null } };

    const setNodes = vi.fn((updater) => {
      nodes = updater(nodes);
    });
    const setSelectedNode = vi.fn((updater) => {
      selectedNode = updater(selectedNode);
    });

    const { result, rerender } = renderHook(
      ({ flowExecution }) => useFlowNodeSync({ flowExecution, setNodes, setSelectedNode }),
      {
        initialProps: {
          flowExecution: {
            executionId: 'exec-2',
            flowStatus: 'running',
            currentNode: 'n1',
            nodeStatuses: { n2: 'Completed' },
            nodeDetails: {
              n1: { eventId: 'e1', output: 'ok' },
            },
          },
        },
      }
    );

    await act(async () => {
      vi.advanceTimersByTime(140);
    });

    expect(nodes.find((n) => n.id === 'n1').data.status).toBe('Executing');
    expect(nodes.find((n) => n.id === 'n2').data.status).toBe('Completed');
    expect(selectedNode.data.executionDetails).toEqual(expect.objectContaining({ eventId: 'e1' }));

    await act(async () => {
      vi.advanceTimersByTime(0);
    });

    expect(result.current.isExecuting).toBe(true);

    rerender({
      flowExecution: {
        executionId: 'exec-2',
        flowStatus: 'completed',
        currentNode: '',
        nodeStatuses: { n1: 'Completed' },
        nodeDetails: { n1: { eventId: 'e2' } },
      },
    });

    await act(async () => {
      vi.advanceTimersByTime(140);
      vi.advanceTimersByTime(0);
    });

    expect(result.current.isExecuting).toBe(false);
    expect(result.current.currentExecutingNode).toBeNull();
    expect(result.current.nodeExecutionDetailsMap).toEqual({ n1: { eventId: 'e2' } });
  });

  it('marks the node opened from chat without changing execution status', async () => {
    let nodes = [
      { id: 'n1', data: { status: 'Completed', executionDetails: null } },
      { id: 'n2', data: { status: 'Idle', executionDetails: null } },
    ];
    let selectedNode = null;

    const setNodes = vi.fn((updater) => {
      nodes = updater(nodes);
    });
    const setSelectedNode = vi.fn((updater) => {
      selectedNode = updater(selectedNode);
    });

    const { rerender } = renderHook(
      ({ chatInspectedNodeId }) =>
        useFlowNodeSync({
          flowExecution: null,
          setNodes,
          setSelectedNode,
          chatInspectedNodeId,
        }),
      {
        initialProps: { chatInspectedNodeId: 'n1' },
      }
    );

    expect(nodes.find((node) => node.id === 'n1').data.chatHighlightedFromChat).toBe(true);
    expect(nodes.find((node) => node.id === 'n1').data.status).toBe('Completed');
    expect(nodes.find((node) => node.id === 'n2').data.chatHighlightedFromChat).toBeFalsy();

    rerender({ chatInspectedNodeId: null });

    expect(nodes.find((node) => node.id === 'n1').data.chatHighlightedFromChat).toBe(false);
    expect(selectedNode).toBeNull();
  });
});
