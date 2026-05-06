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

import { createFlow } from '@/services/apiService';
import { LoadingScreen } from '@/components/LoadingScreen';
import { useAppSelector } from '@/hooks/useRedux';
import { useAgents } from '@/hooks/useAgents';
import { useDiscoveryTools } from '@/hooks/useDiscoveryTools';
import { useVaults } from '@/hooks/useVaults';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub';
import { AddNodeDialog } from './AddNodeDialog';
import { FlowExecutionSidebar } from './FlowBuilderPanels';
import { FlowExecutionDock } from './FlowExecutionDock';
import {
  generateId,
  buildNode,
  validateConnection,
  createDefaultFlow,
  convertBackendFlowToReactFlow,
  unwrapFlowResponse,
  buildBackendFlowPayload,
  defaultEdgeOptions,
} from './utils';
import { nodeTypes, edgeTypes } from './FlowNodes';
import {
  useFlowViewportLayout,
  useFlowVersions,
  useFlowExecutionHistory,
  useFlowNodeSync,
  useFlowHydration,
  useExecutionAutoCenter,
  useFlowExecutionController,
  useDecoratedGraph,
  useFlowNodeInsertion,
  useFlowHeaderConfig,
} from './hooks';
import { resolveFlowVersionValue } from './normalizers';

import './flow-builder.css';
import { DEFAULT_FLOW, FLOW_INITIAL_FIT_MIN_ZOOM, FLOW_MIN_ZOOM, SNAP_GRID } from './constants';
import { cn } from '@/lib/utils';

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
  const [isFlowHydrationLoading, setIsFlowHydrationLoading] = useState(Boolean(flowId));
  const [hasHydrated, setHasHydrated] = useState(false);
  const [selectedNode, setSelectedNode] = useState(null);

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
    return state.flowChat?.chats?.[String(flowId)]?.flowExecution || null;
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
        const effectiveVersion = selectedVersionOverride ?? resolveFlowVersionValue(flowData);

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

  useFlowHydration({
    flowId,
    hasPreloadedFlowData,
    normalizedPreloadedFlowData,
    hydrateFlowData,
    setIsFlowHydrationLoading,
    setSelectedVersion,
    loadedFlowRawRef,
    shouldUseLocalStorage,
    hasHydrated,
    setHasHydrated,
    setNodes,
    setEdges,
    nodes,
    edges,
  });

  const shouldShowEditLoader = Boolean(flowId) && isFlowHydrationLoading;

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

  useExecutionAutoCenter({
    flowExecutionStatus: flowExecution?.flowStatus,
    flowExecutionId: flowExecution?.executionId,
    reactFlowInstance,
    runningNodeId,
    nodes,
    canvasViewportRef,
    lastCenteredNodeIdRef,
    autoCenterTimeoutRef,
  });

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

  const {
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
  } = useFlowNodeInsertion({
    nodes,
    setNodes,
    setEdges,
    reactFlowInstance,
  });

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

  const { handleExecuteFlow } = useFlowExecutionController({
    isExecuting,
    onExecute,
    nodes,
    edges,
    setIsExecutingSidebarOpen,
    setIsExecuting,
    setExecutedNodes,
    setNodes,
    setCurrentExecutingNode,
    setSelectedNode,
  });

  useFlowViewportLayout({
    flowId,
    nodes,
    edges,
    runningNodeId,
    reactFlowInstance,
    setNodes,
    hasAppliedInitialFitRef,
    hasAppliedWideFlowWrapRef,
  });

  const { decoratedEdges, decoratedNodes } = useDecoratedGraph({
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
  });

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

  useFlowHeaderConfig({
    onHeaderConfigChange,
    flowMetadata,
    setFlowMetadata,
    isFlowHydrationLoading,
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
  });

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

  if (shouldShowEditLoader) {
    return (
      <div className="flow-builder-shell">
        <div
          className={cn(
            'justify-center',
            isDarkFlowTheme ? 'flow-builder flow-builder--dark' : 'flow-builder',
            'text-secondary'
          )}
        >
          <LoadingScreen message="Loading flow..." />
        </div>
      </div>
    );
  }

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
              <span className="flow-builder__execution-strip-node text-foreground">{runningNodeName}</span>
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
                color={isDarkFlowTheme ? 'rgba(148, 163, 184, 1)' : 'rgb(203,213,225)'}
              />
              <MiniMap
                className="flow-builder__minimap"
                style={{ width: 136, height: 96, borderRadius: 12, overflow: 'hidden' }}
                nodeColor={() => 'var(--flow-minimap-node)'}
                nodeStrokeWidth={1}
                maskColor={isDarkFlowTheme ? 'rgba(10, 14, 28, 0.74)' : 'rgba(255, 255, 255, 0.82)'}
              />
              <Controls
                className="flow-builder__controls flex items-center gap-1"
                position="bottom-left"
              >
                <button
                  type="button"
                  className={cn(
                    isExecutionHistoryOpen &&
                      executionDockView === 'history' &&
                      'flow-builder__controls-button--active'
                  )}
                  onClick={() => {
                    if (isExecutionHistoryOpen && executionDockView === 'history') {
                      setIsExecutionHistoryOpen(false);
                      return;
                    }
                    setExecutionDockView('history');
                    setIsExecutionHistoryOpen(true);
                  }}
                  aria-label="Show execution history"
                >
                  <History className="h-6 w-6 p-1 mx-auto" />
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
        onClose={handleCloseNodeDialog}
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
