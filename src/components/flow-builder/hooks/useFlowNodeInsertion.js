import { useCallback, useState } from 'react';

import { getAgentAvatar } from '@/utils/agent-assets';
import { generateId, buildNode, buildNodeDataFromSelection, defaultEdgeOptions } from '../utils';

export function useFlowNodeInsertion({ nodes, setNodes, setEdges, reactFlowInstance }) {
  const [addNodeEdge, setAddNodeEdge] = useState(null);
  const [addBranchMode, setAddBranchMode] = useState(null);
  const [agentSearch, setAgentSearch] = useState('');

  const handleAddBranchLeft = useCallback((nodeId) => {
    setAddBranchMode({ nodeId, direction: 'left' });
  }, []);

  const handleAddBranchRight = useCallback((nodeId) => {
    setAddBranchMode({ nodeId, direction: 'right' });
  }, []);

  const handleOpenAddNodeModal = useCallback((edgeMeta) => {
    if (!edgeMeta) {
      return;
    }

    setAddNodeEdge(edgeMeta);
  }, []);

  const closeAddNodeModal = useCallback(() => {
    setAddNodeEdge(null);
  }, []);

  const handleAddBranchSelection = useCallback(
    (type, itemData = null) => {
      if (!addBranchMode) {
        return;
      }

      const sourceNode = nodes.find((node) => node.id === addBranchMode.nodeId);
      if (!sourceNode) {
        return;
      }

      const offset = addBranchMode.direction === 'left' ? -300 : 300;
      const position = {
        x: sourceNode.position.x + offset,
        y: sourceNode.position.y,
      };

      const resolvedItemData =
        type === 'agent' && itemData && !itemData.agentAvatar
          ? { ...itemData, agentAvatar: getAgentAvatar(itemData) }
          : itemData;

      const { nodeType, nodeData } = buildNodeDataFromSelection(type, resolvedItemData);
      const newNode = buildNode(nodeType, position, { data: nodeData });
      setNodes((current) => current.concat(newNode));

      const newEdge =
        addBranchMode.direction === 'left'
          ? { id: generateId('edge'), source: newNode.id, target: sourceNode.id }
          : { id: generateId('edge'), source: sourceNode.id, target: newNode.id };

      setEdges((currentEdges) => currentEdges.concat({ ...defaultEdgeOptions, ...newEdge }));

      setAddBranchMode(null);
      window.requestAnimationFrame(() =>
        reactFlowInstance?.fitView?.({ padding: 0.2, includeHiddenNodes: true })
      );
    },
    [addBranchMode, nodes, reactFlowInstance, setEdges, setNodes]
  );

  const handleAddNodeSelection = useCallback(
    (type, itemData = null) => {
      if (!addNodeEdge) {
        return;
      }

      const sourceNode =
        nodes.find((node) => node.id === addNodeEdge.source) ||
        reactFlowInstance?.getNode?.(addNodeEdge.source);
      const targetNode =
        nodes.find((node) => node.id === addNodeEdge.target) ||
        reactFlowInstance?.getNode?.(addNodeEdge.target);

      const position = {
        x: ((sourceNode?.position?.x ?? 0) + (targetNode?.position?.x ?? 0)) / 2,
        y: ((sourceNode?.position?.y ?? 0) + (targetNode?.position?.y ?? 0)) / 2,
      };

      const resolvedItemData =
        type === 'agent' && itemData && !itemData.agentAvatar
          ? { ...itemData, agentAvatar: getAgentAvatar(itemData) }
          : itemData;

      const { nodeType, nodeData } = buildNodeDataFromSelection(type, resolvedItemData);
      const newNode = buildNode(nodeType, position, { data: nodeData });
      setNodes((current) => current.concat(newNode));
      setEdges((currentEdges) => {
        const filteredEdges = currentEdges.filter((edge) => edge.id !== addNodeEdge.id);

        const newEdges = [
          { id: generateId('edge'), source: addNodeEdge.source, target: newNode.id },
          { id: generateId('edge'), source: newNode.id, target: addNodeEdge.target },
        ].map((edge) => ({ ...defaultEdgeOptions, ...edge }));

        return filteredEdges.concat(newEdges);
      });

      closeAddNodeModal();
      window.requestAnimationFrame(() =>
        reactFlowInstance?.fitView?.({ padding: 0.2, includeHiddenNodes: true })
      );
    },
    [addNodeEdge, closeAddNodeModal, nodes, reactFlowInstance, setEdges, setNodes]
  );

  const handleCloseNodeDialog = useCallback(() => {
    closeAddNodeModal();
    setAddBranchMode(null);
  }, [closeAddNodeModal]);

  return {
    addNodeEdge,
    addBranchMode,
    agentSearch,
    setAgentSearch,
    handleAddBranchLeft,
    handleAddBranchRight,
    handleOpenAddNodeModal,
    handleAddBranchSelection,
    handleAddNodeSelection,
    handleCloseNodeDialog,
  };
}
