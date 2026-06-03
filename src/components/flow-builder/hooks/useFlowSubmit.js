/**
 * useFlowSubmit
 *
 * Handles saving / submitting the flow to the backend:
 *   - submitFlow(saveAsNewVersion) — builds payload, calls onSubmit or createFlow
 *   - handleUpdate — save over current version
 *   - handleSaveVersion — commit as a new version
 *
 * After a successful save it:
 *   - Updates the baseline snapshot (prevents false "unsaved changes" after save)
 *   - Clears the unsaved flag
 *   - Switches page back to view mode
 *   - Triggers version list refresh when a new version was committed
 */

import { useCallback } from 'react';
import { toast } from 'sonner';

import { createFlow } from '@/services/apiService';
import { buildBackendFlowPayload } from '../utils';
import { useAppDispatch } from '@/hooks/useRedux';
import { setPageMode } from '@/redux/slices/flowBuilderSlice';

export function useFlowSubmit({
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
}) {
  const dispatch = useAppDispatch();
  const submitFlow = useCallback(
    async (saveAsNewVersion = false, flowMetadataOverride = null) => {
      try {
        const effectiveFlowMetadata = flowMetadataOverride || flowMetadata;
        const flowPayload = buildBackendFlowPayload({
          nodes,
          edges,
          flowMetadata: effectiveFlowMetadata,
          sourceFlow: loadedFlowRawRef.current,
        });

        if (onSubmit) {
          await onSubmit(flowPayload, { saveAsNewVersion, selectedVersion });
          baselineFlowStateRef.current = JSON.stringify(flowPayload);
          setHasUnsavedChanges(false);
          dispatch(setPageMode('view'));

          if (saveAsNewVersion && flowId) {
            setSelectedVersion(null);
            refreshVersions();
          }
          return true;
        }

        // Fallback: create new flow directly
        await createFlow(flowPayload);
        baselineFlowStateRef.current = JSON.stringify(flowPayload);
        setHasUnsavedChanges(false);
        toast.success('Flow submitted successfully!');
        return true;
      } catch (error) {
        console.error('Submit error:', error);
        toast.error(error.response?.data?.message || error.message || 'Failed to submit flow');
        return false;
      }
    },
    [
      dispatch,
      edges,
      flowId,
      flowMetadata,
      nodes,
      onSubmit,
      refreshVersions,
      selectedVersion,
      setHasUnsavedChanges,
      setSelectedVersion,
      baselineFlowStateRef,
      loadedFlowRawRef,
    ]
  );

  const handleUpdate = useCallback(() => submitFlow(false), [submitFlow]);
  const handleSaveVersion = useCallback(() => submitFlow(true), [submitFlow]);

  return { handleUpdate, handleSaveVersion, submitFlow };
}
