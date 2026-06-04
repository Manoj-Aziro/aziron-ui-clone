import { useState, useEffect, useMemo, useRef } from 'react';
import { normalizeFlowStatusFromExecution } from '../normalizers';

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
      window.clearTimeout(statusSyncTimeoutRef.current);
    }

    // Small buffer makes stream transitions feel fluid instead of jumpy.
    statusSyncTimeoutRef.current = window.setTimeout(() => {
      setNodes((nds) => {
        let hasChanges = false;
        const nextNodes = nds.map((node) => {
          const streamStatus =
            nodeStatuses[node.id] ||
            (flowStatus === 'running' && currentNodeId === node.id ? 'Executing' : null);
          const streamExecutionDetails = nodeExecutionDetailsMap[node.id] || null;
          const previousExecutionEventId = node.data?.executionDetails?.eventId || null;
          const nextExecutionEventId = streamExecutionDetails?.eventId || null;
          const hasExecutionDetailsChanged = previousExecutionEventId !== nextExecutionEventId;

          const hasStatusChanged = Boolean(streamStatus) && node.data?.status !== streamStatus;
          if (!hasStatusChanged && !hasExecutionDetailsChanged) {
            return node;
          }

          hasChanges = true;
          return {
            ...node,
            data: {
              ...node.data,
              status: streamStatus || node.data?.status || 'Idle',
              executionDetails: streamExecutionDetails,
            },
          };
        });

        return hasChanges ? nextNodes : nds;
      });

      setSelectedNode((previous) => {
        if (!previous) {
          return previous;
        }

        const selectedStatus =
          nodeStatuses[previous.id] ||
          (flowStatus === 'running' && currentNodeId === previous.id ? 'Executing' : null);
        const selectedExecutionDetails = nodeExecutionDetailsMap[previous.id] || null;
        const previousEventId = previous.data?.executionDetails?.eventId || null;
        const nextEventId = selectedExecutionDetails?.eventId || null;
        const hasExecutionDetailsChanged = previousEventId !== nextEventId;
        const hasStatusChanged =
          Boolean(selectedStatus) && previous.data?.status !== selectedStatus;

        if (!hasStatusChanged && !hasExecutionDetailsChanged) {
          return previous;
        }

        return {
          ...previous,
          data: {
            ...previous.data,
            status: selectedStatus || previous.data?.status || 'Idle',
            executionDetails: selectedExecutionDetails,
          },
        };
      });
    }, 140);

    return () => {
      if (statusSyncTimeoutRef.current) {
        window.clearTimeout(statusSyncTimeoutRef.current);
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
          // If activating, also ensure selected is set
          if (shouldHighlight && !node.selected) {
            hasChanges = true;
            return { ...node, selected: true, data: { ...node.data, chatHighlightedFromChat: true } };
          }
          return node;
        }

        hasChanges = true;
        // When clearing, only remove chatHighlightedFromChat — do not force deselect
        if (!shouldHighlight) {
          return { ...node, data: { ...node.data, chatHighlightedFromChat: false } };
        }
        return {
          ...node,
          selected: true,
          data: { ...node.data, chatHighlightedFromChat: true },
        };
      });

      return hasChanges ? nextNodes : nds;
    });
  }, [chatInspectedNodeId, setNodes]);

  // Sync isExecuting / currentExecutingNode from flow lifecycle events
  useEffect(() => {
    const flowStatus = normalizeFlowStatusFromExecution(flowExecution?.flowStatus);
    const timeoutId = window.setTimeout(() => {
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
      window.clearTimeout(timeoutId);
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
