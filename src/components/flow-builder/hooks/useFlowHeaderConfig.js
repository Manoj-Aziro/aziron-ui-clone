import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

export function useFlowHeaderConfig({
  onHeaderConfigChange,
  flowMetadata,
  setFlowMetadata,
  isFlowHydrationLoading,
  flowId,
  flowVisibility = 'private',
  flowReadOnly = false,
  flowVersionLabel,
  availableVersions,
  selectedVersion,
  handleVersionChange,
  isVersionLoading,
  isExecuting,
  flowExecutionStatus,
  onExecute,
  handleExecuteFlow,
  handleUpdate,
  handleSaveVersion,
  getExportPayload,
  hasUnsavedChanges = false,
  pageMode = 'view',
  canEnterEditMode = true,
  onDiscardChanges,
}) {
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
  }, [editingFlowName, setFlowMetadata]);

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
      flowId,
      flowName: flowMetadata.name,
      flowVisibility,
      flowReadOnly,
      isFlowHydrationLoading,
      isEditMode: Boolean(flowId),
      flowVersionLabel,
      versions: availableVersions,
      selectedVersion,
      onVersionChange: handleVersionChange,
      isVersionLoading,
      isExecuting,
      flowExecutionStatus,
      isExecuteDisabled: !onExecute && !handleExecuteFlow,
      onExecuteFlow: handleExecuteFlow,
      onSubmit: handleUpdate,
      onSaveVersion: handleSaveVersion,
      getExportPayload,
      isSaveVersionDisabled: !flowId,
      isEditingFlowName,
      editingFlowName,
      onEditingFlowNameChange: setEditingFlowName,
      onFlowNameKeyDown: handleFlowNameKeyDown,
      onFlowNameSave: handleFlowNameSave,
      onFlowNameCancel: handleFlowNameCancel,
      onFlowNameEdit: handleFlowNameEdit,
      hasUnsavedChanges,
      pageMode,
      canEnterEditMode,
      onDiscardChanges,
    });
  }, [
    onHeaderConfigChange,
    flowId,
    flowMetadata.name,
    flowVisibility,
    flowReadOnly,
    isFlowHydrationLoading,
    flowVersionLabel,
    availableVersions,
    selectedVersion,
    handleVersionChange,
    isVersionLoading,
    isExecuting,
    flowExecutionStatus,
    onExecute,
    handleExecuteFlow,
    handleUpdate,
    handleSaveVersion,
    getExportPayload,
    isEditingFlowName,
    editingFlowName,
    handleFlowNameKeyDown,
    handleFlowNameSave,
    handleFlowNameCancel,
    handleFlowNameEdit,
    hasUnsavedChanges,
    pageMode,
    canEnterEditMode,
    onDiscardChanges,
  ]);

  return {
    isEditingFlowName,
    editingFlowName,
    setEditingFlowName,
  };
}
