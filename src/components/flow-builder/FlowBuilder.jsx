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
import { IconTool, IconLock, IconDatabase } from '@tabler/icons-react';
import { toast } from 'sonner';
import { useTheme } from 'next-themes';

import {
  getFlow,
  getFlowExecutions,
  getFlowVersion,
  getFlowVersions,
  createFlow,
  getExecutionConversation,
} from '@/services/apiService';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { setAgentConversationHistory, setFlowExecutionSnapshot } from '@/redux/slices/chatSlice';

import { useAgents, useDiscoveryTools, useVaults, useKnowledgeHub } from './hooks';
import { AddNodeDialog } from './AddNodeDialog';
import {
  FlowBuilderTopBar,
  FlowExecutionHistoryBar,
  FlowExecutionSidebar,
  FlowNodeDetailsSidebar,
} from './FlowBuilderPanels';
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
  unwrapFlowResponse,
  buildBackendFlowPayload,
} from './utils';
import { nodeTypes, edgeTypes } from './FlowNodes';

import './flow-builder.css';

const FLOW_MIN_ZOOM = 0.42;
const FLOW_INITIAL_FIT_MIN_ZOOM = 0.68;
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

const normalizeFlowVersionOptions = (payload) => {
  const responsePayload = payload?.data ?? payload;
  const rawVersions = Array.isArray(responsePayload)
    ? responsePayload
    : Array.isArray(responsePayload?.versions)
      ? responsePayload.versions
      : Array.isArray(responsePayload?.items)
        ? responsePayload.items
        : [];

  const seen = new Set();
  const normalized = rawVersions
    .map((entry) => {
      if (entry === null || entry === undefined) {
        return null;
      }

      const rawValue =
        typeof entry === 'object'
          ? (entry.version ??
            entry.version_number ??
            entry.versionNumber ??
            entry.id ??
            entry.latest_version)
          : entry;

      if (rawValue === null || rawValue === undefined || rawValue === '') {
        return null;
      }

      const value = String(rawValue);
      if (seen.has(value)) {
        return null;
      }
      seen.add(value);

      const numericValue = Number(value);
      const labelPrefix = Number.isFinite(numericValue) ? `v${numericValue}` : `v${value}`;

      return {
        value,
        label: typeof entry === 'object' && entry.label ? entry.label : labelPrefix,
      };
    })
    .filter(Boolean);

  return normalized.sort((left, right) => {
    const leftNumber = Number(left.value);
    const rightNumber = Number(right.value);
    if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
      return rightNumber - leftNumber;
    }
    return String(right.value).localeCompare(String(left.value));
  });
};

const normalizeFlowExecutionHistory = (payload) => {
  const responsePayload = payload?.data ?? payload;
  const rawExecutions = Array.isArray(responsePayload)
    ? responsePayload
    : Array.isArray(responsePayload?.executions)
      ? responsePayload.executions
      : Array.isArray(responsePayload?.items)
        ? responsePayload.items
        : [];

  return rawExecutions
    .map((executionEntry, index) => {
      if (executionEntry === null || executionEntry === undefined) {
        return null;
      }

      if (typeof executionEntry !== 'object') {
        const value = String(executionEntry);
        return {
          id: value,
          label: `Execution ${index + 1}`,
          status: '',
          createdAt: null,
        };
      }

      const rawId =
        executionEntry.id ??
        executionEntry.execution_id ??
        executionEntry.executionId ??
        executionEntry.run_id ??
        executionEntry.runId;

      if (!rawId) {
        return null;
      }

      const status =
        executionEntry.status ??
        executionEntry.flow_status ??
        executionEntry.flowStatus ??
        executionEntry.state ??
        '';
      const createdAt =
        executionEntry.created_at ??
        executionEntry.createdAt ??
        executionEntry.started_at ??
        executionEntry.startedAt ??
        executionEntry.timestamp ??
        null;
      const label =
        executionEntry.title ??
        executionEntry.name ??
        executionEntry.label ??
        executionEntry.description ??
        '';

      return {
        id: String(rawId),
        label: label ? String(label) : '',
        status: status ? String(status) : '',
        createdAt,
      };
    })
    .filter(Boolean);
};

const normalizeExecutionConversationPayload = (payload) => {
  const responsePayload = payload?.data ?? payload;
  const rawMessages = Array.isArray(responsePayload?.messages)
    ? responsePayload.messages
    : Array.isArray(responsePayload?.items)
      ? responsePayload.items
      : Array.isArray(responsePayload)
        ? responsePayload
        : [];

  const normalizedMessages = rawMessages
    .map((entry, index) => {
      if (!entry || typeof entry !== 'object') {
        return null;
      }

      const messageId = entry.id || `execution-message-${index + 1}`;
      const createdAt = entry.created_at ?? entry.createdAt ?? entry.timestamp ?? null;

      return {
        id: String(messageId),
        executionId: entry.execution_id ?? entry.executionId ?? responsePayload?.execution_id ?? '',
        flowId: entry.flow_id ?? entry.flowId ?? '',
        nodeId: entry.node_id ?? entry.nodeId ?? '',
        nodeName: entry.node_name ?? entry.nodeName ?? '',
        eventType: entry.event_type ?? entry.eventType ?? '',
        message: typeof entry.message === 'string' ? entry.message : '',
        priority: entry.priority ?? 'low',
        metadata: entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : {},
        createdAt,
      };
    })
    .filter(Boolean)
    .sort((left, right) => {
      const leftTime = new Date(left.createdAt ?? 0).getTime();
      const rightTime = new Date(right.createdAt ?? 0).getTime();
      return leftTime - rightTime;
    });

  const executionId =
    responsePayload?.execution_id ??
    responsePayload?.executionId ??
    normalizedMessages[0]?.executionId ??
    '';

  return {
    count: responsePayload?.count ?? normalizedMessages.length,
    executionId: executionId ? String(executionId) : '',
    messages: normalizedMessages,
  };
};

const normalizeFlowStatusFromExecution = (statusValue) => {
  const normalizedStatus = String(statusValue || '')
    .trim()
    .toLowerCase();

  if (!normalizedStatus) {
    return 'idle';
  }

  if (
    normalizedStatus.includes('fail') ||
    normalizedStatus.includes('error') ||
    normalizedStatus.includes('exception')
  ) {
    return 'failed';
  }

  if (normalizedStatus.includes('cancel')) {
    return 'cancelled';
  }

  if (
    normalizedStatus.includes('running') ||
    normalizedStatus.includes('progress') ||
    normalizedStatus.includes('pending') ||
    normalizedStatus.includes('queue')
  ) {
    return 'running';
  }

  if (
    normalizedStatus.includes('complete') ||
    normalizedStatus.includes('success') ||
    normalizedStatus.includes('succeeded') ||
    normalizedStatus.includes('done')
  ) {
    return 'completed';
  }

  return 'idle';
};

const inferNodeStatusFromConversationEvent = (eventType, flowStatus) => {
  const normalizedEventType = String(eventType || '')
    .trim()
    .toLowerCase();
  const isFailureEvent =
    normalizedEventType.includes('fail') ||
    normalizedEventType.includes('error') ||
    normalizedEventType.includes('exception');
  const isInProgressEvent =
    normalizedEventType.includes('start') ||
    normalizedEventType.includes('running') ||
    normalizedEventType.includes('process') ||
    normalizedEventType.includes('creating') ||
    normalizedEventType.includes('pending') ||
    normalizedEventType.includes('monitor');

  if (isFailureEvent) {
    return 'Failed';
  }

  if (flowStatus === 'running' && isInProgressEvent) {
    return 'Executing';
  }

  if (flowStatus === 'failed' || flowStatus === 'cancelled') {
    return 'Failed';
  }

  return 'Completed';
};

const buildChatMessagesFromExecutionConversation = (messages) =>
  (Array.isArray(messages) ? messages : []).map((entry, index) => ({
    id: entry.id || `execution-chat-${index + 1}`,
    sender: 'agent',
    data: entry.message?.trim() ? entry.message : `Event: ${entry.eventType || 'update'}`,
    model: 'flow-history',
    error: false,
    metadata: {
      ...entry.metadata,
      eventType: entry.eventType || undefined,
      nodeId: entry.nodeId || undefined,
      nodeName: entry.nodeName || undefined,
      priority: entry.priority || undefined,
      timestamp: entry.createdAt || undefined,
      executionId: entry.executionId || undefined,
      flowId: entry.flowId || undefined,
    },
  }));

const buildFlowEventsFromExecutionConversation = (messages, { executionId, flowStatus }) =>
  (Array.isArray(messages) ? messages : []).map((entry, index) => ({
    id: entry.id || `execution-event-${index + 1}`,
    eventType: entry.eventType || 'node_completed',
    nodeId: entry.nodeId || '',
    nodeName: entry.nodeName || '',
    priority: entry.priority || 'low',
    timestamp: entry.createdAt || new Date().toISOString(),
    flowStatus,
    executionId,
    nodeStatus: inferNodeStatusFromConversationEvent(entry.eventType, flowStatus),
    nodeOutput: {
      message: entry.message || '',
      event_type: entry.eventType || '',
    },
  }));

const backfillCompletedAncestorEvents = ({ events, edges, nodes, executionId, flowStatus }) => {
  const safeEvents = Array.isArray(events) ? events : [];
  const safeEdges = Array.isArray(edges) ? edges : [];
  const safeNodes = Array.isArray(nodes) ? nodes.filter((node) => node && node.id) : [];

  if (!safeEvents.length || !safeEdges.length) {
    return safeEvents;
  }

  const reverseAdjacency = new Map();
  safeEdges.forEach((edge) => {
    if (!edge?.source || !edge?.target) {
      return;
    }
    if (!reverseAdjacency.has(edge.target)) {
      reverseAdjacency.set(edge.target, []);
    }
    reverseAdjacency.get(edge.target).push(edge.source);
  });

  const nodeById = new Map(
    safeNodes.map((node) => [
      node.id,
      {
        nodeName: node.data?.label || node.id,
      },
    ])
  );

  const completedSeeds = new Set();
  const failedNodes = new Set();
  const explicitStatuses = new Map();

  safeEvents.forEach((event) => {
    const nodeId = event?.nodeId;
    if (!nodeId) {
      return;
    }

    const status = String(event?.nodeStatus || '')
      .trim()
      .toLowerCase();
    if (status) {
      explicitStatuses.set(nodeId, status);
    }

    if (status === 'failed') {
      failedNodes.add(nodeId);
      return;
    }

    if (status === 'completed') {
      completedSeeds.add(nodeId);
    }
  });

  if (!completedSeeds.size) {
    return safeEvents;
  }

  const ancestorCompletedNodes = new Set();
  const visited = new Set();
  const queue = [...completedSeeds];

  while (queue.length > 0) {
    const currentNodeId = queue.shift();
    const parents = reverseAdjacency.get(currentNodeId) || [];

    parents.forEach((parentNodeId) => {
      if (!parentNodeId || failedNodes.has(parentNodeId)) {
        return;
      }

      if (!visited.has(parentNodeId)) {
        visited.add(parentNodeId);
        queue.push(parentNodeId);
      }

      if (!explicitStatuses.has(parentNodeId)) {
        ancestorCompletedNodes.add(parentNodeId);
      }
    });
  }

  if (!ancestorCompletedNodes.size) {
    return safeEvents;
  }

  const latestTimestamp =
    safeEvents
      .map((event) => event?.timestamp)
      .filter(Boolean)
      .sort()
      .at(-1) || new Date().toISOString();
  const baseTimestamp = new Date(latestTimestamp).getTime();
  const safeBaseTimestamp = Number.isFinite(baseTimestamp) ? baseTimestamp : Date.now();

  const syntheticEvents = [...ancestorCompletedNodes].map((nodeId, index) => {
    const timestamp = new Date(safeBaseTimestamp + index + 1).toISOString();
    const nodeMeta = nodeById.get(nodeId);

    return {
      id: `synthetic-completed-${executionId || 'history'}-${nodeId}`,
      eventType: 'node_completed',
      nodeId,
      nodeName: nodeMeta?.nodeName || nodeId,
      priority: 'low',
      timestamp,
      flowStatus,
      executionId,
      nodeStatus: 'Completed',
      nodeOutput: {
        synthetic: true,
        reason: 'ancestor_backfill_from_completed_downstream',
      },
    };
  });

  return [...safeEvents, ...syntheticEvents];
};

const markAllNodesCompletedForExecution = ({ events, nodes, executionId, flowStatus }) => {
  const safeEvents = Array.isArray(events) ? events : [];
  const safeNodes = Array.isArray(nodes) ? nodes.filter((node) => node && node.id) : [];

  if (!safeNodes.length) {
    return safeEvents;
  }

  const latestTimestamp =
    safeEvents
      .map((event) => event?.timestamp)
      .filter(Boolean)
      .sort()
      .at(-1) || new Date().toISOString();
  const baseTimestamp = new Date(latestTimestamp).getTime();
  const safeBaseTimestamp = Number.isFinite(baseTimestamp) ? baseTimestamp : Date.now();

  const completionEvents = safeNodes.map((node, index) => ({
    id: `synthetic-all-completed-${executionId || 'history'}-${node.id}`,
    eventType: 'node_completed',
    nodeId: node.id,
    nodeName: node.data?.label || node.id,
    priority: 'low',
    timestamp: new Date(safeBaseTimestamp + index + 1).toISOString(),
    flowStatus,
    executionId,
    nodeStatus: 'Completed',
    nodeOutput: {
      synthetic: true,
      reason: 'flow_completed_force_all_nodes_completed',
    },
  }));

  return [...safeEvents, ...completionEvents];
};

function FlowBuilderCanvas({
  flowId,
  initialNodes,
  initialEdges,
  initialFlowData,
  onSubmit,
  onExecute,
  onSelectedVersionChange,
}) {
  const dispatch = useAppDispatch();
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

  const [isExecuting, setIsExecuting] = useState(false);
  const [currentExecutingNode, setCurrentExecutingNode] = useState(null);
  const [flowMetadata, setFlowMetadata] = useState({
    name: DEFAULT_FLOW.name || 'Untitled Flow',
    description: DEFAULT_FLOW.description || '',
    version: DEFAULT_FLOW.version || '1.0.0',
  });
  const [availableVersions, setAvailableVersions] = useState([]);
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [isVersionLoading, setIsVersionLoading] = useState(false);
  const [executionHistory, setExecutionHistory] = useState([]);
  const [isExecutionHistoryLoading, setIsExecutionHistoryLoading] = useState(false);
  const [executionHistoryError, setExecutionHistoryError] = useState(null);
  const [selectedExecutionId, setSelectedExecutionId] = useState(null);
  const [isExecutionConversationLoading, setIsExecutionConversationLoading] = useState(false);
  const loadedFlowRawRef = useRef(null);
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
  const executionHistoryRequestIdRef = useRef(0);
  const executionConversationRequestIdRef = useRef(0);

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

  useEffect(() => {
    if (!flowId) {
      setAvailableVersions([]);
      setSelectedVersion(null);
      loadedFlowRawRef.current = null;
      return;
    }

    let isMounted = true;

    const fetchVersions = async () => {
      try {
        const response = await getFlowVersions(flowId);
        if (!isMounted) {
          return;
        }

        const nextVersions = normalizeFlowVersionOptions(response?.data ?? response);
        setAvailableVersions(nextVersions);

        if (!nextVersions.length) {
          return;
        }

        setSelectedVersion((previousVersion) => {
          if (
            previousVersion &&
            nextVersions.some((versionOption) => versionOption.value === String(previousVersion))
          ) {
            return previousVersion;
          }

          const latestVersion =
            loadedFlowRawRef.current?.latest_version ?? loadedFlowRawRef.current?.latestVersion;
          if (latestVersion !== undefined && latestVersion !== null) {
            const latestMatch = nextVersions.find(
              (versionOption) => versionOption.value === String(latestVersion)
            );
            if (latestMatch) {
              return latestMatch.value;
            }
          }

          return nextVersions[0].value;
        });
      } catch (error) {
        console.error('Failed to fetch flow versions:', error);
        if (isMounted) {
          setAvailableVersions([]);
          toast.warning('Flow versions are unavailable right now. Using latest flow definition.');
        }
      }
    };

    fetchVersions();

    return () => {
      isMounted = false;
    };
  }, [flowId]);

  useEffect(() => {
    if (typeof onSelectedVersionChange === 'function') {
      onSelectedVersionChange(selectedVersion);
    }
  }, [onSelectedVersionChange, selectedVersion]);

  const handleVersionChange = useCallback(
    async (nextVersion) => {
      if (!flowId || !nextVersion) {
        return;
      }

      setIsVersionLoading(true);
      try {
        const response = await getFlowVersion(flowId, nextVersion);
        const flowPayload = unwrapFlowResponse(response?.data ?? response);
        if (!flowPayload || !Array.isArray(flowPayload.nodes)) {
          console.error(
            'Flow version payload is not a full flow definition:',
            response?.data ?? response
          );
          toast.error('Selected version does not include a full flow definition.');
          return;
        }

        const loaded = hydrateFlowData(flowPayload, {
          showSuccessToast: true,
          selectedVersionOverride: nextVersion,
        });
        if (loaded) {
          setSelectedVersion(String(nextVersion));
        }
      } catch (error) {
        console.error('Failed to load selected flow version:', error);
        toast.error('Failed to load selected flow version');
      } finally {
        setIsVersionLoading(false);
      }
    },
    [flowId, hydrateFlowData]
  );

  const fetchExecutionHistory = useCallback(async () => {
    if (!flowId) {
      setExecutionHistory([]);
      setExecutionHistoryError(null);
      setSelectedExecutionId(null);
      return;
    }

    setIsExecutionHistoryLoading(true);
    setExecutionHistoryError(null);
    const requestId = executionHistoryRequestIdRef.current + 1;
    executionHistoryRequestIdRef.current = requestId;

    try {
      const response = await getFlowExecutions(flowId);
      if (requestId !== executionHistoryRequestIdRef.current) {
        return;
      }
      const responsePayload = response?.data ?? response;

      console.info('[FlowBuilder] Flow executions API response', {
        flowId,
        payload: responsePayload,
      });

      const nextExecutionHistory = normalizeFlowExecutionHistory(responsePayload);
      setExecutionHistory(nextExecutionHistory);

      setSelectedExecutionId((previousExecutionId) => {
        if (!previousExecutionId) {
          return previousExecutionId;
        }

        return nextExecutionHistory.some((execution) => execution.id === previousExecutionId)
          ? previousExecutionId
          : null;
      });
    } catch (error) {
      if (requestId !== executionHistoryRequestIdRef.current) {
        return;
      }
      console.error('Failed to fetch flow executions:', error);
      setExecutionHistory([]);
      setExecutionHistoryError(error?.message || 'Unable to load execution history.');
    } finally {
      if (requestId === executionHistoryRequestIdRef.current) {
        setIsExecutionHistoryLoading(false);
      }
    }
  }, [flowId]);

  useEffect(() => {
    if (!flowId) {
      executionHistoryRequestIdRef.current += 1;
      executionConversationRequestIdRef.current += 1;
      setExecutionHistory([]);
      setExecutionHistoryError(null);
      setSelectedExecutionId(null);
      setIsExecutionHistoryLoading(false);
      setIsExecutionConversationLoading(false);
      return;
    }

    fetchExecutionHistory();
  }, [fetchExecutionHistory, flowId]);

  const handleExecutionSelect = useCallback(
    async (execution) => {
      const executionId = execution?.id ? String(execution.id) : '';
      if (!executionId) {
        return;
      }

      setSelectedExecutionId(executionId);
      setIsExecutionConversationLoading(true);
      const requestId = executionConversationRequestIdRef.current + 1;
      executionConversationRequestIdRef.current = requestId;

      try {
        const response = await getExecutionConversation(executionId);
        if (requestId !== executionConversationRequestIdRef.current) {
          return;
        }
        const responsePayload = response?.data ?? response;
        console.info('[FlowBuilder] Execution conversation API response', {
          flowId,
          executionId,
          payload: responsePayload,
        });
        const normalizedConversation = normalizeExecutionConversationPayload(responsePayload);
        const flowStatus = normalizeFlowStatusFromExecution(execution?.status);
        const resolvedExecutionId = normalizedConversation.executionId || executionId;
        const agentId = flowId ? String(flowId) : '';

        if (agentId) {
          const chatMessages = buildChatMessagesFromExecutionConversation(
            normalizedConversation.messages
          );
          dispatch(
            setAgentConversationHistory({
              agentId,
              messages: chatMessages,
              conversationId: null,
            })
          );

          try {
            const flowEvents = buildFlowEventsFromExecutionConversation(
              normalizedConversation.messages,
              {
                executionId: resolvedExecutionId,
                flowStatus,
              }
            );
            let flowEventsForSnapshot = backfillCompletedAncestorEvents({
              events: flowEvents,
              nodes,
              edges,
              executionId: resolvedExecutionId,
              flowStatus,
            });

            if (flowStatus === 'completed') {
              flowEventsForSnapshot = markAllNodesCompletedForExecution({
                events: flowEventsForSnapshot,
                nodes,
                executionId: resolvedExecutionId,
                flowStatus,
              });
            }

            dispatch(
              setFlowExecutionSnapshot({
                agentId,
                executionId: resolvedExecutionId || null,
                flowStatus,
                events: flowEventsForSnapshot,
              })
            );
          } catch (mappingError) {
            console.error('Failed to map execution conversation to flow snapshot:', mappingError);
            dispatch(
              setFlowExecutionSnapshot({
                agentId,
                executionId: resolvedExecutionId || null,
                flowStatus,
                events: [],
              })
            );
          }
        }
      } catch (error) {
        if (requestId !== executionConversationRequestIdRef.current) {
          return;
        }
        console.error('Failed to fetch execution conversation:', error);
        toast.error(error?.message || 'Unable to load execution conversation');
      } finally {
        if (requestId === executionConversationRequestIdRef.current) {
          setIsExecutionConversationLoading(false);
        }
      }
    },
    [dispatch, edges, flowId, nodes]
  );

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
          return;
        }

        await createFlow(flowPayload);
        toast.success('Flow submitted successfully!');
      } catch (error) {
        console.error('Submit error:', error);
        toast.error(error.response?.data?.message || error.message || 'Failed to submit flow');
      }
    },
    [edges, flowMetadata, nodes, onSubmit, selectedVersion]
  );

  const handleUpdate = useCallback(() => {
    submitFlow(false);
  }, [submitFlow]);

  const handleSaveVersion = useCallback(() => {
    submitFlow(true);
  }, [submitFlow]);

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
    <div className="flow-builder-shell">
      <FlowBuilderTopBar
        flowName={flowMetadata.name}
        flowVersionLabel={
          flowId
            ? selectedVersion
              ? `v${selectedVersion}`
              : `v${flowMetadata.version || '1.0.0'}`
            : 'Draft'
        }
        isEditingFlowName={isEditingFlowName}
        editingFlowName={editingFlowName}
        onEditingFlowNameChange={setEditingFlowName}
        onFlowNameKeyDown={handleFlowNameKeyDown}
        onFlowNameSave={handleFlowNameSave}
        onFlowNameCancel={handleFlowNameCancel}
        onFlowNameEdit={handleFlowNameEdit}
        onExecuteFlow={handleExecuteFlow}
        isEditMode={Boolean(flowId)}
        onSubmit={handleUpdate}
        onSaveVersion={handleSaveVersion}
        isSaveVersionDisabled={!flowId}
        versions={availableVersions}
        selectedVersion={selectedVersion}
        onVersionChange={handleVersionChange}
        isVersionLoading={isVersionLoading}
        isExecuting={isExecuting}
        isExecuteDisabled={!onExecute && isExecuting}
      />
      <div className="flow-builder">
        <FlowExecutionSidebar
          isOpen={isExecutingSidebarOpen}
          sidebarRef={executedSidebarRef}
          executedNodes={executedNodes}
          currentExecutingNode={currentExecutingNode}
          isDebugMode={isDebugMode}
        />

        <FlowNodeDetailsSidebar
          selectedNode={selectedNode}
          currentExecutingNode={currentExecutingNode}
          onClose={() => setSelectedNode(null)}
          nodes={nodes}
          edges={edges}
          onUpdateNode={handleUpdateNode}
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
                gap={30}
                size={2}
                color={isDarkFlowTheme ? 'rgba(148, 163, 184, 0.34)' : 'rgba(100, 116, 139, 0.28)'}
              />
              <MiniMap
                className="flow-builder__minimap"
                style={{ width: 136, height: 96, borderRadius: 12, overflow: 'hidden' }}
                nodeColor={() => 'var(--flow-minimap-node)'}
                nodeStrokeWidth={1}
                maskColor={isDarkFlowTheme ? 'rgba(10, 14, 28, 0.74)' : 'rgba(255, 255, 255, 0.82)'}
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
      {flowId ? (
        <FlowExecutionHistoryBar
          executions={executionHistory}
          selectedExecutionId={selectedExecutionId}
          isLoading={isExecutionHistoryLoading}
          isConversationLoading={isExecutionConversationLoading}
          error={executionHistoryError}
          onRefresh={fetchExecutionHistory}
          onSelectExecution={handleExecutionSelect}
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
      />
    </ReactFlowProvider>
  );
}

export { serializeFlow, loadFlow, convertBackendFlowToReactFlow } from './utils';
