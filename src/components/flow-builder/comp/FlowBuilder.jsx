/**
 * FlowBuilder
 *
 * The core canvas component for building and editing flows.
 *
 * Composition pattern — all logic lives in focused hooks:
 *   useFlowGraphState       → nodes, edges, metadata, hydration
 *   useFlowCanvasHandlers   → interaction callbacks (drop, connect, CRUD)
 *   useFlowVersions         → version dropdown
 *   useFlowExecutionHistory → run history & conversation
 *   useFlowNodeSync         → sync running-node status onto canvas nodes
 *   useFlowSubmit           → save / commit-version handlers
 *   useFlowExecutionController → trigger / stop execution
 *   useFlowExecutionStrip   → running-node name + live timers
 *   useFlowViewportLayout   → fit-view & wide-flow wrap
 *   useExecutionAutoCenter  → auto-pan to executing node
 *   useDecoratedGraph       → add UI decorations to nodes/edges
 *   useFlowReduxSync        → dual-write local state → Redux store
 *   useFlowHeaderConfig     → populate the parent header bar
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';

import { useAppSelector, useAppDispatch } from '@/hooks/useRedux';
import { eventBus } from '@/lib/eventBus';
import { useFlowBuilderContext } from '../useFlowBuilderContext';
import {
  selectPageMode,
  setFlowOverview,
  selectExecutionHistory,
  setBuilderSidebarTab,
} from '@/redux/slices/flowBuilderSlice';
import { getAgentAvatar } from '@/utils/agent-assets';
import {
  buildNode,
  buildNodeDataFromSelection,
  defaultEdgeOptions,
  serializeFlowVariablesForBackend,
} from '../utils';
import { FLOW_INITIAL_FIT_MIN_ZOOM, FLOW_MIN_ZOOM, SNAP_GRID } from '../constants';
import {
  useDecoratedGraph,
  useExecutionAutoCenter,
  useFlowExecutionController,
  useFlowHeaderConfig,
  useFlowNodeSync,
  useFlowVersions,
  useFlowViewportLayout,
  useFlowCanvasHandlers,
  useFlowExecutionStrip,
  useFlowGraphState,
  useFlowReduxSync,
  useFlowSubmit,
} from '../hooks';
import { nodeTypes, edgeTypes } from './FlowNodes';
import { AddNodePicker, ADD_NODE_PICKER_NODE_COUNT } from './AddNodePicker';
import { CustomFlowControls } from './CustomFlowControls';
import { FlowExecutionDock } from './FlowExecutionDock';
import { FlowExecutionSidebar } from './FlowExecutionSidebar';
import { buildSerializableFlowOverviewSteps } from '../serialization';

import '../flow-builder.css';
import { GitFork, InfoIcon, Plus, Sparkles } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

const getFlowVariableValue = (variable) =>
  variable?.value ?? variable?.default_value ?? variable?.defaultValue ?? '';

const getMissingRequiredFlowVariables = (variables) =>
  (Array.isArray(variables) ? variables : []).filter((variable) => {
    if (!variable?.required) return false;
    const value = getFlowVariableValue(variable);
    return value === undefined || value === null || (typeof value === 'string' && !value.trim());
  });

const getFlowOverviewStatus = ({ flowId, isExecuting }) => {
  if (isExecuting) {
    return 'inprogress';
  }

  if (flowId) {
    return 'idle';
  }

  return 'draft';
};

const getExecutionStripDotStyle = ({ flowStatus, isFlowDone }) => {
  if (!isFlowDone) {
    return undefined;
  }

  if (flowStatus === 'completed') {
    return { backgroundColor: 'var(--color-success, #22c55e)', animation: 'none' };
  }

  if (flowStatus === 'failed') {
    return {
      backgroundColor: 'var(--destructive)',
      animation: 'none',
      boxShadow: '0 0 6px var(--destructive)',
      alignSelf: 'center',
    };
  }

  return undefined;
};

const getViewModeMessage = (canEnterEditMode) => {
  if (canEnterEditMode) {
    return 'You\u2019re in view mode \u2014 switch to Edit to make changes';
  }

  return 'You\u2019re in view mode';
};

function FlowExecutionStrip({
  canEnterEditMode,
  completedNodeCount,
  flowStatus,
  isFlowDone,
  nodeCount,
  nodeDurationLabel,
  pageMode,
  runningNodeId,
  runningNodeName,
  totalDurationLabel,
}) {
  if (runningNodeId || isFlowDone) {
    return (
      <div className="flow-builder__execution-strip">
        <span
          className="flow-builder__execution-strip-dot"
          style={getExecutionStripDotStyle({ flowStatus, isFlowDone })}
        />
        {isFlowDone ? (
          <div className="flex flex-1 justify-between">
            <span className="flow-builder__execution-strip-label text-muted-foreground capitalized">
              {flowStatus === 'completed' ? (
                <span className="text-success">Completed</span>
              ) : (
                <span className="text-destructive">Failed</span>
              )}
            </span>

            {totalDurationLabel && (
              <span className="text-xs text-muted-foreground" title="Total execution time">
                {completedNodeCount}/{nodeCount} steps ·{' '}
                <span className="text-foreground">{totalDurationLabel}</span>
              </span>
            )}
          </div>
        ) : (
          <>
            {nodeDurationLabel && (
              <span className="flow-builder__execution-strip-duration" title="Node duration">
                {nodeDurationLabel}
              </span>
            )}
            <span className="flow-builder__execution-strip-label text-muted-foreground">
              Running:
            </span>
            <span className="flow-builder__execution-strip-node text-foreground">
              {runningNodeName}
            </span>
            {totalDurationLabel && (
              <span className="text-xs text-muted-foreground" title="Total execution time">
                {completedNodeCount}/{nodeCount} steps ·{' '}
                <span className="text-foreground">{totalDurationLabel}</span>
              </span>
            )}
          </>
        )}
      </div>
    );
  }

  if (pageMode === 'view') {
    return (
      <div className="flow-builder__execution-strip text-xs text-muted-foreground font-semibold">
        <InfoIcon size={14} />
        {getViewModeMessage(canEnterEditMode)}
      </div>
    );
  }

  return null;
}

FlowExecutionStrip.propTypes = {
  canEnterEditMode: PropTypes.bool,
  completedNodeCount: PropTypes.number,
  flowStatus: PropTypes.string,
  isFlowDone: PropTypes.bool,
  nodeCount: PropTypes.number,
  nodeDurationLabel: PropTypes.string,
  pageMode: PropTypes.string,
  runningNodeId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  runningNodeName: PropTypes.string,
  totalDurationLabel: PropTypes.string,
};

function EmptyStartOverlay({
  isCreatePage,
  isFlowHydrationLoading,
  nodeCount,
  onAddFirstNode,
  onOpenAIChat,
}) {
  if (!isCreatePage || nodeCount !== 0 || isFlowHydrationLoading) {
    return null;
  }

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
      <div className="pointer-events-auto flex max-w-md flex-col items-center gap-5 px-6 text-center">
        <div className="relative">
          <div className="grid h-16 w-16 place-items-center rounded-2xl border border-border bg-card shadow-lg">
            <GitFork size={28} className="text-primary" />
          </div>
          <span className="absolute -bottom-1.5 -right-1.5 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <Sparkles size={13} />
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            Start from scratch
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Build your flow step by step. Open the node picker to add any of the{' '}
            {ADD_NODE_PICKER_NODE_COUNT} node types, organized by category.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onAddFirstNode}
            className="group inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
          >
            <Plus size={16} className="transition-transform group-hover:rotate-90" />
            Add first step
          </button>
          {typeof onOpenAIChat === 'function' && (
            <button
              type="button"
              disabled={true}
              onClick={onOpenAIChat}
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground opacity-60 shadow-sm transition-colors"
            >
              <Sparkles size={14} />
              Ask AI
            </button>
          )}
        </div>
        <span className="text-xs text-muted-foreground">
          Tip: press{' '}
          <kbd className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
            /
          </kbd>{' '}
          or{' '}
          <kbd className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
            N
          </kbd>{' '}
          to open the node picker
        </span>
        <a
          href="#"
          className="text-xs text-muted-foreground transition-colors cursor-not-allowed"
          onClick={(event) => event.preventDefault()}
        >
          Browse starter templates &rarr;
        </a>
      </div>
    </div>
  );
}

EmptyStartOverlay.propTypes = {
  isCreatePage: PropTypes.bool,
  isFlowHydrationLoading: PropTypes.bool,
  nodeCount: PropTypes.number,
  onAddFirstNode: PropTypes.func.isRequired,
  onOpenAIChat: PropTypes.func,
};

// ─────────────────────────────────────────────────────────────────────────────
// Inner canvas (wrapped in ReactFlowProvider below)
// ─────────────────────────────────────────────────────────────────────────────
function FlowBuilderCanvas({ flowId, initialNodes, initialEdges, initialFlowData, isCreatePage }) {
  const { resolvedTheme, theme } = useTheme();
  const isDarkFlowTheme = String(resolvedTheme || theme || '').includes('dark');

  const dispatch = useAppDispatch();
  // Read pageMode from Redux — written by useFlowReduxSync, setPageMode dispatched by useFlowSubmit
  const pageMode = useAppSelector(selectPageMode);

  // All callback props come from the nearest FlowModeProvider (FlowBuilderContext.Provider) —
  // no prop drilling needed between FlowsBuilderView → FlowBuilder → canvas.
  const ctx = useFlowBuilderContext();
  const onOpenAIChat = ctx?.onOpenAIChat;
  const onSubmit = ctx?.onSubmit;
  const onExecute = ctx?.onExecute;
  const onSelectedVersionChange = ctx?.onSelectedVersionChange;
  const onHeaderConfigChange = ctx?.onHeaderConfigChange;
  const onFlowContextChange = ctx?.onFlowContextChange;
  const canEnterEditMode = ctx?.canEnterEditMode ?? true;

  // ── Core graph state ─────────────────────────────────────────────────────
  const {
    nodes,
    setNodes,
    onNodesChange,
    edges,
    setEdges,
    onEdgesChange,
    selectedNode,
    setSelectedNode,
    clearSelectedNode,
    flowMetadata,
    setFlowMetadata,
    hasUnsavedChanges,
    setHasUnsavedChanges,
    isFlowHydrationLoading,
    selectedVersion,
    setSelectedVersion,
    flowVisibility,
    flowReadOnly,
    loadedFlowRawRef,
    hasAppliedInitialFitRef,
    hasAppliedWideFlowWrapRef,
    baselineFlowStateRef,
    hydrateFlowData,
    flowExecution,
  } = useFlowGraphState({ flowId, initialNodes, initialEdges, initialFlowData });

  // ── Canvas interaction handlers ───────────────────────────────────────────
  const {
    reactFlowInstance,
    handleInit,
    onConnect,
    handleDrop,
    handleDragOver,
    handleDeleteNode,
    handleCopyNode,
    handlePlayNode,
    handleUpdateNode,
    addNodeEdge,
    addBranchMode,
    handleAddBranchLeft,
    handleAddBranchRight,
    handleOpenAddNodeModal,
    handleAddBranchSelection,
    handleAddNodeSelection,
    handleCloseNodeDialog,
  } = useFlowCanvasHandlers({
    nodes,
    edges,
    setNodes,
    setEdges,
    pageMode,
    setSelectedNode,
    clearSelectedNode,
  });

  // ── Execution sidebar state ───────────────────────────────────────────────
  const [executedNodes, setExecutedNodes] = useState([]);
  const executedSidebarRef = useRef(null);
  const [isExecutingSidebarOpen, setIsExecutingSidebarOpen] = useState(false);
  const [isExecutionHistoryOpen, setIsExecutionHistoryOpen] = useState(false);
  const [executionDockView, setExecutionDockView] = useState('logs');
  const [chatInspectedNodeId, setChatInspectedNodeId] = useState(null);
  const chatInspectTimeoutRef = useRef(null);
  const chatInspectPanFrameRef = useRef(null);

  // ── First-node picker (empty canvas state) ───────────────────────────────
  const [isFirstNodePickerOpen, setIsFirstNodePickerOpen] = useState(false);

  const handleAddFirstNode = useCallback(
    (type, itemData) => {
      const resolvedItemData =
        type === 'agent' && itemData && !itemData.agentAvatar
          ? { ...itemData, agentAvatar: getAgentAvatar(itemData) }
          : itemData;
      const { nodeType, nodeData } = buildNodeDataFromSelection(type, resolvedItemData);
      const position = reactFlowInstance
        ? reactFlowInstance.screenToFlowPosition({
            x: globalThis.innerWidth / 2,
            y: globalThis.innerHeight / 2,
          })
        : { x: 400, y: 300 };
      const newNode = buildNode(nodeType, position, { data: nodeData });
      setNodes((nds) => nds.concat(newNode));
      setIsFirstNodePickerOpen(false);
      globalThis.requestAnimationFrame(() =>
        reactFlowInstance?.fitView?.({ padding: 0.3, includeHiddenNodes: true })
      );
    },
    [reactFlowInstance, setNodes]
  );

  // ── Viewport refs ─────────────────────────────────────────────────────────
  const handleOpenFirstNodePicker = useCallback(() => {
    setIsFirstNodePickerOpen(true);
  }, []);

  const handleNodePickerAdd = useCallback(
    (type, itemData) => {
      if (isFirstNodePickerOpen) {
        handleAddFirstNode(type, itemData);
        return;
      }

      if (addBranchMode) {
        handleAddBranchSelection(type, itemData);
        return;
      }

      if (addNodeEdge) {
        handleAddNodeSelection(type, itemData);
      }
    },
    [
      addBranchMode,
      addNodeEdge,
      handleAddBranchSelection,
      handleAddFirstNode,
      handleAddNodeSelection,
      isFirstNodePickerOpen,
    ]
  );

  const handleNodePickerClose = useCallback(() => {
    setIsFirstNodePickerOpen(false);
    handleCloseNodeDialog();
  }, [handleCloseNodeDialog]);

  const lastCenteredNodeIdRef = useRef(null);
  const autoCenterTimeoutRef = useRef(null);
  const canvasViewportRef = useRef(null);

  // ── View-mode nudge toast ─────────────────────────────────────────────────
  // Uses a DOM capture-phase handler on the canvas div so it fires before
  // ReactFlow processes the event — onNodeMouseDown is unreliable when
  // nodesDraggable={false} because ReactFlow may swallow the event first.
  const viewModeToastTimerRef = useRef(null);

  // Clear any pending debounce timer on unmount
  useEffect(() => {
    return () => {
      if (viewModeToastTimerRef.current) {
        clearTimeout(viewModeToastTimerRef.current);
        viewModeToastTimerRef.current = null;
      }
    };
  }, []);

  // ── Version management ────────────────────────────────────────────────────
  const { availableVersions, isVersionLoading, handleVersionChange, refreshVersions } =
    useFlowVersions({
      flowId,
      selectedVersion,
      setSelectedVersion,
      hydrateFlowData,
      loadedFlowRawRef,
      onSelectedVersionChange,
    });

  // ── Execution history (owned by ExecutionHistoryPanel; read count from Redux) ───
  const executionHistory = useAppSelector(selectExecutionHistory);

  // ── Node execution sync ───────────────────────────────────────────────────
  const { isExecuting, setIsExecuting, currentExecutingNode, setCurrentExecutingNode } =
    useFlowNodeSync({ flowExecution, setNodes, setSelectedNode, chatInspectedNodeId });

  const handleChatNodeInspect = useCallback(
    (nodeId) => {
      const normalizedNodeId = String(nodeId || '').trim();
      if (!normalizedNodeId) return;

      setChatInspectedNodeId(normalizedNodeId);

      // Explicitly clear all selections and select only the inspected node
      // so ReactFlow's internal selection state stays in sync
      setNodes((nds) =>
        nds.map((node) => ({
          ...node,
          selected: String(node.id) === normalizedNodeId,
        }))
      );

      const inspectedNode = reactFlowInstance
        ?.getNodes()
        .find((node) => String(node.id) === normalizedNodeId);
      if (inspectedNode) {
        setSelectedNode(inspectedNode);
      }

      if (chatInspectTimeoutRef.current) {
        globalThis.clearTimeout(chatInspectTimeoutRef.current);
      }

      chatInspectTimeoutRef.current = globalThis.setTimeout(() => {
        setChatInspectedNodeId(null);
        chatInspectTimeoutRef.current = null;
      }, 4500);
    },
    [reactFlowInstance, setNodes, setSelectedNode]
  );

  // Listen for cross-component "inspect this flow node" signals (e.g. from chat).
  useEffect(() => {
    const unsubscribe = eventBus.on('flow:inspectNode', ({ nodeId }) => {
      handleChatNodeInspect(nodeId);
    });
    return unsubscribe;
  }, [handleChatNodeInspect]);

  useEffect(
    () => () => {
      if (chatInspectTimeoutRef.current) {
        globalThis.clearTimeout(chatInspectTimeoutRef.current);
      }
      if (chatInspectPanFrameRef.current) {
        globalThis.cancelAnimationFrame(chatInspectPanFrameRef.current);
      }
    },
    []
  );

  useEffect(() => {
    if (!chatInspectedNodeId || !reactFlowInstance) return;

    const inspectedNode = nodes.find((node) => String(node.id) === chatInspectedNodeId);
    if (!inspectedNode) return;

    const x = Number(inspectedNode.position?.x) || 0;
    const y = Number(inspectedNode.position?.y) || 0;
    const width = inspectedNode.measured?.width || inspectedNode.width || 220;
    const height = inspectedNode.measured?.height || inspectedNode.height || 84;
    const centerX = x + width / 2;
    const centerY = y + height / 2;
    const viewport = reactFlowInstance.getViewport?.();
    const canvasWidth = canvasViewportRef.current?.clientWidth || 0;
    const canvasHeight = canvasViewportRef.current?.clientHeight || 0;

    if (
      !viewport ||
      !Number.isFinite(viewport.zoom) ||
      !canvasWidth ||
      !canvasHeight ||
      typeof reactFlowInstance.setViewport !== 'function'
    ) {
      reactFlowInstance.setCenter?.(centerX, centerY, {
        duration: 900,
        zoom: reactFlowInstance.getZoom?.() || FLOW_INITIAL_FIT_MIN_ZOOM,
      });
      return;
    }

    const targetZoom = viewport.zoom;
    const targetViewport = {
      x: canvasWidth / 2 - centerX * targetZoom,
      y: canvasHeight / 2 - centerY * targetZoom,
      zoom: targetZoom,
    };

    if (chatInspectPanFrameRef.current) {
      globalThis.cancelAnimationFrame(chatInspectPanFrameRef.current);
    }

    const startViewport = viewport;
    const startAt = globalThis.performance?.now?.() || Date.now();
    const duration = 980;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    const step = (timestamp) => {
      const progress = Math.min((timestamp - startAt) / duration, 1);
      const eased = ease(progress);
      reactFlowInstance.setViewport({
        x: startViewport.x + (targetViewport.x - startViewport.x) * eased,
        y: startViewport.y + (targetViewport.y - startViewport.y) * eased,
        zoom: targetZoom,
      });

      if (progress < 1) {
        chatInspectPanFrameRef.current = globalThis.requestAnimationFrame(step);
        return;
      }

      chatInspectPanFrameRef.current = null;
    };

    chatInspectPanFrameRef.current = globalThis.requestAnimationFrame(step);
  }, [chatInspectedNodeId, nodes, reactFlowInstance]);

  const handleUpdateFlowVariables = useCallback(
    (nextVariables) => {
      setFlowMetadata((current) => ({
        ...current,
        variables: Array.isArray(nextVariables) ? nextVariables : [],
      }));
    },
    [setFlowMetadata]
  );

  // ── Save / submit ─────────────────────────────────────────────────────────
  const { handleUpdate, handleSaveVersion, submitFlow } = useFlowSubmit({
    nodes,
    edges,
    flowMetadata,
    onSubmit,
    selectedVersion,
    flowId,
    refreshVersions,
    setSelectedVersion,
    setHasUnsavedChanges,
    baselineFlowStateRef,
    loadedFlowRawRef,
  });

  const handleSubmitFlowVariables = useCallback(
    async (nextVariables) => {
      const serializedVariables = serializeFlowVariablesForBackend(
        Array.isArray(nextVariables) ? nextVariables : []
      );
      const nextMetadata = {
        ...flowMetadata,
        variables: serializedVariables,
      };

      setFlowMetadata(nextMetadata);
      return submitFlow(false, nextMetadata);
    },
    [flowMetadata, setFlowMetadata, submitFlow]
  );

  const handleExecutionVariablesLoaded = useCallback(
    (executionVariables) => {
      if (!executionVariables || Object.keys(executionVariables).length === 0) return;

      setFlowMetadata((current) => {
        const currentVars = Array.isArray(current.variables) ? current.variables : [];
        let updated = false;

        const nextVars = currentVars.map((v) => {
          if (executionVariables[v.name] !== undefined) {
            updated = true;
            return { ...v, default_value: executionVariables[v.name] };
          }
          return v;
        });

        if (!updated) return current;
        return { ...current, variables: nextVars };
      });
    },
    [setFlowMetadata]
  );

  // ── Execution controller ──────────────────────────────────────────────────
  const { handleExecuteFlow: handleRawExecuteFlow } = useFlowExecutionController({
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

  const handleExecuteFlow = useCallback(async () => {
    const missingRequiredVariables = getMissingRequiredFlowVariables(flowMetadata.variables);

    if (missingRequiredVariables.length > 0) {
      dispatch(setBuilderSidebarTab('values'));
      toast.error('Enter required flow values before running.');
      return;
    }

    await handleRawExecuteFlow();
  }, [dispatch, flowMetadata.variables, handleRawExecuteFlow]);

  // ── Execution strip (running node + duration labels) ──────────────────────
  const {
    runningNodeId,
    runningNodeName,
    completedNodeCount,
    isFlowDone,
    flowStatus,
    nodeDurationLabel,
    totalDurationLabel,
  } = useFlowExecutionStrip({
    flowExecution,
    nodes,
    awaitingApproval: flowExecution?.awaitingApproval,
  });

  // ── Viewport layout & auto-center ─────────────────────────────────────────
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

  // ── Decorated graph ───────────────────────────────────────────────────────
  const { decoratedEdges, decoratedNodes } = useDecoratedGraph({
    nodes,
    edges,
    isExecuting,
    flowExecution,
    handleOpenAddNodeModal: pageMode === 'edit' ? handleOpenAddNodeModal : null,
    handleDeleteNode: pageMode === 'edit' ? handleDeleteNode : null,
    handleCopyNode: pageMode === 'edit' ? handleCopyNode : null,
    handlePlayNode,
    handleAddBranchLeft: pageMode === 'edit' ? handleAddBranchLeft : null,
    handleAddBranchRight: pageMode === 'edit' ? handleAddBranchRight : null,
    pageMode,
  });

  // ── Redux sync ────────────────────────────────────────────────────────────
  useFlowReduxSync({
    flowId,
    pageMode,
    selectedNode,
    isFlowHydrationLoading,
    hasUnsavedChanges,
    flowMetadata,
    isExecuting,
  });

  // ── Version label ─────────────────────────────────────────────────────────
  const flowVersionLabel = useMemo(() => {
    if (!flowId) return 'v1';
    const match = availableVersions.find((v) => v.value === String(selectedVersion));
    if (match?.label) return match.label;
    return selectedVersion ? `v${selectedVersion}` : '1.0.0';
  }, [availableVersions, flowId, selectedVersion]);

  // ── Header config ─────────────────────────────────────────────────────────
  useFlowHeaderConfig({
    onHeaderConfigChange,
    flowMetadata,
    setFlowMetadata,
    isFlowHydrationLoading,
    flowId,
    flowVisibility,
    flowReadOnly,
    flowVersionLabel,
    availableVersions,
    selectedVersion,
    handleVersionChange,
    isVersionLoading,
    isExecuting,
    flowExecutionStatus: flowExecution?.flowStatus,
    onExecute,
    handleExecuteFlow,
    handleUpdate,
    handleSaveVersion,
    hasUnsavedChanges,
    pageMode,
    canEnterEditMode,
    onDiscardChanges: useCallback(() => {
      if (loadedFlowRawRef.current) {
        hydrateFlowData(loadedFlowRawRef.current);
      }
    }, [hydrateFlowData, loadedFlowRawRef]),
  });

  // ── Flow overview → Redux (includes live nodes/execution; does NOT trigger chat re-renders) ──
  useEffect(() => {
    const flowOverview = {
      id: flowId,
      name: flowMetadata.name,
      description: flowMetadata.description,
      version: flowMetadata.version || selectedVersion,
      status: getFlowOverviewStatus({ flowId, isExecuting }),
      runs: executionHistory?.length ?? 0,
      steps: buildSerializableFlowOverviewSteps(nodes),
      createdAt: loadedFlowRawRef.current?.createdAt,
      lastRun: executionHistory?.[0]?.createdAt,
      visibility: loadedFlowRawRef.current?.visibility,
      success: loadedFlowRawRef.current?.success,
    };
    dispatch(setFlowOverview(flowOverview));
  }, [
    dispatch,
    executionHistory,
    flowId,
    flowMetadata,
    isExecuting,
    nodes,
    selectedVersion,
    loadedFlowRawRef,
  ]);

  // ── Flow context callback (consumed by AgentChatSidebar) ──────────────────
  // Intentionally excludes `nodes` to avoid re-rendering chat on every node status change.
  useEffect(() => {
    if (typeof onFlowContextChange !== 'function') return;
    onFlowContextChange({
      currentExecutingNode,
      onUpdateNode: handleUpdateNode,
      onUpdateFlowVariables: handleUpdateFlowVariables,
      onSubmitFlowVariables: handleSubmitFlowVariables,
      onChatNodeInspect: handleChatNodeInspect,
      selectedNode,
      isFlowHydrationLoading,
      flowVariables: Array.isArray(flowMetadata.variables) ? flowMetadata.variables : [],
    });
  }, [
    currentExecutingNode,
    flowMetadata.variables,
    handleUpdateFlowVariables,
    handleSubmitFlowVariables,
    handleChatNodeInspect,
    handleUpdateNode,
    isFlowHydrationLoading,
    onFlowContextChange,
    selectedNode,
  ]);

  // ── Auto-scroll execution sidebar ─────────────────────────────────────────
  useEffect(() => {
    if (!executedSidebarRef.current) return;
    const id = setTimeout(() => {
      executedSidebarRef.current?.scrollTo({
        top: executedSidebarRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }, 0);
    return () => clearTimeout(id);
  }, [executedNodes, currentExecutingNode]);

  if (Boolean(flowId) && isFlowHydrationLoading) {
    return (
      <div className="flow-builder-shell">
        <div className={isDarkFlowTheme ? 'flow-builder flow-builder--dark' : 'flow-builder'}>
          <section className="flow-builder__workspace h-[100%]">
            {/* canvas */}
            <div className="flex h-[100%]">
              <Skeleton className="h-full w-full m-0 p-0 bg-secondary rounded-none" />
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ── Canvas ────────────────────────────────────────────────────────────────
  return (
    <div className="flow-builder-shell">
      <div className={isDarkFlowTheme ? 'flow-builder flow-builder--dark' : 'flow-builder'}>
        <FlowExecutionSidebar
          isOpen={isExecutingSidebarOpen}
          sidebarRef={executedSidebarRef}
          executedNodes={executedNodes}
          currentExecutingNode={currentExecutingNode}
        />

        <section className="flow-builder__workspace">
          {/* Execution strip — visible while a node is running or after completion */}
          <FlowExecutionStrip
            canEnterEditMode={canEnterEditMode}
            completedNodeCount={completedNodeCount}
            flowStatus={flowStatus}
            isFlowDone={isFlowDone}
            nodeCount={nodes?.length}
            nodeDurationLabel={nodeDurationLabel}
            pageMode={pageMode}
            runningNodeId={runningNodeId}
            runningNodeName={runningNodeName}
            totalDurationLabel={totalDurationLabel}
          />

          <div
            ref={canvasViewportRef}
            className="flow-builder__canvas"
            role="application"
            aria-label="Flow builder canvas"
            onDrop={handleDrop}
            onDragOver={handleDragOver}
          >
            {/* Empty-state overlay — shown on create page before any node is added */}
            <EmptyStartOverlay
              isCreatePage={isCreatePage}
              isFlowHydrationLoading={isFlowHydrationLoading}
              nodeCount={nodes.length}
              onAddFirstNode={handleOpenFirstNodePicker}
              onOpenAIChat={onOpenAIChat}
            />
            <ReactFlow
              nodes={decoratedNodes}
              edges={decoratedEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onInit={handleInit}
              onNodeClick={(_, node) => {
                setSelectedNode(node);
                dispatch(setBuilderSidebarTab('node'));
              }}
              onPaneClick={() => clearSelectedNode()}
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
              deleteKeyCode={pageMode === 'edit' ? ['Backspace', 'Delete'] : null}
              multiSelectionKeyCode="Shift"
              className="flow-builder__react-flow"
              minZoom={FLOW_MIN_ZOOM}
              colorMode={isDarkFlowTheme ? 'dark' : 'light'}
              nodesDraggable={pageMode === 'edit'}
              nodesConnectable={pageMode === 'edit'}
              elementsSelectable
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
              <CustomFlowControls />
            </ReactFlow>
          </div>
        </section>
      </div>

      {flowId && (
        <FlowExecutionDock
          nodes={nodes}
          view={executionDockView}
          open={isExecutionHistoryOpen}
          onOpenChange={(nextOpen) => {
            setIsExecutionHistoryOpen(nextOpen);
            if (!nextOpen) setExecutionDockView('logs');
          }}
          onViewChange={setExecutionDockView}
          onExecutionVariablesLoaded={handleExecutionVariablesLoaded}
        />
      )}

      <AddNodePicker
        isOpen={
          pageMode === 'edit' && Boolean(addNodeEdge || addBranchMode || isFirstNodePickerOpen)
        }
        onAdd={handleNodePickerAdd}
        onClose={handleNodePickerClose}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Public export — wraps canvas in ReactFlowProvider
// ─────────────────────────────────────────────────────────────────────────────
FlowBuilderCanvas.propTypes = {
  flowId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  initialEdges: PropTypes.array,
  initialFlowData: PropTypes.object,
  initialNodes: PropTypes.array,
  isCreatePage: PropTypes.bool,
};

export default function FlowBuilder({
  flowId,
  initialNodes,
  initialEdges,
  initialFlowData,
  isCreatePage,
}) {
  return (
    <ReactFlowProvider>
      <FlowBuilderCanvas
        flowId={flowId}
        initialNodes={initialNodes}
        initialEdges={initialEdges}
        initialFlowData={initialFlowData}
        isCreatePage={isCreatePage}
      />
    </ReactFlowProvider>
  );
}

FlowBuilder.propTypes = {
  flowId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  initialEdges: PropTypes.array,
  initialFlowData: PropTypes.object,
  initialNodes: PropTypes.array,
  isCreatePage: PropTypes.bool,
};
