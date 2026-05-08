import { useMemo } from 'react';

import { buildFlowEdgeStatusMap, getFlowEdgeStatus } from '../normalizers';
import { resolveRelativeHandleSide, resolveRenderableEdgeHandles } from '../utils';

export function useDecoratedGraph({
  nodes,
  edges,
  isExecuting,
  flowExecution,
  handleOpenAddNodeModal,
  handleDeleteNode,
  handleCopyNode,
  handlePlayNode,
  handleAddBranchLeft,
  handleAddBranchRight,
}) {
  const decoratedEdges = useMemo(() => {
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edgeStatusByPath = buildFlowEdgeStatusMap({
      edges,
      events: flowExecution?.events,
    });
    const globalFlowStatus = String(flowExecution?.flowStatus || '')
      .trim()
      .toLowerCase();
    const incomingEdgeCountByTarget = new Map();
    const targetsWithTrackedPath = new Set(
      Object.keys(edgeStatusByPath)
        .map((edgePathKey) => edgePathKey.split('::')[1] || '')
        .filter(Boolean)
    );
    edges.forEach((edge) => {
      const targetNodeId = String(edge?.target || '').trim();
      if (!targetNodeId) {
        return;
      }

      incomingEdgeCountByTarget.set(
        targetNodeId,
        (incomingEdgeCountByTarget.get(targetNodeId) || 0) + 1
      );
    });

    return edges.map((edge) => {
      const sourceNode = nodeById.get(edge.source);
      const targetNode = nodeById.get(edge.target);
      const edgePathKey = `${String(edge?.source || '').trim()}::${String(edge?.target || '').trim()}`;
      const targetNodeId = String(edge?.target || '').trim();
      const hasTrackedIncomingPath = targetsWithTrackedPath.has(targetNodeId);
      const hasMultipleIncomingEdges = (incomingEdgeCountByTarget.get(targetNodeId) || 0) > 1;
      let edgeStatus =
        edgeStatusByPath[edgePathKey] ||
        (hasTrackedIncomingPath && hasMultipleIncomingEdges
          ? 'idle'
          : getFlowEdgeStatus(targetNode?.data?.status));

      if (globalFlowStatus && globalFlowStatus !== 'running' && edgeStatus === 'executing') {
        if (['failed', 'error'].includes(globalFlowStatus)) {
          edgeStatus = 'failed';
        } else {
          edgeStatus = 'completed';
        }
      }

      const { sourceHandle, targetHandle } = resolveRenderableEdgeHandles({
        sourceNode,
        targetNode,
        sourceHandle: edge.sourceHandle,
        targetHandle: edge.targetHandle,
      });

      return {
        ...edge,
        sourceHandle,
        targetHandle,
        'data-status': edgeStatus,
        data: {
          ...edge.data,
          status: edgeStatus,
          isExecuting: isExecuting,
          onRequestInsert: handleOpenAddNodeModal
            ? () =>
                handleOpenAddNodeModal({ id: edge.id, source: edge.source, target: edge.target })
            : undefined,
        },
      };
    });
  }, [
    edges,
    flowExecution?.events,
    flowExecution?.flowStatus,
    handleOpenAddNodeModal,
    isExecuting,
    nodes,
  ]);

  const decoratedNodes = useMemo(() => {
    const nodeById = new Map(nodes.map((node) => [String(node.id), node]));
    const connectedSourceHandlesByNode = new Map();
    const branchSourceHandlePositionsByNode = new Map();

    edges.forEach((edge) => {
      const sourceNodeId = String(edge?.source || '');
      const sourceHandle = String(edge?.sourceHandle || '').trim();
      const sourceNode = nodeById.get(sourceNodeId);
      const targetNodeId = String(edge?.target || '').trim();
      const targetNode = nodeById.get(targetNodeId);

      if (!sourceNodeId || !sourceHandle) {
        return;
      }

      if (!connectedSourceHandlesByNode.has(sourceNodeId)) {
        connectedSourceHandlesByNode.set(sourceNodeId, new Set());
      }

      connectedSourceHandlesByNode.get(sourceNodeId).add(sourceHandle);

      if (['true', 'false', 'approved', 'rejected'].includes(sourceHandle)) {
        if (!branchSourceHandlePositionsByNode.has(sourceNodeId)) {
          branchSourceHandlePositionsByNode.set(sourceNodeId, {});
        }

        branchSourceHandlePositionsByNode.get(sourceNodeId)[sourceHandle] =
          resolveRelativeHandleSide({
            sourceNode,
            targetNode,
          });
      }
    });

    return nodes.map((node, index) => ({
      ...node,
      data: {
        ...node.data,
        nodeIndex: index,
        connectedSourceHandles: Array.from(connectedSourceHandlesByNode.get(String(node.id)) || []),
        branchSourceHandlePositions: branchSourceHandlePositionsByNode.get(String(node.id)) || {},
        onDelete: handleDeleteNode ? () => handleDeleteNode(node.id) : undefined,
        onCopy: handleCopyNode ? () => handleCopyNode(node.id) : undefined,
        onPlay: handlePlayNode ? () => handlePlayNode(node.id) : undefined,
        onAddBranchLeft: handleAddBranchLeft ? () => handleAddBranchLeft(node.id) : undefined,
        onAddBranchRight: handleAddBranchRight ? () => handleAddBranchRight(node.id) : undefined,
      },
    }));
  }, [
    edges,
    handleAddBranchLeft,
    handleAddBranchRight,
    handleCopyNode,
    handleDeleteNode,
    handlePlayNode,
    nodes,
  ]);

  return { decoratedEdges, decoratedNodes };
}
