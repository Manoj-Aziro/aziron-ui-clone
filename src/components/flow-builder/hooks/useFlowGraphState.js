/**
 * useFlowGraphState
 *
 * Owns all core graph state that lives inside FlowBuilder:
 *   - ReactFlow nodes / edges
 *   - Flow metadata (name, description, version)
 *   - Selected node
 *   - Unsaved-changes tracking & baseline comparison
 *   - Hydration loading state
 *   - Version selection
 *   - The hydrateFlowData callback
 *
 * Also exposes the flowExecution object from the Redux flowChat slice so
 * sibling hooks can consume it without an extra selector call.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEdgesState, useNodesState } from '@xyflow/react';
import { toast } from 'sonner';

import { useAppSelector } from '@/hooks/useRedux';
import { selectSelectedNode } from '@/redux/slices/flowBuilderSlice';
import {
  buildBackendFlowPayload,
  convertBackendFlowToReactFlow,
  createDefaultFlow,
  unwrapFlowResponse,
  normalizeFlowVariables,
} from '../utils';
import { hydrateFlowVariableDefaults } from '../cron/cronScheduleUtils';
import { DEFAULT_FLOW } from '../constants';
import { useFlowHydration } from './useFlowHydration';

export function useFlowGraphState({ flowId, initialNodes, initialEdges, initialFlowData }) {
  // ── Hydration / loading ──────────────────────────────────────────────────
  const [isFlowHydrationLoading, setIsFlowHydrationLoading] = useState(Boolean(flowId));
  const [hasHydrated, setHasHydrated] = useState(false);

  // ── Node selection ───────────────────────────────────────────────────────
  const [selectedNode, setSelectedNode] = useState(null);

  // ── Versioning ───────────────────────────────────────────────────────────
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [flowVisibility, setFlowVisibility] = useState('private');
  const [flowReadOnly, setFlowReadOnly] = useState(false);

  // ── Flow metadata ────────────────────────────────────────────────────────
  const [flowMetadata, setFlowMetadata] = useState({
    name: DEFAULT_FLOW.name || 'Untitled Flow',
    description: DEFAULT_FLOW.description || '',
    version: DEFAULT_FLOW.version || '1',
  });

  // ── Refs ─────────────────────────────────────────────────────────────────
  const loadedFlowRawRef = useRef(null);
  const hasAppliedInitialFitRef = useRef(false);
  const hasAppliedWideFlowWrapRef = useRef(false);
  const baselineFlowStateRef = useRef(null);

  // ── Flow execution (from the unified chat slice's active conversation) ────
  // Mirrors ExecutionLogsPanel / FlowExecutionDock, which already read here.
  const flowExecution = useAppSelector((state) =>
    flowId ? state.chat?.chat?.flowExecution || null : null
  );

  // ── Initial graph ────────────────────────────────────────────────────────
  const initialFlow = useMemo(() => {
    if (initialNodes && initialNodes.length > 0) {
      return { nodes: initialNodes, edges: initialEdges || [] };
    }
    return createDefaultFlow();
  }, [initialNodes, initialEdges]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialFlow.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialFlow.edges);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(!flowId);

  // Clears both the sidebar selection state AND ReactFlow's internal
  // node.selected flag so the canvas ring disappears immediately.
  // Must be declared after setNodes (from useNodesState) to avoid TDZ error.
  const clearSelectedNode = useCallback(() => {
    setSelectedNode(null);
    setNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
  }, [setNodes]);

  // When an external component (e.g. sidebar close button) clears selectedNode
  // in Redux, mirror that null back into local canvas state AND clear the
  // ReactFlow selection ring.
  const reduxSelectedNode = useAppSelector(selectSelectedNode);
  useEffect(() => {
    if (reduxSelectedNode === null && selectedNode !== null) {
      clearSelectedNode();
    }
    // selectedNode intentionally omitted — we only care about the Redux→null signal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduxSelectedNode, clearSelectedNode]);

  // ── Preloaded data detection ─────────────────────────────────────────────
  const normalizedPreloadedFlowData = useMemo(
    () => unwrapFlowResponse(initialFlowData),
    [initialFlowData]
  );

  const hasPreloadedFlowData = useMemo(() => {
    // Consider any provided preloaded payload as valid hydration data so long
    // as it either has no id or its id matches the current route `flowId`.
    // Previous logic required a non-empty `nodes` array which prevented
    // hydrating right after creating a flow when the navigation state
    // contained the full payload but nodes could be empty or omitted.
    if (!flowId || !normalizedPreloadedFlowData) return false;
    if (!normalizedPreloadedFlowData.id) return true;
    return String(normalizedPreloadedFlowData.id) === String(flowId);
  }, [flowId, normalizedPreloadedFlowData]);

  const shouldUseLocalStorage = !flowId && !(initialNodes && initialNodes.length > 0);

  // ── hydrateFlowData ──────────────────────────────────────────────────────
  // Converts a raw API payload into ReactFlow state and sets a baseline.
  const hydrateFlowData = useCallback(
    (flowPayload, { selectedVersionOverride = undefined, updateRawSnapshot = true } = {}) => {
      const flowData = unwrapFlowResponse(flowPayload);
      if (!flowData || typeof flowData !== 'object') return false;

      try {
        const convertedFlow = convertBackendFlowToReactFlow(flowData);
        if (updateRawSnapshot) {
          loadedFlowRawRef.current = flowData;
        }
        hasAppliedInitialFitRef.current = false;

        const newNodes = Array.isArray(convertedFlow.nodes) ? convertedFlow.nodes : [];
        const newEdges = Array.isArray(convertedFlow.edges) ? convertedFlow.edges : [];
        const newMeta = {
          name: convertedFlow.name || flowData.name || 'Untitled Flow',
          description: convertedFlow.description || flowData.description || '',
          version: convertedFlow.version || flowData.version || DEFAULT_FLOW.version || '1',
          variables: hydrateFlowVariableDefaults(normalizeFlowVariables(flowData.variables)),
        };
        const newVisibility = flowData.visibility === 'public' ? 'public' : 'private';

        setNodes(newNodes);
        setEdges(newEdges);
        setFlowMetadata(newMeta);
        setFlowVisibility(newVisibility);
        setFlowReadOnly(Boolean(flowData.read_only));
        setHasUnsavedChanges(false);

        // Store baseline after state updates settle
        setTimeout(() => {
          baselineFlowStateRef.current = JSON.stringify(
            buildBackendFlowPayload({
              nodes: newNodes,
              edges: newEdges,
              flowMetadata: newMeta,
              sourceFlow: loadedFlowRawRef.current,
            })
          );
        }, 0);

        if (
          selectedVersionOverride !== null &&
          selectedVersionOverride !== undefined &&
          `${selectedVersionOverride}`.trim()
        ) {
          setSelectedVersion(String(selectedVersionOverride));
          toast.success('Flow restored successfully');
        }

        return true;
      } catch (err) {
        console.error('Flow conversion error:', err);
        toast.error('Failed to convert flow format');
        return false;
      }
    },
    [setEdges, setNodes]
  );

  // ── Hydration hook ───────────────────────────────────────────────────────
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

  // ── Change detection ─────────────────────────────────────────────────────
  // Marks the flow dirty whenever nodes, edges, or metadata differ from baseline.
  useEffect(() => {
    if (!baselineFlowStateRef.current || isFlowHydrationLoading) return;
    try {
      const currentStr = JSON.stringify(
        buildBackendFlowPayload({
          nodes,
          edges,
          flowMetadata,
          sourceFlow: loadedFlowRawRef.current,
        })
      );
      setHasUnsavedChanges(currentStr !== baselineFlowStateRef.current);
    } catch {
      // Silently ignore JSON serialisation errors
    }
  }, [nodes, edges, flowMetadata, isFlowHydrationLoading]);

  useEffect(() => {
    if (!flowId) {
      setFlowVisibility('private');
      setFlowReadOnly(false);
    }
  }, [flowId]);

  return {
    // Graph
    nodes,
    setNodes,
    onNodesChange,
    edges,
    setEdges,
    onEdgesChange,
    // Selection
    selectedNode,
    setSelectedNode,
    clearSelectedNode,
    // Metadata
    flowMetadata,
    setFlowMetadata,
    // Save state
    hasUnsavedChanges,
    setHasUnsavedChanges,
    // Hydration
    isFlowHydrationLoading,
    setIsFlowHydrationLoading,
    hasHydrated,
    setHasHydrated,
    // Version
    selectedVersion,
    setSelectedVersion,
    flowVisibility,
    flowReadOnly,
    // Refs
    loadedFlowRawRef,
    hasAppliedInitialFitRef,
    hasAppliedWideFlowWrapRef,
    baselineFlowStateRef,
    // Utilities
    hydrateFlowData,
    shouldUseLocalStorage,
    hasPreloadedFlowData,
    normalizedPreloadedFlowData,
    // Execution data
    flowExecution,
  };
}
