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
import { IconPlayerPlay, IconTool, IconLock, IconDatabase } from '@tabler/icons-react';
import { toast } from 'sonner';

import { getFlow, createFlow } from '@/services/apiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppSelector } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';

import { useAgents, useDiscoveryTools, useVaults, useKnowledgeHub } from './hooks';
import { AddNodeDialog } from './AddNodeDialog';
import { NodeConfigPanel } from './NodeConfigPanel';
import { getAgentAvatar } from '@/utils/agent-assets';
import { LOCAL_STORAGE_KEY, SNAP_GRID, defaultEdgeOptions } from './constants';
import {
  generateId,
  buildNode,
  validateConnection,
  serializeFlow,
  loadFlow,
  createDefaultFlow,
  convertBackendFlowToReactFlow,
} from './utils';
import { nodeTypes, edgeTypes } from './FlowNodes';

import './flow-builder.css';

import { BugPlay, X } from 'lucide-react';

const FLOW_MIN_ZOOM = 0.42;
const FLOW_WRAP_COLUMNS = 6;
const FLOW_WRAP_X_GAP = 420;
const FLOW_WRAP_Y_GAP = 190;
const FLOW_WRAP_START_X = 100;
const FLOW_WRAP_START_Y = 90;

const DEFAULT_FLOW = {
  nodes: [],
  edges: [],
  name: 'Untitled Flow',
  description: '',
  version: '1.0.0',
};

function FlowBuilderCanvas({
  flowId,
  initialNodes,
  initialEdges,
  initialFlowData,
  onSubmit,
  onExecute,
}) {
  // Debug refs to avoid stale closure
  const debugNodesRef = useRef([]);
  const debugStepRef = useRef(0);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);
  // Debug mode state
  const [isDebugMode, setIsDebugMode] = useState(false);
  const [hasHydrated, setHasHydrated] = useState(false);
  const [addNodeEdge, setAddNodeEdge] = useState(null);
  const [addBranchMode, setAddBranchMode] = useState(null); // { nodeId, direction: 'left' | 'right' }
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
  const [currentExecutingNode, setCurrentExecutingNode] = useState(null);
  const [flowMetadata, setFlowMetadata] = useState({
    name: DEFAULT_FLOW.name || 'Untitled Flow',
    description: DEFAULT_FLOW.description || '',
    version: DEFAULT_FLOW.version || '1.0.0',
  });
  const flowExecution = useAppSelector((state) => {
    if (!flowId) {
      return null;
    }
    return state.chat?.agentChats?.[String(flowId)]?.flowExecution || null;
  });
  const lastExecutionIdRef = useRef(null);
  const lastCenteredNodeIdRef = useRef(null);
  const statusSyncTimeoutRef = useRef(null);
  const autoCenterTimeoutRef = useRef(null);
  const hasAppliedInitialFitRef = useRef(false);
  const hasAppliedWideFlowWrapRef = useRef(false);
  const canvasViewportRef = useRef(null);

  // Use createDefaultFlow utility for initial nodes and edges
  const initialFlow = useMemo(() => {
    // If initial nodes/edges provided, use them
    if (initialNodes && initialNodes.length > 0) {
      return {
        nodes: initialNodes,
        edges: initialEdges || [],
      };
    }
    // Otherwise create default flow
    return createDefaultFlow();
  }, [initialNodes, initialEdges]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialFlow.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialFlow.edges);
  const hasPreloadedFlowData = useMemo(() => {
    if (!flowId || !initialFlowData || !Array.isArray(initialFlowData.nodes)) {
      return false;
    }

    if (initialFlowData.nodes.length === 0) {
      return false;
    }

    if (!initialFlowData.id) {
      return true;
    }

    return String(initialFlowData.id) === String(flowId);
  }, [flowId, initialFlowData]);

  const shouldUseLocalStorage = !flowId && !(initialNodes && initialNodes.length > 0);

  const hydrateFlowData = useCallback(
    (flowData, { showSuccessToast = false } = {}) => {
      if (!flowData) {
        return false;
      }

      try {
        const convertedFlow = convertBackendFlowToReactFlow(flowData);
        hasAppliedInitialFitRef.current = false;
        setNodes(Array.isArray(convertedFlow.nodes) ? convertedFlow.nodes : []);
        setEdges(Array.isArray(convertedFlow.edges) ? convertedFlow.edges : []);
        setFlowMetadata({
          name: convertedFlow.name || flowData.name || 'Untitled Flow',
          description: convertedFlow.description || flowData.description || '',
          version: convertedFlow.version || flowData.version || '1.0.0',
        });

        if (showSuccessToast) {
          toast.success('Flow loaded successfully');
        }

        return true;
      } catch (conversionError) {
        console.error('Flow conversion error:', conversionError);
        toast.error('Failed to convert flow format');
        return false;
      }
    },
    [setEdges, setNodes]
  );

  useEffect(() => {
    if (!hasPreloadedFlowData) {
      return;
    }

    hydrateFlowData(initialFlowData);
  }, [hasPreloadedFlowData, hydrateFlowData, initialFlowData]);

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
    debugStepRef.current = stepIdx + 1;
  }, [isDebugMode, setNodes]);

  // Fetch flow data if flowId is provided (edit mode)
  useEffect(() => {
    if (!flowId || hasPreloadedFlowData) return;

    const fetchFlowData = async () => {
      try {
        const response = await getFlow(flowId);

        // Load flow data if available
        if (response?.data) {
          hydrateFlowData(response.data, { showSuccessToast: true });
        }
      } catch (error) {
        console.error('Failed to fetch flow:', error);
        toast.error('Failed to load flow data');
      }
    };

    fetchFlowData();
  }, [flowId, hasPreloadedFlowData, hydrateFlowData]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    if (!shouldUseLocalStorage) {
      setHasHydrated(true);
      return;
    }

    try {
      // Load mock flow data for testing (commented out)
      /*
      console.log('Loading mock flow data for testing...');
      const convertedFlow = convertBackendFlowToReactFlow(MOCK_FLOW_RESPONSE);
      
      if (convertedFlow.nodes?.length) {
        setNodes(convertedFlow.nodes);
      }
      if (convertedFlow.edges?.length) {
        setEdges(convertedFlow.edges);
      }
      
      // Update flow metadata
      setFlowMetadata({
        name: MOCK_FLOW_RESPONSE.name || 'Untitled Flow',
        description: MOCK_FLOW_RESPONSE.description || '',
        version: MOCK_FLOW_RESPONSE.version || '1.0.0',
      });
      
      toast.success('Mock flow loaded for testing');
      */

      // Original localStorage loading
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
  }, [setEdges, setNodes, shouldUseLocalStorage]);

  useEffect(() => {
    if (!shouldUseLocalStorage || !hasHydrated || typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(LOCAL_STORAGE_KEY, serializeFlow(nodes, edges));
  }, [nodes, edges, hasHydrated, shouldUseLocalStorage]);

  // Run debug step when isDebugMode becomes true
  useEffect(() => {
    if (isDebugMode) {
      handleDebugStep();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDebugMode]);

  // Keep node UI status in sync with live flow stream events.
  useEffect(() => {
    const executionId = flowExecution?.executionId || null;
    if (!executionId) {
      return;
    }

    if (lastExecutionIdRef.current === executionId) {
      return;
    }

    lastExecutionIdRef.current = executionId;
    lastCenteredNodeIdRef.current = null;

    setNodes((nds) =>
      nds.map((node) => ({
        ...node,
        data: {
          ...node.data,
          status: 'Idle',
          executionDetails: null,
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
        },
      };
    });
  }, [flowExecution?.executionId, setNodes]);

  const nodeExecutionDetailsMap = useMemo(
    () => flowExecution?.nodeDetails || {},
    [flowExecution?.nodeDetails]
  );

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
  ]);

  useEffect(() => {
    const flowStatus = flowExecution?.flowStatus;
    if (!flowExecution?.executionId || !flowStatus) {
      return;
    }

    if (flowStatus === 'running') {
      setIsExecuting(true);
      return;
    }

    if (['completed', 'failed', 'error', 'cancelled'].includes(flowStatus)) {
      setIsExecuting(false);
      setCurrentExecutingNode(null);
      lastCenteredNodeIdRef.current = null;
    }
  }, [flowExecution?.executionId, flowExecution?.flowStatus]);

  const recentFlowEvents = useMemo(() => {
    if (!Array.isArray(flowExecution?.events)) {
      return [];
    }
    return flowExecution.events.slice(-8).reverse();
  }, [flowExecution?.events]);

  const runningNodeId = useMemo(() => {
    if (flowExecution?.flowStatus !== 'running') {
      return '';
    }

    if (flowExecution?.currentNode) {
      return flowExecution.currentNode;
    }

    const latestStarted = [...recentFlowEvents].find(
      (event) => event?.eventType === 'node_started'
    );
    return latestStarted?.nodeId || '';
  }, [flowExecution?.currentNode, flowExecution?.flowStatus, recentFlowEvents]);

  const runningNodeName = useMemo(() => {
    if (!runningNodeId) {
      return '';
    }

    const fromEvents = recentFlowEvents.find(
      (event) => event?.nodeId === runningNodeId && event?.nodeName
    )?.nodeName;
    if (fromEvents) {
      return fromEvents;
    }

    return nodes.find((node) => node.id === runningNodeId)?.data?.label || runningNodeId;
  }, [nodes, recentFlowEvents, runningNodeId]);

  const areAllNodesVisibleInCanvas = useCallback(() => {
    if (!reactFlowInstance || !canvasViewportRef.current || nodes.length === 0) {
      return false;
    }

    const viewport = reactFlowInstance.getViewport?.();
    if (!viewport || !Number.isFinite(viewport.zoom) || viewport.zoom <= 0) {
      return false;
    }

    const canvasWidth = canvasViewportRef.current.clientWidth;
    const canvasHeight = canvasViewportRef.current.clientHeight;

    if (!canvasWidth || !canvasHeight) {
      return false;
    }

    const margin = 14;
    let minScreenX = Number.POSITIVE_INFINITY;
    let maxScreenX = Number.NEGATIVE_INFINITY;
    let minScreenY = Number.POSITIVE_INFINITY;
    let maxScreenY = Number.NEGATIVE_INFINITY;

    nodes.forEach((node) => {
      const x = Number(node.position?.x) || 0;
      const y = Number(node.position?.y) || 0;
      const width = node.measured?.width || node.width || 220;
      const height = node.measured?.height || node.height || 72;

      const left = x * viewport.zoom + viewport.x;
      const top = y * viewport.zoom + viewport.y;
      const right = (x + width) * viewport.zoom + viewport.x;
      const bottom = (y + height) * viewport.zoom + viewport.y;

      minScreenX = Math.min(minScreenX, left);
      maxScreenX = Math.max(maxScreenX, right);
      minScreenY = Math.min(minScreenY, top);
      maxScreenY = Math.max(maxScreenY, bottom);
    });

    return (
      minScreenX >= margin &&
      minScreenY >= margin &&
      maxScreenX <= canvasWidth - margin &&
      maxScreenY <= canvasHeight - margin
    );
  }, [nodes, reactFlowInstance]);

  useEffect(() => {
    if (!reactFlowInstance || !runningNodeId) {
      return;
    }

    if (areAllNodesVisibleInCanvas()) {
      return;
    }

    if (lastCenteredNodeIdRef.current === runningNodeId) {
      return;
    }

    lastCenteredNodeIdRef.current = runningNodeId;

    const node =
      reactFlowInstance.getNode?.(runningNodeId) || nodes.find((item) => item.id === runningNodeId);
    if (!node?.position) {
      return;
    }

    const width = node.measured?.width || node.width || 220;
    const height = node.measured?.height || node.height || 72;
    const centerX = node.position.x + width / 2;
    const centerY = node.position.y + height / 2;
    const currentZoom = reactFlowInstance.getViewport?.()?.zoom || 1;

    if (autoCenterTimeoutRef.current) {
      window.clearTimeout(autoCenterTimeoutRef.current);
    }

    autoCenterTimeoutRef.current = window.setTimeout(() => {
      if (typeof reactFlowInstance.setCenter === 'function') {
        reactFlowInstance.setCenter(centerX, centerY, {
          duration: 520,
          // Keep user's current zoom to avoid sudden zoom-in while following execution.
          zoom: currentZoom,
        });
        return;
      }

      reactFlowInstance.fitView?.({
        nodes: [node],
        padding: 0.4,
        duration: 520,
        includeHiddenNodes: true,
        // Lock fitView zoom to current level so only panning happens.
        minZoom: currentZoom,
        maxZoom: currentZoom,
      });
    }, 120);

    return () => {
      if (autoCenterTimeoutRef.current) {
        window.clearTimeout(autoCenterTimeoutRef.current);
        autoCenterTimeoutRef.current = null;
      }
    };
  }, [areAllNodesVisibleInCanvas, nodes, reactFlowInstance, runningNodeId]);

  const handleInit = useCallback((instance) => {
    setReactFlowInstance(instance);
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
            data: {
              ...connection.data,
              mappings: [], // Will be configured in NodeConfigPanel
            },
          },
          currentEdges
        )
      );
    },
    [edges, nodes, setEdges]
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

  const handleAddBranchLeft = useCallback((nodeId) => {
    setAddBranchMode({ nodeId, direction: 'left' });
  }, []);

  const handleAddBranchRight = useCallback((nodeId) => {
    setAddBranchMode({ nodeId, direction: 'right' });
  }, []);

  const handleUpdateNode = useCallback(
    (updatedNode) => {
      setNodes((nds) => nds.map((n) => (n.id === updatedNode.id ? updatedNode : n)));
      setSelectedNode(updatedNode);
    },
    [setNodes]
  );

  const handleAddBranchSelection = useCallback(
    (type, itemData = null) => {
      if (!addBranchMode) {
        return;
      }

      const sourceNode = nodes.find((node) => node.id === addBranchMode.nodeId);
      if (!sourceNode) {
        return;
      }

      // Calculate position based on direction
      const offset = addBranchMode.direction === 'left' ? -300 : 300;
      const position = {
        x: sourceNode.position.x + offset,
        y: sourceNode.position.y,
      };

      // Prepare node data based on type
      let nodeData = {};
      let nodeType = type;

      if (type === 'agent' && itemData) {
        nodeData = {
          agentId: itemData.id,
          agentName: itemData.name,
          agentAvatar: itemData.agentAvatar || getAgentAvatar(itemData),
        };
      } else if (type === 'tool' && itemData) {
        nodeType = `tool_${itemData.value}`;
        nodeData = {
          toolName: itemData.value,
          toolLabel: itemData.label,
          toolDescription: itemData.description,
          icon: IconTool,
        };
      } else if (type === 'vault' && itemData) {
        nodeType = `vault_${itemData.key}`;
        nodeData = {
          vaultKey: itemData.key,
          vaultDescription: itemData.description,
          icon: IconLock,
        };
      } else if (type === 'knowledgeHub' && itemData) {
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

      // Create edge based on direction
      const newEdge =
        addBranchMode.direction === 'left'
          ? {
              id: generateId('edge'),
              source: newNode.id,
              target: sourceNode.id,
            }
          : {
              id: generateId('edge'),
              source: sourceNode.id,
              target: newNode.id,
            };

      setEdges((currentEdges) => currentEdges.concat({ ...defaultEdgeOptions, ...newEdge }));

      setAddBranchMode(null);
      window.requestAnimationFrame(() =>
        reactFlowInstance?.fitView?.({ padding: 0.2, includeHiddenNodes: true })
      );
    },
    [addBranchMode, nodes, reactFlowInstance, setEdges, setNodes]
  );

  const handleExecuteFlow = useCallback(async () => {
    if (isExecuting && !onExecute) {
      return;
    }

    if (onExecute) {
      try {
        await onExecute();
      } catch (error) {
        console.error('Flow execute error:', error);
        toast.error(error?.message || 'Failed to execute flow');
      }

      return;
    }

    setIsExecutingSidebarOpen(true);

    setIsExecuting(true);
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

    // Keep track of latest node states for sequential execution
    let currentNodes = [...nodes];

    for (const node of nodesToExecute) {
      // Get the latest version of this node
      const currentNode = currentNodes.find((n) => n.id === node.id) || node;

      // Mark node as executing
      setNodes((nds) =>
        nds.map((n) =>
          n.id === currentNode.id ? { ...n, data: { ...n.data, status: 'Executing' } } : n
        )
      );

      // Set current executing node for sidebar with Executing status
      setCurrentExecutingNode({
        ...currentNode,
        data: { ...currentNode.data, status: 'Executing' },
      });

      // Update selectedNode if it's the current executing node
      setSelectedNode((prev) => {
        if (prev?.id === currentNode.id) {
          return { ...prev, data: { ...prev.data, status: 'Executing' } };
        }
        return prev;
      });

      // Simulate execution delay
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // Calculate output values based on formula
      const calculatedOutputs = { ...currentNode.data.outputs };
      const resolvedInputs = { ...currentNode.data.inputs };
      const formula = currentNode.data.config?.formula;

      if (formula) {
        try {
          // Build context for formula evaluation
          const context = {
            input: {},
            nodes: {},
          };

          // Add current node's inputs to context and resolve mapped values
          if (currentNode.data.inputs) {
            Object.entries(currentNode.data.inputs).forEach(([key, input]) => {
              // If input is mapped from another node, get the value from that node
              if (input.source === 'node' && input.sourceNode && input.sourceOutput) {
                const sourceNode = currentNodes.find((n) => n.id === input.sourceNode);
                if (
                  sourceNode &&
                  sourceNode.data.outputs &&
                  sourceNode.data.outputs[input.sourceOutput]
                ) {
                  const resolvedValue = sourceNode.data.outputs[input.sourceOutput].value;
                  context.input[key] = resolvedValue;
                  // Update the input with resolved value for display
                  resolvedInputs[key] = { ...input, value: resolvedValue };
                } else {
                  context.input[key] = input.value;
                }
              } else {
                context.input[key] = input.value;
              }
            });
          }

          // Add other nodes' outputs to context (use currentNodes for latest state)
          currentNodes.forEach((n) => {
            if (n.id !== currentNode.id && n.data.outputs) {
              context.nodes[n.id] = {
                outputs: {},
              };
              Object.entries(n.data.outputs).forEach(([key, output]) => {
                context.nodes[n.id].outputs[key] = output.value;
              });
            }
          });

          console.log(`Executing ${currentNode.data.label}:`, {
            formula,
            context,
            nodeInputs: currentNode.data.inputs,
          });

          // Replace template variables in formula
          let evaluableFormula = formula;

          // Replace {{ input.xxx }} with actual values
          evaluableFormula = evaluableFormula.replace(
            /\{\{\s*input\.(\w+)\s*\}\}/g,
            (match, key) => {
              return context.input[key] !== undefined ? context.input[key] : 'null';
            }
          );

          // Replace {{ nodes.xxx.outputs.yyy }} with actual values
          evaluableFormula = evaluableFormula.replace(
            /\{\{\s*nodes\.([^.]+)\.outputs\.(\w+)\s*\}\}/g,
            (match, nodeId, outputKey) => {
              return context.nodes[nodeId]?.outputs?.[outputKey] !== undefined
                ? context.nodes[nodeId].outputs[outputKey]
                : 'null';
            }
          );

          // Evaluate the formula
          const result = eval(evaluableFormula);

          console.log(`Formula result for ${currentNode.data.label}:`, {
            originalFormula: formula,
            evaluableFormula,
            result,
          });

          // Update first output with result
          const firstOutputKey = Object.keys(calculatedOutputs)[0];
          if (firstOutputKey) {
            calculatedOutputs[firstOutputKey] = {
              ...calculatedOutputs[firstOutputKey],
              value: result,
            };
          }
        } catch (error) {
          console.error('Formula evaluation error:', error);
          toast.error(`Error in ${currentNode.data.label}: ${error.message}`);
        }
      }

      // Mark node as completed with calculated outputs and resolved inputs
      setNodes((nds) =>
        nds.map((n) =>
          n.id === currentNode.id
            ? {
                ...n,
                data: {
                  ...n.data,
                  status: 'Completed',
                  outputs: calculatedOutputs,
                  inputs: resolvedInputs,
                },
              }
            : n
        )
      );

      // Update currentNodes array with the calculated outputs and resolved inputs for next iteration
      currentNodes = currentNodes.map((n) =>
        n.id === currentNode.id
          ? {
              ...n,
              data: {
                ...n.data,
                status: 'Completed',
                outputs: calculatedOutputs,
                inputs: resolvedInputs,
              },
            }
          : n
      );

      // Update selectedNode if it's the current completed node
      setSelectedNode((prev) => {
        if (prev?.id === currentNode.id) {
          return {
            ...prev,
            data: {
              ...prev.data,
              status: 'Completed',
              outputs: calculatedOutputs,
              inputs: resolvedInputs,
            },
          };
        }
        return prev;
      });

      // Add node to executedNodes for sidebar with calculated outputs and resolved inputs
      setExecutedNodes((prev) => [
        ...prev,
        {
          ...currentNode,
          data: {
            ...currentNode.data,
            status: 'Completed',
            outputs: calculatedOutputs,
            inputs: resolvedInputs,
          },
        },
      ]);
    }

    setIsExecuting(false);
    setCurrentExecutingNode(null);
    toast.success('Flow execution completed');
  }, [isExecuting, nodes, edges, onExecute, setNodes]);

  const nodeLayoutSignature = useMemo(
    () =>
      nodes
        .map((node) => `${node.id}:${Math.round(node.position.x)}:${Math.round(node.position.y)}`)
        .sort()
        .join('|'),
    [nodes]
  );

  const fitAllNodesToViewport = useCallback(
    (instance, duration = 360) => {
      if (!instance || nodes.length === 0) {
        return;
      }

      instance.fitView({
        padding: 0.24,
        includeHiddenNodes: true,
        minZoom: FLOW_MIN_ZOOM,
        maxZoom: 1,
        duration,
      });
    },
    [nodes.length]
  );

  useEffect(() => {
    hasAppliedInitialFitRef.current = false;
    hasAppliedWideFlowWrapRef.current = false;
  }, [flowId]);

  useEffect(() => {
    if (hasAppliedWideFlowWrapRef.current) {
      return;
    }

    if (runningNodeId || nodes.length < FLOW_WRAP_COLUMNS + 1) {
      return;
    }

    const xPositions = nodes.map((node) => Number(node.position?.x) || 0);
    const yPositions = nodes.map((node) => Number(node.position?.y) || 0);
    const minX = Math.min(...xPositions);
    const maxX = Math.max(...xPositions);
    const minY = Math.min(...yPositions);
    const maxY = Math.max(...yPositions);

    const isSingleRow = maxY - minY <= 40;
    const isTooWide = maxX - minX > FLOW_WRAP_COLUMNS * (FLOW_WRAP_X_GAP - 40);

    if (!isSingleRow || !isTooWide) {
      hasAppliedWideFlowWrapRef.current = true;
      return;
    }

    const adjacency = new Map();
    const inDegree = new Map();
    const nodeById = new Map();

    nodes.forEach((node) => {
      adjacency.set(node.id, []);
      inDegree.set(node.id, 0);
      nodeById.set(node.id, node);
    });

    edges.forEach((edge) => {
      if (!nodeById.has(edge.source) || !nodeById.has(edge.target)) {
        return;
      }
      adjacency.get(edge.source).push(edge.target);
      inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
    });

    const sortByXThenId = (nodeA, nodeB) => {
      const ax = Number(nodeA.position?.x) || 0;
      const bx = Number(nodeB.position?.x) || 0;
      if (ax === bx) {
        return nodeA.id.localeCompare(nodeB.id);
      }
      return ax - bx;
    };

    const queue = [...nodes]
      .filter((node) => (inDegree.get(node.id) || 0) === 0)
      .sort(sortByXThenId)
      .map((node) => node.id);

    const orderedIds = [];
    while (queue.length > 0) {
      const currentId = queue.shift();
      orderedIds.push(currentId);

      const children = adjacency.get(currentId) || [];
      children.forEach((childId) => {
        const nextInDegree = (inDegree.get(childId) || 0) - 1;
        inDegree.set(childId, nextInDegree);
        if (nextInDegree === 0) {
          queue.push(childId);
        }
      });
    }

    // Fallback for disconnected/cyclic leftovers.
    if (orderedIds.length < nodes.length) {
      const visited = new Set(orderedIds);
      const leftovers = [...nodes]
        .filter((node) => !visited.has(node.id))
        .sort(sortByXThenId)
        .map((node) => node.id);
      orderedIds.push(...leftovers);
    }

    const orderedByFlow = orderedIds.map((id) => nodeById.get(id)).filter(Boolean);

    if (orderedByFlow.length !== nodes.length) {
      return;
    }

    const positionMap = new Map();
    orderedByFlow.forEach((node, index) => {
      const row = Math.floor(index / FLOW_WRAP_COLUMNS);
      const col = index % FLOW_WRAP_COLUMNS;
      const visualCol = row % 2 === 1 ? FLOW_WRAP_COLUMNS - 1 - col : col;
      positionMap.set(node.id, {
        x: FLOW_WRAP_START_X + visualCol * FLOW_WRAP_X_GAP,
        y: FLOW_WRAP_START_Y + row * FLOW_WRAP_Y_GAP,
      });
    });

    hasAppliedWideFlowWrapRef.current = true;
    hasAppliedInitialFitRef.current = false;

    setNodes((currentNodes) =>
      currentNodes.map((node) => {
        const nextPosition = positionMap.get(node.id);
        if (!nextPosition) {
          return node;
        }
        return {
          ...node,
          position: nextPosition,
        };
      })
    );
  }, [edges, nodes, runningNodeId, setNodes]);

  useEffect(() => {
    if (!reactFlowInstance || nodes.length === 0 || runningNodeId) {
      return;
    }

    if (hasAppliedInitialFitRef.current) {
      return;
    }

    hasAppliedInitialFitRef.current = true;

    const initialFitTimeout = window.setTimeout(() => {
      fitAllNodesToViewport(reactFlowInstance, 420);
    }, 80);

    // second pass after layout settles (sidebars/panels) so all nodes are visible.
    const settleFitTimeout = window.setTimeout(() => {
      fitAllNodesToViewport(reactFlowInstance, 260);
    }, 260);

    return () => {
      window.clearTimeout(initialFitTimeout);
      window.clearTimeout(settleFitTimeout);
    };
  }, [fitAllNodesToViewport, nodeLayoutSignature, nodes.length, reactFlowInstance, runningNodeId]);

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
      window.requestAnimationFrame(() =>
        reactFlowInstance?.fitView?.({ padding: 0.2, includeHiddenNodes: true })
      );
    },
    [addNodeEdge, closeAddNodeModal, nodes, reactFlowInstance, setEdges, setNodes]
  );

  const decoratedEdges = useMemo(() => {
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const autoSourceHandles = new Set(['source', 'source-left', 'source-top', 'source-bottom']);
    const autoTargetHandles = new Set(['target', 'target-right', 'target-top', 'target-bottom']);
    const rowBreakThreshold = Math.max(72, Math.round(FLOW_WRAP_Y_GAP * 0.48));

    const getNodeCenter = (node) => {
      const width = node?.measured?.width || node?.width || 220;
      const height = node?.measured?.height || node?.height || 72;
      return {
        x: (Number(node?.position?.x) || 0) + width / 2,
        y: (Number(node?.position?.y) || 0) + height / 2,
      };
    };

    return edges.map((edge) => {
      const sourceNode = nodeById.get(edge.source);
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
      // Edge turns red when target fails
      else if (targetNode?.data?.status === 'Failed') {
        edgeStatus = 'failed';
      }

      let sourceHandle = edge.sourceHandle || 'source';
      let targetHandle = edge.targetHandle || 'target';

      const isSourceAutoHandle = autoSourceHandles.has(sourceHandle);
      const isTargetAutoHandle = autoTargetHandles.has(targetHandle);

      if (sourceNode && targetNode && isSourceAutoHandle && isTargetAutoHandle) {
        const sourceCenter = getNodeCenter(sourceNode);
        const targetCenter = getNodeCenter(targetNode);
        const deltaX = targetCenter.x - sourceCenter.x;
        const deltaY = targetCenter.y - sourceCenter.y;

        // For wrapped rows, move between rows using bottom/top handles.
        if (Math.abs(deltaY) >= rowBreakThreshold) {
          if (deltaY >= 0) {
            sourceHandle = 'source-bottom';
            targetHandle = 'target-top';
          } else {
            sourceHandle = 'source-top';
            targetHandle = 'target-bottom';
          }
        } else if (deltaX >= 0) {
          // Left-to-right row.
          sourceHandle = 'source';
          targetHandle = 'target';
        } else {
          // Right-to-left row.
          sourceHandle = 'source-left';
          targetHandle = 'target-right';
        }
      }

      return {
        ...edge,
        sourceHandle,
        targetHandle,
        'data-status': edgeStatus,
        data: {
          ...edge.data,
          status: edgeStatus,
          isExecuting: isExecuting,
          onRequestInsert: () =>
            handleOpenAddNodeModal({ id: edge.id, source: edge.source, target: edge.target }),
        },
      };
    });
  }, [edges, nodes, isExecuting, handleOpenAddNodeModal]);

  const decoratedNodes = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          onDelete: () => handleDeleteNode(node.id),
          onCopy: () => handleCopyNode(node.id),
          onPlay: () => handlePlayNode(node.id),
          onAddBranchLeft: () => handleAddBranchLeft(node.id),
          onAddBranchRight: () => handleAddBranchRight(node.id),
        },
      })),
    [
      nodes,
      handleDeleteNode,
      handleCopyNode,
      handlePlayNode,
      handleAddBranchLeft,
      handleAddBranchRight,
    ]
  );

  const handleSubmit = useCallback(async () => {
    // Build dynamic payload from current canvas state
    try {
      // Build adjacency list for execution graph
      const adjacencyList = new Map();
      const inDegree = new Map();

      nodes.forEach((node) => {
        adjacencyList.set(node.id, []);
        inDegree.set(node.id, 0);
      });

      edges.forEach((edge) => {
        adjacencyList.get(edge.source).push(edge.target);
        inDegree.set(edge.target, inDegree.get(edge.target) + 1);
      });

      // Build execution order (topological sort)
      const executionOrder = [];
      const parallelGroups = [];
      const queue = [];

      nodes.forEach((node) => {
        if (inDegree.get(node.id) === 0) {
          queue.push({ id: node.id, level: 0 });
        }
      });

      let currentLevel = 0;
      const processedLevels = new Map();

      while (queue.length > 0) {
        const currentLevelNodes = queue.filter((item) => item.level === currentLevel);

        if (currentLevelNodes.length === 0) {
          currentLevel++;
          continue;
        }

        const levelNodeIds = currentLevelNodes.map((item) => item.id);
        parallelGroups.push({
          level: currentLevel,
          nodes: levelNodeIds,
          canRunInParallel: levelNodeIds.length > 1,
        });

        currentLevelNodes.forEach((item) => {
          executionOrder.push(item.id);
          processedLevels.set(item.id, currentLevel);
          const index = queue.indexOf(item);
          queue.splice(index, 1);

          const children = adjacencyList.get(item.id) || [];
          children.forEach((childId) => {
            const childInDegree = inDegree.get(childId) - 1;
            inDegree.set(childId, childInDegree);

            if (childInDegree === 0) {
              queue.push({ id: childId, level: currentLevel + 1 });
            }
          });
        });
      }

      // Build dynamic payload from canvas - using actual node data
      const flowPayload = {
        id: flowId || `flow-${Date.now()}`,
        name: flowMetadata.name,
        description: flowMetadata.description,
        version: flowMetadata.version,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),

        // Execution configuration
        execution: {
          mode: 'graph',
          timeout: 300000,
          retryPolicy: {
            enabled: true,
            maxRetries: 3,
            backoff: 'exponential',
          },
        },

        // Build variables from actual node inputs marked as global
        variables: {},

        nodes: nodes.map((node) => ({
          id: node.id,
          type: node.data.nodeType || node.type,
          name: node.data.label,
          description: node.data.description || '',
          position: node.position,

          // Use actual node config
          config: node.data.config || {},

          // Include inputs and outputs
          inputs: node.data.inputs || {},
          outputs: node.data.outputs || {},

          // Include dependencies
          dependencies: edges.filter((e) => e.target === node.id).map((e) => e.source),

          // Execution metadata
          execution: {
            status: node.data.status === 'Completed' ? 'completed' : 'idle',
            startTime: null,
            endTime: null,
            duration: null,
            error: null,
            retryCount: 0,
          },

          // UI properties
          ui: {
            isStarter: node.data.isStarter || false,
            isTerminal: node.data.isTerminal || false,
            showSourceHandle: node.data.showSourceHandle ?? true,
            showTargetHandle: node.data.showTargetHandle ?? true,
          },
        })),

        connections: edges.map((edge) => {
          // Get source and target nodes
          const targetNode = nodes.find((n) => n.id === edge.target);

          // Build field-level mappings from target node inputs
          const fieldMappings = [];
          if (targetNode?.data?.inputs) {
            Object.entries(targetNode.data.inputs).forEach(([inputKey, inputConfig]) => {
              // If this input comes from the source node
              if (inputConfig.source === 'node' && inputConfig.sourceNode === edge.source) {
                fieldMappings.push({
                  sourceOutput: inputConfig.sourceOutput || 'result',
                  targetInput: inputKey,
                });
              }
            });
          }

          return {
            id: edge.id,
            source: edge.source,
            target: edge.target,
            sourceHandle: edge.sourceHandle || 'source',
            targetHandle: edge.targetHandle || 'target',
            type: edge.type || 'default',
            label: edge.label || '',
            data: {
              mappings: fieldMappings,
              status: 'idle',
            },
          };
        }),

        // Execution graph
        executionGraph: {
          executionOrder,
          parallelGroups,
          criticalPath: executionOrder,
          estimatedDuration: parallelGroups.length * 1000,
        },
      };

      // Console log the payload for review with pretty formatting
      console.log('='.repeat(80));
      console.log('FLOW SUBMISSION PAYLOAD');
      console.log('='.repeat(80));
      console.log(JSON.stringify(flowPayload, null, 2));
      console.log('='.repeat(80));
      console.log('Summary:');
      console.log(`- Total Nodes: ${flowPayload.nodes.length}`);
      console.log(`- Total Connections: ${flowPayload.connections.length}`);
      console.log(`- Execution Order: ${flowPayload.executionGraph.executionOrder.join(' → ')}`);
      console.log(`- Parallel Groups: ${flowPayload.executionGraph.parallelGroups.length}`);
      console.log('='.repeat(80));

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

  // Add state for editing flow name
  const [isEditingFlowName, setIsEditingFlowName] = useState(false);
  const [editingFlowName, setEditingFlowName] = useState(flowMetadata.name);

  // Handle flow name editing
  const handleFlowNameEdit = useCallback(() => {
    setIsEditingFlowName(true);
    setEditingFlowName(flowMetadata.name);
  }, [flowMetadata.name]);

  const handleFlowNameSave = useCallback(() => {
    setFlowMetadata((prev) => ({ ...prev, name: editingFlowName }));
    setIsEditingFlowName(false);
    toast.success('Flow name updated');
  }, [editingFlowName]);

  const handleFlowNameCancel = useCallback(() => {
    setEditingFlowName(flowMetadata.name);
    setIsEditingFlowName(false);
  }, [flowMetadata.name]);

  const handleFlowNameKeyDown = useCallback(
    (e) => {
      if (e.key === 'Enter') {
        handleFlowNameSave();
      } else if (e.key === 'Escape') {
        handleFlowNameCancel();
      }
    },
    [handleFlowNameSave, handleFlowNameCancel]
  );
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
      <div className="flex justify-between p-3 border-b border-border">
        <div className="flex items-center">
          {isEditingFlowName ? (
            <div className="flex items-center gap-2">
              <Input
                value={editingFlowName}
                onChange={(e) => setEditingFlowName(e.target.value)}
                onKeyDown={handleFlowNameKeyDown}
                onBlur={handleFlowNameSave}
                className="text-lg h-7 min-w-[180px]"
                autoFocus
                placeholder="Enter flow name"
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={handleFlowNameSave}
                className="h-8 px-2 text-green-600"
              >
                ✓
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleFlowNameCancel}
                className="h-8 px-2 text-red-600"
              >
                ✕
              </Button>
            </div>
          ) : (
            <h2
              className="text-lg font-semibold cursor-pointer hover:text-blue-600 transition-colors"
              onClick={handleFlowNameEdit}
              title="Click to edit flow name"
            >
              {flowMetadata.name}
            </h2>
          )}
        </div>
        <div className="flex flex-row gap-x-1.5">
          <Button
            variant="outline"
            type="button"
            size="sm"
            className="h-8 px-2 text-xs gap-1 [&_svg]:size-3.5"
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
                debugNodesRef.current = debugOrder;
                debugStepRef.current = 0;
                // handleDebugStep will be triggered by useEffect below
              } else {
                // If already in debug mode, update debug order in case nodes/edges changed, then step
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
            className="h-8 px-2 text-xs gap-1 [&_svg]:size-3.5"
            onClick={handleExecuteFlow}
            disabled={!onExecute && isExecuting}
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
          <Button
            variant="outline"
            type="button"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={handleSubmit}
          >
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

                  {/* Show Inputs */}
                  {node.data?.inputs && Object.keys(node.data.inputs).length > 0 && (
                    <div className="mt-3 p-2 bg-secondary/50 rounded text-xs">
                      <p className="font-medium mb-1">Inputs:</p>
                      {Object.entries(node.data.inputs)
                        .filter(([, input]) => {
                          // Show if: has value, is mapped from another node, or is required
                          return (
                            (input.value !== null &&
                              input.value !== undefined &&
                              input.value !== '') ||
                            input.source === 'node' ||
                            input.required
                          );
                        })
                        .map(([key, input]) => (
                          <div key={key} className="ml-2 mb-1">
                            <span className="text-muted-foreground">{key}:</span>{' '}
                            <span className="font-mono">
                              {input.value !== null && input.value !== undefined
                                ? JSON.stringify(input.value)
                                : 'null'}
                            </span>
                            {input.source === 'node' && input.sourceNode && (
                              <span className="text-muted-foreground text-[10px] ml-1">
                                (from {input.sourceNode})
                              </span>
                            )}
                          </div>
                        ))}
                    </div>
                  )}

                  {/* Show Formula/Calculation */}
                  {node.data?.config?.formula && (
                    <div className="mt-2 p-2 bg-primary/10 rounded text-xs">
                      <p className="font-medium mb-1">Formula:</p>
                      <p className="font-mono text-[10px] break-all">{node.data.config.formula}</p>
                    </div>
                  )}

                  {/* Show Outputs */}
                  {node.data?.outputs && Object.keys(node.data.outputs).length > 0 && (
                    <div className="mt-2 p-2 bg-green-500/10 rounded text-xs">
                      <p className="font-medium mb-1">Outputs:</p>
                      {Object.entries(node.data.outputs).map(([key, output]) => (
                        <div key={key} className="ml-2 mb-1">
                          <span className="text-muted-foreground">{key}:</span>{' '}
                          <span className="font-mono font-semibold text-green-400">
                            {output.value !== null && output.value !== undefined
                              ? JSON.stringify(output.value)
                              : 'null'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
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
              'flow-builder__sidebar relative',
              !selectedNode && 'flow-builder__sidebar--collapsed'
            )}
            style={{ right: 0, overflowY: 'auto', maxHeight: '100vh' }}
          >
            {selectedNode ? (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  className="absolute right-3 top-3 z-20 h-7 w-7 rounded-full bg-background/80 backdrop-blur"
                  onClick={() => setSelectedNode(null)}
                  aria-label="Close node details"
                >
                  <X className="h-4 w-4" />
                </Button>
                <NodeConfigPanel
                  node={selectedNode}
                  nodes={nodes}
                  edges={edges}
                  onUpdateNode={handleUpdateNode}
                />
              </>
            ) : (
              <>
                <div className="p-4">
                  <p className="flow-builder__sidebar-label">Execution in progress</p>
                  <h2 className="flow-builder__sidebar-title">Node execution details</h2>
                </div>
              </>
            )}
          </aside>
        )}

        <section className="flow-builder__workspace">
          {runningNodeId && (
            <div className="flow-builder__execution-strip">
              <span className="flow-builder__execution-strip-dot" />
              <span className="flow-builder__execution-strip-label">Running:</span>
              <span className="flow-builder__execution-strip-node">{runningNodeName}</span>
            </div>
          )}
          <div
            ref={canvasViewportRef}
            className="flow-builder__canvas"
            onDrop={handleDrop}
            onDragOver={handleDragOver}
          >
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
              fitViewOptions={{
                padding: 0.24,
                includeHiddenNodes: true,
                minZoom: FLOW_MIN_ZOOM,
                maxZoom: 1,
              }}
              attributionPosition="bottom-right"
              proOptions={{ hideAttribution: true }}
              defaultEdgeOptions={defaultEdgeOptions}
              deleteKeyCode={['Backspace', 'Delete']}
              multiSelectionKeyCode="Shift"
              className="flow-builder__react-flow"
              minZoom={FLOW_MIN_ZOOM}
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
                style={{ width: 136, height: 96, borderRadius: 12, overflow: 'hidden' }}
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
        isOpen={Boolean(addNodeEdge || addBranchMode)}
        onClose={() => {
          closeAddNodeModal();
          setAddBranchMode(null);
        }}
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
        onNodeSelect={addBranchMode ? handleAddBranchSelection : handleAddNodeSelection}
      />
    </>
  );
}

export default function FlowBuilder({
  flowId,
  initialNodes,
  initialEdges,
  initialFlowData,
  onSubmit,
  onExecute,
}) {
  return (
    <ReactFlowProvider>
      <FlowBuilderCanvas
        flowId={flowId}
        initialNodes={initialNodes}
        initialEdges={initialEdges}
        initialFlowData={initialFlowData}
        onSubmit={onSubmit}
        onExecute={onExecute}
      />
    </ReactFlowProvider>
  );
}

export { serializeFlow, loadFlow, convertBackendFlowToReactFlow } from './utils';
