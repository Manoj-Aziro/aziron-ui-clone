/**
 * useFlowReduxSync
 *
 * Dual-writes FlowBuilder's local state into the Redux flowBuilder slice so
 * child components (Header, SidebarRight, PanelDockSelector) can consume
 * values via useSelector without prop-drilling.
 *
 * Pure side-effects — returns nothing.
 */

import { useEffect } from 'react';

import { useAppDispatch } from '@/hooks/useRedux';
import {
  resetFlowBuilder,
  setActiveFlowId,
  setExecutionStartTime,
  setFlowMetadata as setFlowMetadataAction,
  setHasUnsavedChanges as setHasUnsavedChangesAction,
  setIsFlowHydrationLoading as setIsFlowHydrationLoadingAction,
  setPageMode as setPageModeAction,
  setSelectedNode as setSelectedNodeAction,
} from '@/redux/slices/flowBuilderSlice';
import { sanitizeFlowNodeForRedux } from '../serialization';

export function useFlowReduxSync({
  flowId,
  pageMode,
  selectedNode,
  isFlowHydrationLoading,
  hasUnsavedChanges,
  flowMetadata,
  isExecuting,
}) {
  const dispatch = useAppDispatch();

  // Register active flow; reset store on unmount / flowId change
  useEffect(() => {
    dispatch(setActiveFlowId(flowId ?? null));
    return () => {
      dispatch(resetFlowBuilder());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowId]);

  useEffect(() => {
    dispatch(setSelectedNodeAction(sanitizeFlowNodeForRedux(selectedNode)));
  }, [dispatch, selectedNode]);

  useEffect(() => {
    dispatch(setIsFlowHydrationLoadingAction(isFlowHydrationLoading));
  }, [dispatch, isFlowHydrationLoading]);

  useEffect(() => {
    dispatch(setHasUnsavedChangesAction(hasUnsavedChanges));
  }, [dispatch, hasUnsavedChanges]);

  useEffect(() => {
    dispatch(setFlowMetadataAction(flowMetadata));
  }, [dispatch, flowMetadata]);

  useEffect(() => {
    dispatch(setPageModeAction(pageMode));
  }, [dispatch, pageMode]);

  // Set execution start timestamp when a run begins; clear on completion
  useEffect(() => {
    dispatch(setExecutionStartTime(isExecuting ? Date.now() : null));
  }, [dispatch, isExecuting]);
}
