/**
 * useFlowCanvasHandlers
 *
 * Encapsulates all user-interaction handlers for the ReactFlow canvas:
 *   - ReactFlow instance initialisation
 *   - Edge connection validation
 *   - Drag-and-drop node creation
 *   - Node CRUD (delete, copy, play, update)
 *   - Add-node / add-branch modal state (via useFlowNodeInsertion)
 *
 * Returns everything FlowBuilder needs to wire up the <ReactFlow> element.
 */

import { useCallback, useState } from 'react';
import { addEdge } from '@xyflow/react';
import { toast } from 'sonner';

import { buildNode, defaultEdgeOptions, generateId, validateConnection } from '../utils';
import { useFlowNodeInsertion } from './useFlowNodeInsertion';

export function useFlowCanvasHandlers({
  nodes,
  edges,
  setNodes,
  setEdges,
  pageMode,
  setSelectedNode,
  clearSelectedNode,
}) {
  // ── ReactFlow instance ───────────────────────────────────────────────────
  const [reactFlowInstance, setReactFlowInstance] = useState(null);

  const handleInit = useCallback((instance) => {
    setReactFlowInstance(instance);
  }, []);

  // ── Edge connection ──────────────────────────────────────────────────────
  const onConnect = useCallback(
    (connection) => {
      const validation = validateConnection(connection, nodes, edges);
      if (validation !== true) {
        const messages = {
          self: 'You cannot connect a node to itself.',
          duplicate: 'This connection already exists.',
          'branch-occupied': 'This branch is already mapped. Remove the existing connection first.',
          terminal: 'RCA Complete cannot have outgoing edges.',
          starter: 'Trigger API cannot accept incoming edges.',
        };
        toast.error(messages[validation] || 'Unable to create this connection.');
        return;
      }
      setEdges((cur) =>
        addEdge(
          {
            ...defaultEdgeOptions,
            ...connection,
            id: generateId('edge'),
            data: { ...connection.data, mappings: [] },
          },
          cur
        )
      );
    },
    [edges, nodes, setEdges]
  );

  // ── Drag & drop ──────────────────────────────────────────────────────────
  const handleDrop = useCallback(
    (event) => {
      event.preventDefault();
      if (pageMode !== 'edit') return;

      const type =
        event.dataTransfer.getData('application/reactflow') ||
        event.dataTransfer.getData('text/plain');

      if (!type || !reactFlowInstance) {
        if (!type) toast.error('Unable to determine node type.');
        return;
      }

      const position = reactFlowInstance.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      try {
        setNodes((cur) => cur.concat(buildNode(type, position)));
      } catch (err) {
        toast.error(err.message);
      }
    },
    [reactFlowInstance, setNodes, pageMode]
  );

  const handleDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }, []);

  // ── Node CRUD ────────────────────────────────────────────────────────────
  const handleDeleteNode = useCallback(
    (nodeId) => {
      setNodes((nds) => nds.filter((n) => n.id !== nodeId));
      setEdges((eds) => eds.filter((e) => e.source !== nodeId && e.target !== nodeId));
      clearSelectedNode?.();
      toast.success('Node deleted.');
    },
    [setEdges, setNodes, clearSelectedNode]
  );

  const handleCopyNode = useCallback(
    (nodeId) => {
      const source = nodes.find((n) => n.id === nodeId);
      if (!source) return;
      const newNode = buildNode(
        source.data.nodeType,
        { x: source.position.x + 50, y: source.position.y + 50 },
        { data: { ...source.data } }
      );
      setNodes((nds) => nds.concat(newNode));
      toast.success('Node duplicated.');
    },
    [nodes, setNodes]
  );

  const handlePlayNode = useCallback(
    (nodeId) => {
      const node = nodes.find((n) => n.id === nodeId);
      if (node) toast.info(`Running: ${node.data.label}`);
    },
    [nodes]
  );

  const handleUpdateNode = useCallback(
    (updatedNode) => {
      setNodes((nds) => nds.map((n) => (n.id === updatedNode.id ? updatedNode : n)));
      setSelectedNode(updatedNode);
    },
    [setNodes, setSelectedNode]
  );

  // ── Node insertion modal ─────────────────────────────────────────────────
  const insertion = useFlowNodeInsertion({ nodes, setNodes, setEdges, reactFlowInstance });

  return {
    reactFlowInstance,
    handleInit,
    onConnect,
    handleDrop,
    handleDragOver,
    handleDeleteNode,
    handleCopyNode,
    handlePlayNode,
    handleUpdateNode,
    // Forwarded from useFlowNodeInsertion
    addNodeEdge: insertion.addNodeEdge,
    addBranchMode: insertion.addBranchMode,
    handleAddBranchLeft: insertion.handleAddBranchLeft,
    handleAddBranchRight: insertion.handleAddBranchRight,
    handleOpenAddNodeModal: insertion.handleOpenAddNodeModal,
    handleAddBranchSelection: insertion.handleAddBranchSelection,
    handleAddNodeSelection: insertion.handleAddNodeSelection,
    handleCloseNodeDialog: insertion.handleCloseNodeDialog,
  };
}
