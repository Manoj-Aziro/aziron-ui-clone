import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  ConnectionMode,
  useEdgesState,
  useNodesState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  IconListCheck,
  IconListDetails,
  IconPlayerPlay,
  IconTool,
  IconLock,
  IconDatabase,
} from '@tabler/icons-react';
import { toast } from 'sonner';

import { getFlow, createFlow } from '@/services/apiService';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { useAgents, useDiscoveryTools, useVaults, useKnowledgeHub } from './hooks';
import { AddNodeDialog } from './AddNodeDialog';
import { getAgentAvatar } from '@/utils/agent-assets';
import { LOCAL_STORAGE_KEY, SNAP_GRID, defaultEdgeOptions, MOCK_DATA_FLOW_POST } from './constants';
import {
  generateId,
  buildNode,
  cloneFlow,
  validateConnection,
  serializeFlow,
  loadFlow,
  createDefaultFlow,
} from './utils';
import { nodeTypes, edgeTypes } from './FlowNodes';

import './flow-builder.css';

import { BugPlay } from 'lucide-react';

const DEFAULT_FLOW = {
  nodes: [],
  edges: [],
  name: 'Untitled Flow',
  description: '',
  version: '1.0.0',
};

function FlowBuilderCanvas({ flowId, onSubmit }) {
  // Debug refs to avoid stale closure
  const debugNodesRef = useRef([]);
  const debugStepRef = useRef(0);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);
  // Debug mode state
  const [isDebugMode, setIsDebugMode] = useState(false);
  const [debugStepIndex, setDebugStepIndex] = useState(0);
  const [debugNodesToExecute, setDebugNodesToExecute] = useState([]);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importValue, setImportValue] = useState('');
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(true);
  const [addNodeEdge, setAddNodeEdge] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [agentSearch, setAgentSearch] = useState('');

  // Use custom hooks for data fetching
  const { agents, isLoading: isLoadingAgents, error: agentError } = useAgents();
  const { toolCategories, isLoading: isLoadingTools, error: toolError } = useDiscoveryTools();
  const { vaults, isLoading: isLoadingVaults, error: vaultError } = useVaults();
  const {
    knowledgeHub,
    isLoading: isLoadingKnowledgeHub,
    error: knowledgeHubError,
  } = useKnowledgeHub();

  // Accumulate executed node responses for sidebar
  const [executedNodes, setExecutedNodes] = useState([]);
  const executedSidebarRef = useRef(null);
  const [isExecutingSidebarOpen, setIsExecutingSidebarOpen] = useState(false);

  const [isExecuting, setIsExecuting] = useState(false);
  const [executingNodes, setExecutingNodes] = useState(new Set());
  const [currentExecutingNode, setCurrentExecutingNode] = useState(null);
  const [flowMetadata, setFlowMetadata] = useState({
    name: DEFAULT_FLOW.name || 'Untitled Flow',
    description: DEFAULT_FLOW.description || '',
    version: DEFAULT_FLOW.version || '1.0.0',
  });

  // Use createDefaultFlow utility for initial nodes and edges
  const initialFlow = useMemo(() => createDefaultFlow(), []);
  const [nodes, setNodes, onNodesChange] = useNodesState(initialFlow.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialFlow.edges);

  // Step-by-step debug execution handler
  const handleDebugStep = useCallback(async () => {
    // Always use latest refs
    const nodesToRun = debugNodesRef.current;
    const stepIdx = debugStepRef.current;
    if (
      !isDebugMode ||
      !Array.isArray(nodesToRun) ||
      nodesToRun.length === 0 ||
      stepIdx >= nodesToRun.length
    ) {
      setIsDebugMode(false);
      setCurrentExecutingNode(null);
      setDebugStepIndex(0);
      setDebugNodesToExecute([]);
      debugNodesRef.current = [];
      debugStepRef.current = 0;
      toast.success('Debug completed');
      return;
    }

    const node = nodesToRun[stepIdx];

    setNodes((nds) =>
      nds.map((n) => (n.id === node.id ? { ...n, data: { ...n.data, status: 'Executing' } } : n))
    );
    setCurrentExecutingNode(node);
    setSelectedNode((prev) => {
      if (prev?.id === node.id) {
        return { ...prev, data: { ...prev.data, status: 'Executing' } };
      }
      return prev;
    });
    setExecutingNodes((prev) => new Set(prev).add(node.id));

    await new Promise((resolve) => setTimeout(resolve, 500));

    setNodes((nds) =>
      nds.map((n) => (n.id === node.id ? { ...n, data: { ...n.data, status: 'Completed' } } : n))
    );
    setSelectedNode((prev) => {
      if (prev?.id === node.id) {
        return { ...prev, data: { ...prev.data, status: 'Completed' } };
      }
      return prev;
    });
    setExecutingNodes((prev) => {
      const updated = new Set(prev);
      updated.delete(node.id);
      return updated;
    });

    // Update both state and ref
    setDebugStepIndex(stepIdx + 1);
    debugStepRef.current = stepIdx + 1;
  }, [isDebugMode, setNodes]);

  // Fetch flow data if flowId is provided (edit mode)
  useEffect(() => {
    if (!flowId) return;

    const fetchFlowData = async () => {
      try {
        const response = await getFlow(flowId);

        // Load flow data if available
        if (response?.data) {
          const flowData = response.data;

          // Update flow metadata
          setFlowMetadata({
            name: flowData.name || 'Untitled Flow',
            description: flowData.description || '',
            version: flowData.version || '1.0.0',
          });
        }
      } catch (error) {
        console.error('Failed to fetch flow:', error);
        toast.error('Failed to load flow data');
      }
    };

    fetchFlowData();
  }, [flowId]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      const stored = window.localStorage.getItem(LOCAL_STORAGE_KEY);

      if (stored) {
        const parsed = loadFlow(stored);
        if (parsed?.nodes?.length) {
          setNodes(parsed.nodes);
        }
        if (parsed?.edges) {
          setEdges(parsed.edges);
        }
      }
    } catch (error) {
      console.error('Failed to load saved flow', error);
    } finally {
      setHasHydrated(true);
    }
  }, [setEdges, setNodes]);

  useEffect(() => {
    if (!hasHydrated || typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(LOCAL_STORAGE_KEY, serializeFlow(nodes, edges));
  }, [nodes, edges, hasHydrated]);

  // Run debug step when isDebugMode becomes true
  useEffect(() => {
    if (isDebugMode) {
      handleDebugStep();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDebugMode]);

  const handleInit = useCallback((instance) => {
    setReactFlowInstance(instance);
    requestAnimationFrame(() => {
      instance.fitView({ padding: 0.2, includeHiddenNodes: true });
    });
  }, []);

  const onConnect = useCallback(
    (connection) => {
      const validation = validateConnection(connection, nodes, edges);

      if (validation !== true) {
        const messages = {
          self: 'You cannot connect a node to itself.',
          duplicate: 'This connection already exists.',
          terminal: 'RCA Complete cannot have outgoing edges.',
          starter: 'Trigger API cannot accept incoming edges.',
        };

        toast.error(messages[validation] || 'Unable to create this connection.');
        return;
      }

      setEdges((currentEdges) =>
        addEdge(
          {
            ...defaultEdgeOptions,
            ...connection,
            id: generateId('edge'),
          },
          currentEdges
        )
      );
    },
    [edges, nodes]
  );

  const handleDrop = useCallback(
    (event) => {
      event.preventDefault();

      const type =
        event.dataTransfer.getData('application/reactflow') ||
        event.dataTransfer.getData('text/plain');

      if (!type) {
        toast.error('Unable to determine node type.');
        return;
      }

      if (!reactFlowInstance) {
        return;
      }

      const position = reactFlowInstance.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      try {
        const newNode = buildNode(type, position);
        setNodes((current) => current.concat(newNode));
      } catch (error) {
        toast.error(error.message);
      }
    },
    [reactFlowInstance, setNodes]
  );

  const handleDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDragStart = useCallback((event, type) => {
    event.dataTransfer.setData('application/reactflow', type);
    event.dataTransfer.setData('text/plain', type);
    event.dataTransfer.effectAllowed = 'copy';
  }, []);

  const handleExport = useCallback(async () => {
    const payload = serializeFlow(nodes, edges);

    try {
      await navigator.clipboard.writeText(payload);
      toast.success('Flow copied to clipboard.');
    } catch {
      toast.success('Flow ready to copy. Select and copy manually.');
      setImportValue(payload);
      setImportDialogOpen(true);
    }
  }, [edges, nodes]);

  const handleDeleteNode = useCallback(
    (nodeId) => {
      setNodes((nds) => nds.filter((node) => node.id !== nodeId));
      setEdges((eds) => eds.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));
      toast.success('Node deleted.');
    },
    [setNodes, setEdges]
  );

  const handleCopyNode = useCallback(
    (nodeId) => {
      const nodeToCopy = nodes.find((node) => node.id === nodeId);
      if (!nodeToCopy) {
        return;
      }

      const newNode = buildNode(
        nodeToCopy.data.nodeType,
        { x: nodeToCopy.position.x + 50, y: nodeToCopy.position.y + 50 },
        {
          data: {
            ...nodeToCopy.data,
          },
        }
      );

      setNodes((nds) => nds.concat(newNode));
      toast.success('Node duplicated.');
    },
    [nodes, setNodes]
  );

  const handlePlayNode = useCallback(
    (nodeId) => {
      const node = nodes.find((n) => n.id === nodeId);
      if (node) {
        toast.info(`Running: ${node.data.label}`);
        // Add your execution logic here
      }
    },
    [nodes]
  );

  const handleExecuteFlow = useCallback(async () => {
    if (isExecuting) {
      return;
    }
    setIsExecutingSidebarOpen(true);

    setIsExecuting(true);
    setExecutingNodes(new Set());
    setExecutedNodes([]); // Clear responses when starting new execution

    // Reset all nodes to Idle before starting execution
    setNodes((nds) => nds.map((n) => ({ ...n, data: { ...n.data, status: 'Idle' } })));

    // Build execution order by following the graph from starter node
    const getExecutionOrder = () => {
      // Build adjacency list and in-degree map
      const adjacencyList = new Map();
      const inDegree = new Map();

      // Initialize
      nodes.forEach((node) => {
        adjacencyList.set(node.id, []);
        inDegree.set(node.id, 0);
      });

      // Build graph
      edges.forEach((edge) => {
        adjacencyList.get(edge.source).push(edge.target);
        inDegree.set(edge.target, inDegree.get(edge.target) + 1);
      });

      // Find starter node (node with no incoming edges or marked as starter)
      const starterNode =
        nodes.find((n) => n.data.isStarter) || nodes.find((n) => inDegree.get(n.id) === 0);

      if (!starterNode) {
        return nodes.filter((node) => !node.data.isTerminal);
      }

      // Topological sort using BFS (Kahn's algorithm)
      const queue = [starterNode.id];
      const order = [];
      const visited = new Set([starterNode.id]);

      while (queue.length > 0) {
        const currentId = queue.shift();
        const currentNode = nodes.find((n) => n.id === currentId);

        if (currentNode && !currentNode.data.isTerminal) {
          order.push(currentNode);
        }

        // Get all children (nodes this node points to)
        const children = adjacencyList.get(currentId) || [];

        for (const childId of children) {
          if (!visited.has(childId)) {
            visited.add(childId);
            queue.push(childId);
          }
        }
      }

      return order;
    };

    const nodesToExecute = getExecutionOrder();

    for (const node of nodesToExecute) {
      // Mark node as executing
      setNodes((nds) =>
        nds.map((n) => (n.id === node.id ? { ...n, data: { ...n.data, status: 'Executing' } } : n))
      );

      // Set current executing node for sidebar
      setCurrentExecutingNode(node);

      // Update selectedNode if it's the current executing node
      setSelectedNode((prev) => {
        if (prev?.id === node.id) {
          return { ...prev, data: { ...prev.data, status: 'Executing' } };
        }
        return prev;
      });

      setExecutingNodes((prev) => new Set(prev).add(node.id));

      // Simulate execution delay
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // Mark node as completed
      setNodes((nds) =>
        nds.map((n) => (n.id === node.id ? { ...n, data: { ...n.data, status: 'Completed' } } : n))
      );

      // Update selectedNode if it's the current completed node
      setSelectedNode((prev) => {
        if (prev?.id === node.id) {
          return { ...prev, data: { ...prev.data, status: 'Completed' } };
        }
        return prev;
      });

      setExecutingNodes((prev) => {
        const updated = new Set(prev);
        updated.delete(node.id);
        return updated;
      });

      // Add node to executedNodes for sidebar
      setExecutedNodes((prev) => [...prev, node]);
    }

    setIsExecuting(false);
    setCurrentExecutingNode(null);
    toast.success('Flow execution completed');
  }, [isExecuting, nodes, edges, setNodes]);

  useEffect(() => {
    if (!reactFlowInstance) {
      return;
    }
    requestAnimationFrame(() =>
      reactFlowInstance.fitView({ padding: 0.2, includeHiddenNodes: true })
    );
  }, [isPaletteOpen, reactFlowInstance]);

  const handleOpenAddNodeModal = useCallback((edgeMeta) => {
    if (!edgeMeta) {
      return;
    }

    setAddNodeEdge(edgeMeta);
  }, []);

  const closeAddNodeModal = useCallback(() => {
    setAddNodeEdge(null);
  }, []);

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

      // Prepare node data based on type
      let nodeData = {};
      let nodeType = type;

      if (type === 'agent' && itemData) {
        // Agent node
        nodeData = {
          agentId: itemData.id,
          agentName: itemData.name,
          agentAvatar: itemData.agentAvatar || getAgentAvatar(itemData),
        };
      } else if (type === 'tool' && itemData) {
        // Tool node - create dynamic node type
        nodeType = `tool_${itemData.value}`;
        nodeData = {
          toolName: itemData.value,
          toolLabel: itemData.label,
          toolDescription: itemData.description,
          icon: IconTool,
        };
      } else if (type === 'vault' && itemData) {
        // Vault node - create dynamic node type
        nodeType = `vault_${itemData.key}`;
        nodeData = {
          vaultKey: itemData.key,
          vaultDescription: itemData.description,
          icon: IconLock,
        };
      } else if (type === 'knowledgeHub' && itemData) {
        // KnowledgeHub node - create dynamic node type
        nodeType = `knowledgeHub_${itemData.id}`;
        nodeData = {
          knowledgeHubId: itemData.id,
          knowledgeHubName: itemData.name,
          knowledgeHubDescription: itemData.description,
          icon: IconDatabase,
        };
      }

      const newNode = buildNode(nodeType, position, { data: nodeData });
      setNodes((current) => current.concat(newNode));
      setEdges((currentEdges) => {
        const filteredEdges = currentEdges.filter((edge) => edge.id !== addNodeEdge.id);

        const newEdges = [
          {
            id: generateId('edge'),
            source: addNodeEdge.source,
            target: newNode.id,
          },
          {
            id: generateId('edge'),
            source: newNode.id,
            target: addNodeEdge.target,
          },
        ].map((edge) => ({ ...defaultEdgeOptions, ...edge }));

        return filteredEdges.concat(newEdges);
      });

      closeAddNodeModal();
      requestAnimationFrame(() =>
        reactFlowInstance?.fitView?.({ padding: 0.2, includeHiddenNodes: true })
      );
    },
    [addNodeEdge, closeAddNodeModal, nodes, reactFlowInstance, setEdges, setNodes]
  );

  const decoratedEdges = useMemo(
    () =>
      edges.map((edge) => {
        const sourceNode = nodes.find((n) => n.id === edge.source);
        const targetNode = nodes.find((n) => n.id === edge.target);

        // Determine edge status based on target node
        let edgeStatus = 'idle';

        // Edge turns white when target is executing
        if (targetNode?.data?.status === 'Executing') {
          edgeStatus = 'executing';
        }
        // Edge turns green when target is completed
        else if (targetNode?.data?.status === 'Completed') {
          edgeStatus = 'completed';
        }

        return {
          ...edge,
          'data-status': edgeStatus,
          data: {
            ...edge.data,
            status: edgeStatus,
            isExecuting: isExecuting,
            onRequestInsert: () =>
              handleOpenAddNodeModal({ id: edge.id, source: edge.source, target: edge.target }),
          },
        };
      }),
    [edges, nodes, isExecuting, handleOpenAddNodeModal]
  );

  const decoratedNodes = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          onDelete: () => handleDeleteNode(node.id),
          onCopy: () => handleCopyNode(node.id),
          onPlay: () => handlePlayNode(node.id),
        },
      })),
    [nodes, handleDeleteNode, handleCopyNode, handlePlayNode]
  );

  const handleSubmit = useCallback(async () => {
    // Build dynamic payload from current canvas state
    try {
      // Find starter node
      const starterNode = nodes.find((n) => n.data.isStarter);
      const startNodeId = starterNode?.id || (nodes.length > 0 ? nodes[0].id : null);

      // Helper function to find config from MOCK_DATA_FLOW_POST by node id
      const findMockConfig = (nodeId) => {
        const mockNode = MOCK_DATA_FLOW_POST.nodes.find((n) => n.id === nodeId);
        return mockNode?.config || {};
      };

      // Helper function to find connection description from MOCK_DATA_FLOW_POST
      const findMockConnectionDescription = (sourceId, targetId) => {
        const mockConn = MOCK_DATA_FLOW_POST.connections.find(
          (c) => c.source_node === sourceId && c.target_node === targetId
        );
        return mockConn?.description || '';
      };

      // Build dynamic payload from canvas
      const flowPayload = {
        id: flowId || `flow-${Date.now()}`,
        name: flowMetadata.name,
        description: flowMetadata.description,
        version: flowMetadata.version,
        start_node: startNodeId,
        // Use full variables array from mock
        variables: MOCK_DATA_FLOW_POST.variables,
        nodes: nodes.map((node) => {
          const nodeConfig =
            node.data.config && Object.keys(node.data.config).length > 0
              ? node.data.config
              : findMockConfig(node.id);

          return {
            id: node.id,
            type: node.data.nodeType || node.type,
            name: node.data.label,
            description: node.data.description || '',
            enabled: true,
            config: nodeConfig,
            position: node.position,
          };
        }),
        connections: edges.map((edge) => ({
          id: edge.id,
          source_node: edge.source,
          source_port: 'output',
          target_node: edge.target,
          target_port: 'input',
          description: findMockConnectionDescription(edge.source, edge.target),
        })),
        // Use all triggers from mock
        triggers: MOCK_DATA_FLOW_POST.triggers,
        // Use enhanced metadata from mock
        metadata: {
          ...MOCK_DATA_FLOW_POST.metadata,
          version_history: [
            {
              version: flowMetadata.version || '1.0.0',
              date: new Date().toISOString().split('T')[0],
              changes: 'Flow created via builder',
            },
          ],
        },
      };

      // If parent provided onSubmit handler, call it with the payload
      if (onSubmit) {
        await onSubmit(flowPayload);
      } else {
        // Otherwise, submit directly
        await createFlow(flowPayload);
        toast.success('Flow submitted successfully!');
      }
    } catch (error) {
      console.error('Submit error:', error);
      toast.error(error.response?.data?.message || error.message || 'Failed to submit flow');
    }
  }, [onSubmit, nodes, edges, flowId, flowMetadata]);

  // Auto-scroll sidebar to latest executed node (force after DOM update)
  useEffect(() => {
    if (executedSidebarRef.current) {
      setTimeout(() => {
        executedSidebarRef.current.scrollTo({
          top: executedSidebarRef.current.scrollHeight,
          behavior: 'smooth',
        });
      }, 0);
    }
  }, [executedNodes, currentExecutingNode]);

  return (
    <>
      <div className="flex justify-between p-4 border-b border-border">
        <div>
          <h2 className="text-xl">{flowMetadata.name}</h2>
        </div>
        <div className="flex flex-row gap-x-2">
          <Button variant="outline" type="button" size="sm" onClick={handleExport}>
            <IconListDetails stroke={2} />
            Runs
          </Button>
          <Button variant="outline" type="button" size="sm" onClick={handleExport}>
            <IconListCheck stroke={2} />
            Versions
          </Button>
          <Button
            variant="outline"
            type="button"
            size="sm"
            onClick={async () => {
              // Always build the latest execution order from current nodes/edges
              const adjacencyList = new Map();
              const inDegree = new Map();
              setIsExecutingSidebarOpen(true);
              nodes.forEach((node) => {
                adjacencyList.set(node.id, []);
                inDegree.set(node.id, 0);
              });
              edges.forEach((edge) => {
                adjacencyList.get(edge.source).push(edge.target);
                inDegree.set(edge.target, inDegree.get(edge.target) + 1);
              });
              const starterNode =
                nodes.find((n) => n.data.isStarter) || nodes.find((n) => inDegree.get(n.id) === 0);
              let debugOrder = [];
              if (starterNode) {
                // Topological sort (BFS)
                const queue = [starterNode.id];
                const visited = new Set([starterNode.id]);
                while (queue.length > 0) {
                  const currentId = queue.shift();
                  const currentNode = nodes.find((n) => n.id === currentId);
                  if (currentNode && !currentNode.data.isTerminal) {
                    debugOrder.push(currentNode);
                  }
                  const children = adjacencyList.get(currentId) || [];
                  for (const childId of children) {
                    if (!visited.has(childId)) {
                      visited.add(childId);
                      queue.push(childId);
                    }
                  }
                }
              } else {
                debugOrder = nodes.filter((node) => !node.data.isTerminal);
              }
              // If not in debug mode, start debug from first node
              if (!isDebugMode) {
                setIsDebugMode(true);
                setDebugStepIndex(0);
                setDebugNodesToExecute(debugOrder);
                debugNodesRef.current = debugOrder;
                debugStepRef.current = 0;
                // handleDebugStep will be triggered by useEffect below
              } else {
                // If already in debug mode, update debugNodesToExecute in case nodes/edges changed, then step
                setDebugNodesToExecute(debugOrder);
                debugNodesRef.current = debugOrder;
                setTimeout(() => handleDebugStep(), 0);
              }
            }}
            disabled={isExecuting}
          >
            <BugPlay />
            Debug
          </Button>
          <Button
            variant="outline"
            type="button"
            size="sm"
            onClick={handleExecuteFlow}
            disabled={isExecuting}
          >
            {isExecuting ? (
              'Executing...'
            ) : (
              <>
                <IconPlayerPlay stroke={2} />
                Execute
              </>
            )}
          </Button>
          <Button variant="outline" type="button" size="sm" onClick={handleSubmit}>
            Submit
          </Button>
        </div>
      </div>
      <div className="flow-builder">
        {isExecutingSidebarOpen && (
          <aside
            className="flow-builder__sidebar"
            style={{
              left: 0,
              width: '280px',
              borderRight: '1px solid var(--flow-border-color)',
              overflowY: 'auto',
              maxHeight: '100vh',
            }}
            ref={executedSidebarRef}
          >
            <div className="space-y-4">
              {executedNodes.map((node, idx) => (
                <div key={node.id} className="flow-builder__sidebar-response">
                  <label className="text-sm font-medium text-white">
                    {isDebugMode ? `Debugged Node ${idx + 1}` : `Executed Node ${idx + 1}`}
                  </label>
                  <p className="text-lg mt-2 font-semibold">{node.data?.label || 'Untitled'}</p>
                  <p className="text-sm mt-1 text-muted-foreground">
                    {node.data?.description || ''}
                  </p>
                  <p className="text-xs mt-1 text-muted-foreground">
                    Status: {node.data?.status || 'Completed'}
                  </p>
                </div>
              ))}
              {/* Show current executing node if not yet in executedNodes */}
              {currentExecutingNode &&
                (!executedNodes.length ||
                  executedNodes[executedNodes.length - 1].id !== currentExecutingNode.id) && (
                  <div className="flow-builder__sidebar-response">
                    <label className="text-sm font-medium text-white">
                      {isDebugMode ? 'Debugging Node' : 'Currently Executing'}
                    </label>
                    <p className="text-lg mt-2 font-semibold">
                      {currentExecutingNode.data?.label || 'Untitled'}
                    </p>
                    <p className="text-sm mt-1 text-muted-foreground">
                      {currentExecutingNode.data?.description || ''}
                    </p>
                    <p className="text-xs mt-1 text-muted-foreground">
                      Status: {currentExecutingNode.data?.status || 'Executing'}
                    </p>
                  </div>
                )}
            </div>
          </aside>
        )}

        {/* Node Details Sidebar: Open when a node is selected or execution is in progress */}
        {(selectedNode || currentExecutingNode) && (
          <aside
            className={cn(
              'flow-builder__sidebar',
              !selectedNode && 'flow-builder__sidebar--collapsed'
            )}
            style={{ right: 0 }}
          >
            {selectedNode ? (
              <>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">
                      {selectedNode.data?.label || 'Untitled'}
                    </label>
                    <p className="text-sm mt-1 text-muted-foreground">
                      {selectedNode.data?.description || 'Untitled'}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Type</label>
                    <p className="text-sm mt-1">{selectedNode.data?.nodeType || 'Unknown'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Status</label>
                    <p className="text-sm mt-1">{selectedNode.data?.status || 'Idle'}</p>
                    {selectedNode.data?.status === 'Executing' && (
                      <p className="text-sm mt-2 text-white font-medium">Node is running...</p>
                    )}
                    {selectedNode.data?.status === 'Completed' && (
                      <p className="text-sm mt-2 text-green-500 font-medium">
                        Node completed successfully
                      </p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <p className="flow-builder__sidebar-label">Execution in progress</p>
                  <h2 className="flow-builder__sidebar-title">Node execution details</h2>
                </div>
              </>
            )}
          </aside>
        )}

        <section className="flow-builder__workspace">
          <div className="flow-builder__canvas" onDrop={handleDrop} onDragOver={handleDragOver}>
            <ReactFlow
              nodes={decoratedNodes}
              edges={decoratedEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onInit={handleInit}
              onNodeClick={(event, node) => setSelectedNode(node)}
              onPaneClick={() => setSelectedNode(null)}
              snapToGrid
              snapGrid={SNAP_GRID}
              connectionMode={ConnectionMode.Loose}
              fitView
              attributionPosition="bottom-right"
              proOptions={{ hideAttribution: true }}
              defaultEdgeOptions={defaultEdgeOptions}
              deleteKeyCode={['Backspace', 'Delete']}
              multiSelectionKeyCode="Shift"
              className="flow-builder__react-flow"
            >
              <Background
                id="flow-background"
                variant={BackgroundVariant.Dots}
                gap={24}
                size={1}
                color="var(--flow-grid-color)"
              />
              <MiniMap
                className="flow-builder__minimap"
                nodeColor={() => 'var(--flow-minimap-node)'}
                nodeStrokeWidth={1}
                maskColor="hsl(var(--background) / 0.85)"
              />
              <Controls className="flow-builder__controls" position="bottom-left" />
              {/* <Panel position="top-left" className="flow-builder__panel">
                <p className="flow-builder__panel-label">Tip</p>
                <p className="flow-builder__panel-text">Drag to pan • Scroll to zoom • Shift+Drag to select</p>
              </Panel>
              <Panel position="top-right" className="flow-builder__panel flow-builder__panel--toolbar">
                <Button
                  variant="ghost"
                  type="button"
                  size="sm"
                  onClick={() => setIsPaletteOpen((previous) => !previous)}
                  aria-pressed={isPaletteOpen}
                >
                  {isPaletteOpen ? 'Hide Palette' : 'Show Palette'}
                </Button>
                <Button variant="outline" type="button" size="sm" onClick={handleExport}>
                  Export JSON
                </Button>
                <Button type="button" size="sm" onClick={() => setImportDialogOpen(true)}>
                  Import JSON
                </Button>
              </Panel> */}
            </ReactFlow>
          </div>
        </section>
      </div>

      <AddNodeDialog
        isOpen={Boolean(addNodeEdge)}
        onClose={closeAddNodeModal}
        agents={agents}
        toolCategories={toolCategories}
        vaults={vaults}
        knowledgeHub={knowledgeHub}
        isLoadingAgents={isLoadingAgents}
        isLoadingTools={isLoadingTools}
        isLoadingVaults={isLoadingVaults}
        isLoadingKnowledgeHub={isLoadingKnowledgeHub}
        agentError={agentError}
        toolError={toolError}
        vaultError={vaultError}
        knowledgeHubError={knowledgeHubError}
        searchQuery={agentSearch}
        onSearchChange={setAgentSearch}
        onNodeSelect={handleAddNodeSelection}
      />
    </>
  );
}

export default function FlowBuilder({ flowId, onSubmit }) {
  return (
    <ReactFlowProvider>
      <FlowBuilderCanvas flowId={flowId} onSubmit={onSubmit} />
    </ReactFlowProvider>
  );
}

export { serializeFlow, loadFlow } from './utils';
