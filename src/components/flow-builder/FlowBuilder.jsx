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
import { History } from 'lucide-react';
import '@xyflow/react/dist/style.css';
import { toast } from 'sonner';
import { useTheme } from 'next-themes';

import { getFlow, createFlow } from '@/services/apiService';
import { useAppSelector } from '@/hooks/useRedux';
import { useAgents } from '@/hooks/useAgents';
import { useDiscoveryTools } from '@/hooks/useDiscoveryTools';
import { useVaults } from '@/hooks/useVaults';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub';
import { AddNodeDialog } from './AddNodeDialog';
import { FlowExecutionSidebar } from './FlowBuilderPanels';
import { FlowExecutionDock } from './FlowExecutionDock';
import { getAgentAvatar } from '@/utils/agent-assets';
import { defaultEdgeOptions } from './edge-config';
import { LOCAL_STORAGE_KEY, SNAP_GRID } from './storage';
import {
  generateId,
  buildNode,
  validateConnection,
  serializeFlow,
  loadFlow,
  createDefaultFlow,
  convertBackendFlowToReactFlow,
  unwrapFlowResponse,
  buildBackendFlowPayload,
  analyzeDependencies,
  evaluateFormulaExpression,
  buildNodeDataFromSelection,
  MIN_HORIZONTAL_NODE_GAP,
  resolveRelativeHandleSide,
  resolveRenderableEdgeHandles,
  WRAP_ROW_GAP,
  WRAP_AFTER_COLUMNS,
} from './utils';
import { nodeTypes, edgeTypes } from './FlowNodes';
import { useFlowVersions } from './useFlowVersions';
import { useFlowExecutionHistory } from './useFlowExecutionHistory';
import { useFlowNodeSync } from './useFlowNodeSync';
import { buildFlowEdgeStatusMap, getFlowEdgeStatus } from './normalizers';

import './flow-builder.css';

const FLOW_MIN_ZOOM = 0.42;
const FLOW_INITIAL_FIT_MIN_ZOOM = 0.68;
const FLOW_WRAP_START_X = 100;
const FLOW_WRAP_START_Y = 90;
const FORMULA_FALLBACK_VALUE = 0;

const DEFAULT_FLOW = {
  nodes: [],
  edges: [],
  name: 'Untitled Flow',
  description: '',
  version: '1.0.0',
};

const toFormulaNumber = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }

  if (typeof value === 'string') {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : FORMULA_FALLBACK_VALUE;
  }

  return FORMULA_FALLBACK_VALUE;
};

function FlowBuilderCanvas({
  flowId,
  initialNodes,
  initialEdges,
  initialFlowData,
  onSubmit,
  onExecute,
  onSelectedVersionChange,
  onHeaderConfigChange,
  onSelectedNodeChange,
  onFlowContextChange,
}) {
  // Debug refs to avoid stale closure
  const debugNodesRef = useRef([]);
  const debugStepRef = useRef(0);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);
  const { resolvedTheme, theme } = useTheme();
  const isDarkFlowTheme = useMemo(
    () => String(resolvedTheme || theme || '').includes('dark'),
    [resolvedTheme, theme]
  );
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
  const [isExecutionHistoryOpen, setIsExecutionHistoryOpen] = useState(false);
  const [executionDockView, setExecutionDockView] = useState('logs');

  const [flowMetadata, setFlowMetadata] = useState({
    name: DEFAULT_FLOW.name || 'Untitled Flow',
    description: DEFAULT_FLOW.description || '',
    version: DEFAULT_FLOW.version || '1.0.0',
  });

  // selectedVersion lives here so hydrateFlowData can set it directly
  const [selectedVersion, setSelectedVersion] = useState(null);

  const loadedFlowRawRef = useRef(null);
  const lastCenteredNodeIdRef = useRef(null);
  const autoCenterTimeoutRef = useRef(null);
  const hasAppliedInitialFitRef = useRef(false);
  const hasAppliedWideFlowWrapRef = useRef(false);
  const canvasViewportRef = useRef(null);

  const flowExecution = useAppSelector((state) => {
    if (!flowId) {
      return null;
    }
    return state.chat?.agentChats?.[String(flowId)]?.flowExecution || null;
  });

  // Use createDefaultFlow utility for initial nodes and edges
  const initialFlow = useMemo(() => {
    if (initialNodes && initialNodes.length > 0) {
      return { nodes: initialNodes, edges: initialEdges || [] };
    }
    return createDefaultFlow();
  }, [initialNodes, initialEdges]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialFlow.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialFlow.edges);

  const normalizedPreloadedFlowData = useMemo(
    () => unwrapFlowResponse(initialFlowData),
    [initialFlowData]
  );
  const hasPreloadedFlowData = useMemo(() => {
    if (
      !flowId ||
      !normalizedPreloadedFlowData ||
      !Array.isArray(normalizedPreloadedFlowData.nodes)
    ) {
      return false;
    }

    if (normalizedPreloadedFlowData.nodes.length === 0) {
      return false;
    }

    if (!normalizedPreloadedFlowData.id) {
      return true;
    }

    return String(normalizedPreloadedFlowData.id) === String(flowId);
  }, [flowId, normalizedPreloadedFlowData]);

  const shouldUseLocalStorage = !flowId && !(initialNodes && initialNodes.length > 0);

  const hydrateFlowData = useCallback(
    (
      flowPayload,
      {
        showSuccessToast = false,
        selectedVersionOverride = undefined,
        updateRawSnapshot = true,
      } = {}
    ) => {
      const flowData = unwrapFlowResponse(flowPayload);
      if (!flowData || typeof flowData !== 'object') {
        return false;
      }

      try {
        const convertedFlow = convertBackendFlowToReactFlow(flowData);
        if (updateRawSnapshot) {
          loadedFlowRawRef.current = flowData;
        }
        hasAppliedInitialFitRef.current = false;
        setNodes(Array.isArray(convertedFlow.nodes) ? convertedFlow.nodes : []);
        setEdges(Array.isArray(convertedFlow.edges) ? convertedFlow.edges : []);
        setFlowMetadata({
          name: convertedFlow.name || flowData.name || 'Untitled Flow',
          description: convertedFlow.description || flowData.description || '',
          version: convertedFlow.version || flowData.version || '1.0.0',
        });
        const effectiveVersion =
          selectedVersionOverride ??
          flowData.latest_version ??
          flowData.latestVersion ??
          flowData.version_number ??
          flowData.versionNumber ??
          null;

        if (
          effectiveVersion !== null &&
          effectiveVersion !== undefined &&
          `${effectiveVersion}`.trim()
        ) {
          setSelectedVersion(String(effectiveVersion));
        }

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

    const preloadVersion =
      normalizedPreloadedFlowData?.latest_version ??
      normalizedPreloadedFlowData?.latestVersion ??
      null;

    hydrateFlowData(normalizedPreloadedFlowData, { selectedVersionOverride: preloadVersion });
  }, [hasPreloadedFlowData, hydrateFlowData, normalizedPreloadedFlowData]);

  // Fetch flow data if flowId is provided (edit mode)
  useEffect(() => {
    if (!flowId || hasPreloadedFlowData) {
      return;
    }

    let isMounted = true;

    const fetchFlowData = async () => {
      try {
        const response = await getFlow(flowId);
        if (!isMounted) {
          return;
        }
        const flowPayload = unwrapFlowResponse(response?.data ?? response);
        if (flowPayload) {
          const preloadVersion = flowPayload.latest_version ?? flowPayload.latestVersion ?? null;
          hydrateFlowData(flowPayload, {
            showSuccessToast: true,
            selectedVersionOverride: preloadVersion,
          });
        }
      } catch (error) {
        console.error('Failed to fetch flow:', error);
        toast.error('Failed to load flow data');
      }
    };

    fetchFlowData();

    return () => {
      isMounted = false;
    };
  }, [flowId, hasPreloadedFlowData, hydrateFlowData]);

  // Clear version + raw snapshot when flowId is removed
  useEffect(() => {
    if (!flowId) {
      setSelectedVersion(null);
      loadedFlowRawRef.current = null;
    }
  }, [flowId]);

  // Version management hook
  const { availableVersions, isVersionLoading, handleVersionChange, refreshVersions } =
    useFlowVersions({
      flowId,
      selectedVersion,
      setSelectedVersion,
      hydrateFlowData,
      loadedFlowRawRef,
      onSelectedVersionChange,
    });

  // Execution history + conversation hook
  const {
    executionHistory,
    isExecutionHistoryLoading,
    executionHistoryError,
    selectedExecutionId,
    isExecutionConversationLoading,
    fetchExecutionHistory,
    handleExecutionSelect,
  } = useFlowExecutionHistory({ flowId, nodes, flowExecution });

  // Node status sync hook
  const { isExecuting, setIsExecuting, currentExecutingNode, setCurrentExecutingNode } =
    useFlowNodeSync({ flowExecution, setNodes, setSelectedNode });

  useEffect(() => {
    if (typeof onSelectedNodeChange === 'function') {
      onSelectedNodeChange(selectedNode);
    }
  }, [onSelectedNodeChange, selectedNode]);

  const flowVersionLabel = useMemo(() => {
    if (!flowId) {
      return 'Draft';
    }

    const selectedVersionOption = availableVersions.find(
      (versionOption) => versionOption.value === String(selectedVersion)
    );
    if (selectedVersionOption?.label) {
      return selectedVersionOption.label;
    }

    return selectedVersion ? `v${selectedVersion}` : `v${flowMetadata.version || '1.0.0'}`;
  }, [availableVersions, flowId, selectedVersion, flowMetadata.version]);

  // Step-by-step debug execution handler
  const handleDebugStep = useCallback(async () => {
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
  }, [isDebugMode, setCurrentExecutingNode, setNodes]);

  // Run debug step when isDebugMode becomes true
  useEffect(() => {
    if (isDebugMode) {
      handleDebugStep();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDebugMode]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    if (!shouldUseLocalStorage) {
      setHasHydrated(true);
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
  }, [setEdges, setNodes, shouldUseLocalStorage]);

  useEffect(() => {
    if (!shouldUseLocalStorage || !hasHydrated || typeof window === 'undefined') {
      return;
    }

    const timer = setTimeout(() => {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, serializeFlow(nodes, edges));
    }, 300);

    return () => clearTimeout(timer);
  }, [nodes, edges, hasHydrated, shouldUseLocalStorage]);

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

  // Reset auto-center tracking when a new execution starts or finishes
  useEffect(() => {
    if (flowExecution?.executionId) {
      lastCenteredNodeIdRef.current = null;
    }
  }, [flowExecution?.executionId]);

  useEffect(() => {
    if (['completed', 'failed', 'error', 'cancelled'].includes(flowExecution?.flowStatus)) {
      lastCenteredNodeIdRef.current = null;
    }
  }, [flowExecution?.flowStatus]);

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
          zoom: currentZoom,
        });
        return;
      }

      reactFlowInstance.fitView?.({
        nodes: [node],
        padding: 0.4,
        duration: 520,
        includeHiddenNodes: true,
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
          'branch-occupied': 'This branch is already mapped. Remove the existing connection first.',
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
              mappings: [],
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
        { data: { ...nodeToCopy.data } }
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

  useEffect(() => {
    if (typeof onFlowContextChange !== 'function') {
      return;
    }

    onFlowContextChange({
      currentExecutingNode,
      onUpdateNode: handleUpdateNode,
    });
  }, [currentExecutingNode, handleUpdateNode, onFlowContextChange]);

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
    setExecutedNodes([]);

    // Reset all nodes to Idle before starting execution
    setNodes((nds) => nds.map((n) => ({ ...n, data: { ...n.data, status: 'Idle' } })));

    // Derive execution order from graph
    const {
      executionOrder: orderedIds,
      hasCycle,
      unresolvedNodeIds = [],
    } = analyzeDependencies(nodes, edges);
    if (hasCycle || orderedIds.length !== nodes.length) {
      setIsExecuting(false);
      setCurrentExecutingNode(null);
      setIsExecutingSidebarOpen(false);
      const cycleNodes = unresolvedNodeIds.length
        ? ` Nodes involved: ${unresolvedNodeIds.join(', ')}.`
        : '';
      toast.error(`Cannot execute flow with cyclic dependencies.${cycleNodes}`);
      return;
    }

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const nodesToExecute = orderedIds
      .map((id) => nodeById.get(id))
      .filter((n) => n && !n.data?.isTerminal);

    // Keep track of latest node states for sequential execution
    let currentNodes = [...nodes];

    for (const node of nodesToExecute) {
      const currentNode = currentNodes.find((n) => n.id === node.id) || node;

      setNodes((nds) =>
        nds.map((n) =>
          n.id === currentNode.id ? { ...n, data: { ...n.data, status: 'Executing' } } : n
        )
      );

      setCurrentExecutingNode({
        ...currentNode,
        data: { ...currentNode.data, status: 'Executing' },
      });

      setSelectedNode((prev) => {
        if (prev?.id === currentNode.id) {
          return { ...prev, data: { ...prev.data, status: 'Executing' } };
        }
        return prev;
      });

      await new Promise((resolve) => setTimeout(resolve, 1500));

      const calculatedOutputs = { ...currentNode.data.outputs };
      const resolvedInputs = { ...currentNode.data.inputs };
      const formula = currentNode.data.config?.formula;

      if (formula) {
        try {
          const context = { input: {}, nodes: {} };

          if (currentNode.data.inputs) {
            Object.entries(currentNode.data.inputs).forEach(([key, input]) => {
              if (input.source === 'node' && input.sourceNode && input.sourceOutput) {
                const sourceNode = currentNodes.find((n) => n.id === input.sourceNode);
                if (sourceNode?.data?.outputs?.[input.sourceOutput]) {
                  const resolvedValue = sourceNode.data.outputs[input.sourceOutput].value;
                  context.input[key] = resolvedValue;
                  resolvedInputs[key] = { ...input, value: resolvedValue };
                } else {
                  context.input[key] = input.value;
                }
              } else {
                context.input[key] = input.value;
              }
            });
          }

          currentNodes.forEach((n) => {
            if (n.id !== currentNode.id && n.data.outputs) {
              context.nodes[n.id] = { outputs: {} };
              Object.entries(n.data.outputs).forEach(([key, output]) => {
                context.nodes[n.id].outputs[key] = output.value;
              });
            }
          });

          // Replace template variables with numeric literals for constrained evaluation.
          let evaluableFormula = formula;
          evaluableFormula = evaluableFormula.replace(/\{\{\s*input\.(\w+)\s*\}\}/g, (_, key) =>
            String(toFormulaNumber(context.input[key]))
          );
          evaluableFormula = evaluableFormula.replace(
            /\{\{\s*nodes\.([^.]+)\.outputs\.(\w+)\s*\}\}/g,
            (_, nodeId, outputKey) =>
              String(toFormulaNumber(context.nodes[nodeId]?.outputs?.[outputKey]))
          );

          const result = evaluateFormulaExpression(evaluableFormula);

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
  }, [isExecuting, nodes, edges, onExecute, setNodes, setIsExecuting, setCurrentExecutingNode]);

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
        minZoom: FLOW_INITIAL_FIT_MIN_ZOOM,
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

    if (runningNodeId || nodes.length < WRAP_AFTER_COLUMNS + 1) {
      return;
    }

    const xPositions = nodes.map((node) => Number(node.position?.x) || 0);
    const yPositions = nodes.map((node) => Number(node.position?.y) || 0);
    const minX = Math.min(...xPositions);
    const maxX = Math.max(...xPositions);
    const minY = Math.min(...yPositions);
    const maxY = Math.max(...yPositions);

    const isSingleRow = maxY - minY <= 40;
    const isTooWide = maxX - minX > WRAP_AFTER_COLUMNS * (MIN_HORIZONTAL_NODE_GAP - 40);

    if (!isSingleRow || !isTooWide) {
      hasAppliedWideFlowWrapRef.current = true;
      return;
    }

    // Use analyzeDependencies for topological sort, then sort roots by x position
    const { executionOrder: orderedIds } = analyzeDependencies(nodes, edges);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    // For the visual grid layout we want x-ordered roots, so re-sort zero-indegree nodes by x
    const nodePositionByOrder = new Map();
    orderedIds.forEach((id, index) => nodePositionByOrder.set(id, index));

    // Fallback: any nodes not in the execution order (disconnected/cyclic)
    const orderedByFlow = [
      ...orderedIds.map((id) => nodeById.get(id)).filter(Boolean),
      ...nodes
        .filter((node) => !nodePositionByOrder.has(node.id))
        .sort((a, b) => {
          const ax = Number(a.position?.x) || 0;
          const bx = Number(b.position?.x) || 0;
          return ax !== bx ? ax - bx : a.id.localeCompare(b.id);
        }),
    ];

    if (orderedByFlow.length !== nodes.length) {
      return;
    }

    const positionMap = new Map();
    orderedByFlow.forEach((node, index) => {
      const row = Math.floor(index / WRAP_AFTER_COLUMNS);
      const col = index % WRAP_AFTER_COLUMNS;
      const visualCol = row % 2 === 1 ? WRAP_AFTER_COLUMNS - 1 - col : col;
      positionMap.set(node.id, {
        x: FLOW_WRAP_START_X + visualCol * MIN_HORIZONTAL_NODE_GAP,
        y: FLOW_WRAP_START_Y + row * WRAP_ROW_GAP,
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
        return { ...node, position: nextPosition };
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

  const decoratedEdges = useMemo(() => {
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edgeStatusByPath = buildFlowEdgeStatusMap({
      edges,
      events: flowExecution?.events,
    });
    const globalFlowStatus = String(flowExecution?.flowStatus || '').trim().toLowerCase();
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

      // If the overall flow is no longer running, stop animating
      // "executing" edges. Treat cancelled executions as completed
      // (green edge) instead of failed (red).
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
          onRequestInsert: () =>
            handleOpenAddNodeModal({ id: edge.id, source: edge.source, target: edge.target }),
        },
      };
    });
  }, [
    edges,
    nodes,
    isExecuting,
    handleOpenAddNodeModal,
    flowExecution?.events,
    flowExecution?.flowStatus,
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
        nodeIndex: index, // Add index to help avoid consecutive icon repeats
        connectedSourceHandles: Array.from(connectedSourceHandlesByNode.get(String(node.id)) || []),
        branchSourceHandlePositions: branchSourceHandlePositionsByNode.get(String(node.id)) || {},
        onDelete: () => handleDeleteNode(node.id),
        onCopy: () => handleCopyNode(node.id),
        onPlay: () => handlePlayNode(node.id),
        onAddBranchLeft: () => handleAddBranchLeft(node.id),
        onAddBranchRight: () => handleAddBranchRight(node.id),
      },
    }));
  }, [
    edges,
    nodes,
    handleDeleteNode,
    handleCopyNode,
    handlePlayNode,
    handleAddBranchLeft,
    handleAddBranchRight,
  ]);

  const submitFlow = useCallback(
    async (saveAsNewVersion = false) => {
      try {
        const flowPayload = buildBackendFlowPayload({
          nodes,
          edges,
          flowMetadata,
          sourceFlow: loadedFlowRawRef.current,
        });

        if (onSubmit) {
          await onSubmit(flowPayload, {
            saveAsNewVersion,
            selectedVersion,
          });

          // After saving a new version, refresh the available versions list
          // so the dropdown includes the newly created version and select it.
          if (saveAsNewVersion && flowId) {
            // Clear current selection so the hook prefers the latest version
            setSelectedVersion(null);
            refreshVersions();
          }

          return;
        }

        await createFlow(flowPayload);
        toast.success('Flow submitted successfully!');
      } catch (error) {
        console.error('Submit error:', error);
        toast.error(error.response?.data?.message || error.message || 'Failed to submit flow');
      }
    },
    [
      edges,
      flowMetadata,
      nodes,
      onSubmit,
      selectedVersion,
      flowId,
      refreshVersions,
      setSelectedVersion,
    ]
  );

  const handleUpdate = useCallback(() => {
    submitFlow(false);
  }, [submitFlow]);

  const handleSaveVersion = useCallback(() => {
    submitFlow(true);
  }, [submitFlow]);

  const [isEditingFlowName, setIsEditingFlowName] = useState(false);
  const [editingFlowName, setEditingFlowName] = useState(flowMetadata.name);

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
    if (typeof onHeaderConfigChange !== 'function') {
      return;
    }

    onHeaderConfigChange({
      flowName: flowMetadata.name,
      isEditMode: Boolean(flowId),
      flowVersionLabel,
      versions: availableVersions,
      selectedVersion,
      onVersionChange: handleVersionChange,
      isVersionLoading,
      isExecuting,
      isExecuteDisabled: !onExecute && isExecuting,
      onExecuteFlow: handleExecuteFlow,
      onSubmit: handleUpdate,
      onSaveVersion: handleSaveVersion,
      isSaveVersionDisabled: !flowId,
      isEditingFlowName,
      editingFlowName,
      onEditingFlowNameChange: setEditingFlowName,
      onFlowNameKeyDown: handleFlowNameKeyDown,
      onFlowNameSave: handleFlowNameSave,
      onFlowNameCancel: handleFlowNameCancel,
      onFlowNameEdit: handleFlowNameEdit,
    });
  }, [
    onHeaderConfigChange,
    flowMetadata.name,
    flowId,
    flowVersionLabel,
    availableVersions,
    selectedVersion,
    handleVersionChange,
    isVersionLoading,
    isExecuting,
    onExecute,
    handleExecuteFlow,
    handleUpdate,
    handleSaveVersion,
    isEditingFlowName,
    editingFlowName,
    handleFlowNameKeyDown,
    handleFlowNameSave,
    handleFlowNameCancel,
    handleFlowNameEdit,
  ]);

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
    <div className="flow-builder-shell">
      <div className={isDarkFlowTheme ? 'flow-builder flow-builder--dark' : 'flow-builder'}>
        <FlowExecutionSidebar
          isOpen={isExecutingSidebarOpen}
          sidebarRef={executedSidebarRef}
          executedNodes={executedNodes}
          currentExecutingNode={currentExecutingNode}
          isDebugMode={isDebugMode}
        />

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
                minZoom: FLOW_INITIAL_FIT_MIN_ZOOM,
                maxZoom: 1,
              }}
              attributionPosition="bottom-right"
              proOptions={{ hideAttribution: true }}
              defaultEdgeOptions={defaultEdgeOptions}
              deleteKeyCode={['Backspace', 'Delete']}
              multiSelectionKeyCode="Shift"
              className="flow-builder__react-flow"
              minZoom={FLOW_MIN_ZOOM}
              colorMode={isDarkFlowTheme ? 'dark' : 'light'}
            >
              <Background
                id="flow-background"
                variant={BackgroundVariant.Dots}
                gap={36}
                size={3}
                color={isDarkFlowTheme ? 'rgba(148, 163, 184, 0.34)' : 'rgb(203,213,225)'}
              />
              <MiniMap
                className="flow-builder__minimap"
                style={{ width: 136, height: 96, borderRadius: 12, overflow: 'hidden' }}
                nodeColor={() => 'var(--flow-minimap-node)'}
                nodeStrokeWidth={1}
                maskColor={isDarkFlowTheme ? 'rgba(10, 14, 28, 0.74)' : 'rgba(255, 255, 255, 0.82)'}
              />
              <Controls className="flow-builder__controls" position="bottom-left">
                <button
                  type="button"
                  onClick={() => {
                    setExecutionDockView('history');
                    setIsExecutionHistoryOpen(true);
                  }}
                  aria-label="Show execution history"
                >
                  <History className="h-7 w-6 p-1 mx-auto" />
                </button>
              </Controls>
            </ReactFlow>
          </div>
        </section>
      </div>
      {flowId ? (
        <FlowExecutionDock
          executions={executionHistory}
          flowEvents={flowExecution?.events || []}
          selectedExecutionId={selectedExecutionId}
          isLoading={isExecutionHistoryLoading}
          isConversationLoading={isExecutionConversationLoading}
          error={executionHistoryError}
          onRefresh={fetchExecutionHistory}
          onSelectExecution={handleExecutionSelect}
          view={executionDockView}
          open={isExecutionHistoryOpen}
          onOpenChange={(nextOpen) => {
            setIsExecutionHistoryOpen(nextOpen);
            if (!nextOpen) {
              setExecutionDockView('logs');
            }
          }}
          onViewChange={setExecutionDockView}
        />
      ) : null}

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
    </div>
  );
}

export default function FlowBuilder({
  flowId,
  initialNodes,
  initialEdges,
  initialFlowData,
  onSubmit,
  onExecute,
  onSelectedVersionChange,
  onHeaderConfigChange,
  setSelectedNode,
  onFlowContextChange,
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
        onSelectedVersionChange={onSelectedVersionChange}
        onHeaderConfigChange={onHeaderConfigChange}
        onSelectedNodeChange={setSelectedNode}
        onFlowContextChange={onFlowContextChange}
      />
    </ReactFlowProvider>
  );
}

// Re-export utility helpers from a separate barrel file to keep this file
// focused on React components and compatible with fast refresh.
