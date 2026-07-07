import { useState, useEffect, useMemo, useRef } from 'react';
import { normalizeFlowStatusFromExecution } from '../normalizers';

const getNodeStreamStatus = ({ nodeId, nodeStatuses, flowStatus, currentNodeId }) =>
  nodeStatuses[nodeId] ||
  (flowStatus === 'running' && currentNodeId === nodeId ? 'Executing' : null);

const syncFlowNode = (node, syncContext) => {
  const streamStatus = getNodeStreamStatus({ ...syncContext, nodeId: node.id });
  const streamExecutionDetails = syncContext.nodeExecutionDetailsMap[node.id] || null;
  const previousExecutionEventId = node.data?.executionDetails?.eventId || null;
  const nextExecutionEventId = streamExecutionDetails?.eventId || null;
  const hasExecutionDetailsChanged = previousExecutionEventId !== nextExecutionEventId;
  const hasStatusChanged = Boolean(streamStatus) && node.data?.status !== streamStatus;

  if (!hasStatusChanged && !hasExecutionDetailsChanged) {
    return { node, changed: false };
  }

  return {
    changed: true,
    node: {
      ...node,
      data: {
        ...node.data,
        status: streamStatus || node.data?.status || 'Idle',
        executionDetails: streamExecutionDetails,
      },
    },
  };
};

const syncFlowNodes = (nodes, syncContext) => {
  let hasChanges = false;
  const nextNodes = nodes.map((node) => {
    const result = syncFlowNode(node, syncContext);
    hasChanges = hasChanges || result.changed;
    return result.node;
  });

  return hasChanges ? nextNodes : nodes;
};

const syncSelectedFlowNode = (previous, syncContext) => {
  if (!previous) {
    return previous;
  }

  return syncFlowNode(previous, syncContext).node;
};

/**
 * Keeps canvas node statuses in sync with live Redux flow execution events.
 *
 * @param {object} params
 * @param {object|null} params.flowExecution  - Redux flow execution slice for this flow
 * @param {Function} params.setNodes          - ReactFlow setNodes
 * @param {Function} params.setSelectedNode   - local state setter
 * @param {string|null} params.chatInspectedNodeId - node opened from the chat timeline
 * @returns {{ isExecuting, setIsExecuting, currentExecutingNode, setCurrentExecutingNode }}
 */
export function useFlowNodeSync({
  flowExecution,
  setNodes,
  setSelectedNode,
  chatInspectedNodeId = null,
}) {
  const [isExecuting, setIsExecuting] = useState(false);
  const [currentExecutingNode, setCurrentExecutingNode] = useState(null);

  const lastExecutionIdRef = useRef(null);
  const statusSyncTimeoutRef = useRef(null);

  const nodeExecutionDetailsMap = useMemo(
    () => flowExecution?.nodeDetails || {},
    [flowExecution?.nodeDetails]
  );

  // Reset all node statuses to Idle when a new execution starts
  useEffect(() => {
    const executionId = flowExecution?.executionId || null;
    if (!executionId) {
      if (!lastExecutionIdRef.current) {
        return;
      }

      lastExecutionIdRef.current = null;

      setNodes((nds) =>
        nds.map((node) => ({
          ...node,
          data: {
            ...node.data,
            status: 'Idle',
            executionDetails: null,
            chatHighlightedFromChat: false,
          },
        }))
      );

      setSelectedNode((previous) => {
        if (!previous) {
          return previous;
        }
        return {
          ...previous,
          data: {
            ...previous.data,
            status: 'Idle',
            executionDetails: null,
            chatHighlightedFromChat: false,
          },
        };
      });
      return;
    }

    if (lastExecutionIdRef.current === executionId) {
      return;
    }

    lastExecutionIdRef.current = executionId;

    setNodes((nds) =>
      nds.map((node) => ({
        ...node,
        data: {
          ...node.data,
          status: 'Idle',
          executionDetails: null,
          chatHighlightedFromChat: false,
        },
      }))
    );

    setSelectedNode((previous) => {
      if (!previous) {
        return previous;
      }
      return {
        ...previous,
        data: {
          ...previous.data,
          status: 'Idle',
          executionDetails: null,
          chatHighlightedFromChat: false,
        },
      };
    });
  }, [flowExecution?.executionId, setNodes, setSelectedNode]);

  // Sync node status from Redux stream events with a small debounce buffer
  useEffect(() => {
    const nodeStatuses = flowExecution?.nodeStatuses || {};
    const flowStatus = flowExecution?.flowStatus || '';
    const currentNodeId = flowExecution?.currentNode || '';
    const hasNodeExecutionDetails = Object.keys(nodeExecutionDetailsMap).length > 0;

    if (!Object.keys(nodeStatuses).length && !currentNodeId && !hasNodeExecutionDetails) {
      return;
    }

    if (statusSyncTimeoutRef.current) {
      globalThis.clearTimeout(statusSyncTimeoutRef.current);
    }

    // Small buffer makes stream transitions feel fluid instead of jumpy.
    statusSyncTimeoutRef.current = globalThis.setTimeout(() => {
      const syncContext = {
        nodeStatuses,
        flowStatus,
        currentNodeId,
        nodeExecutionDetailsMap,
      };
      setNodes((nds) => syncFlowNodes(nds, syncContext));
      setSelectedNode((previous) => syncSelectedFlowNode(previous, syncContext));
    }, 140);

    return () => {
      if (statusSyncTimeoutRef.current) {
        globalThis.clearTimeout(statusSyncTimeoutRef.current);
        statusSyncTimeoutRef.current = null;
      }
    };
  }, [
    flowExecution?.currentNode,
    flowExecution?.flowStatus,
    flowExecution?.nodeStatuses,
    nodeExecutionDetailsMap,
    setNodes,
    setSelectedNode,
  ]);

  useEffect(() => {
    const inspectedNodeId = String(chatInspectedNodeId || '').trim();

    setNodes((nds) => {
      let hasChanges = false;
      const nextNodes = nds.map((node) => {
        const shouldHighlight = Boolean(inspectedNodeId) && String(node.id) === inspectedNodeId;
        const currentlyHighlighted = Boolean(node.data?.chatHighlightedFromChat);

        if (currentlyHighlighted === shouldHighlight) {
          return node;
        }

        hasChanges = true;
        return {
          ...node,
          data: { ...node.data, chatHighlightedFromChat: shouldHighlight },
        };
      });

      return hasChanges ? nextNodes : nds;
    });
  }, [chatInspectedNodeId, setNodes]);

  // Sync isExecuting / currentExecutingNode from flow lifecycle events
  useEffect(() => {
    const flowStatus = normalizeFlowStatusFromExecution(flowExecution?.flowStatus);
    const timeoutId = globalThis.setTimeout(() => {
      if (!flowExecution?.executionId || !flowStatus || flowStatus === 'idle') {
        setIsExecuting(false);
        setCurrentExecutingNode(null);
        return;
      }

      if (flowStatus === 'running') {
        setIsExecuting(true);
        return;
      }

      if (['completed', 'failed', 'cancelled'].includes(flowStatus)) {
        setIsExecuting(false);
        setCurrentExecutingNode(null);
      }
    }, 0);

    return () => {
      globalThis.clearTimeout(timeoutId);
    };
  }, [flowExecution?.executionId, flowExecution?.flowStatus]);

  return {
    isExecuting,
    setIsExecuting,
    currentExecutingNode,
    setCurrentExecutingNode,
    nodeExecutionDetailsMap,
  };
}
