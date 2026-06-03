import TopBar from '@/components/flow-builder/comp/Header';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { selectPageMode, setPageMode } from '@/redux/slices/flowBuilderSlice';
import { deleteFlow, publishFlow, unpublishFlow } from '@/services/apiService';
import { normalizeFlowStatusFromExecution } from '../normalizers';
import { useState, useEffect } from 'react';

const getApiErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

const normalizeVersionId = (versionValue) => {
  if (versionValue === null || versionValue === undefined) {
    return null;
  }

  const value = String(versionValue).trim();
  if (!value) {
    return null;
  }

  return value.startsWith('v') ? value.slice(1) : value;
};

export function FlowBuilderHeaderActions({
  flowHeaderConfig,
  isBuilderChatSidebarOpen,
  onToggleBuilderSidebar,
}) {
  const { t } = useTranslation('flows');
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const pageMode = useAppSelector(selectPageMode);
  const [flowVisibility, setFlowVisibility] = useState(
    flowHeaderConfig.flowVisibility || 'private'
  );

  // Sync local state with prop when it changes
  useEffect(() => {
    setFlowVisibility(flowHeaderConfig.flowVisibility || 'private');
  }, [flowHeaderConfig.flowVisibility]);

  const flowVersionValue =
    flowHeaderConfig.selectedVersion ?? flowHeaderConfig.flowVersionLabel ?? 'v0.1';
  const versionHistory = Array.isArray(flowHeaderConfig.versions)
    ? flowHeaderConfig.versions.map((version) => ({
        id: String(version.value),
        value: String(version.value),
        label: version.shortLabel || version.label || `v${version.value}`,
        savedAt: version.createdAt,
        date: version.createdAtLabel,
      }))
    : [];
  const flowBadgeStatus = (() => {
    // Normalize the raw Redux status first — terminal states always win over local isExecuting
    const s = normalizeFlowStatusFromExecution(flowHeaderConfig.flowExecutionStatus);
    if (s === 'completed') return 'success';
    if (s === 'failed' || s === 'cancelled') return 'error';
    // Only use isExecuting for the 'running' badge while no terminal status is known
    if (flowHeaderConfig.isExecuting) return 'running';
    return 'idle';
  })();

  const handlePublishFlow = async () => {
    const flowId = flowHeaderConfig.flowId;

    // Find the actual version object by selectedVersion or flowVersionLabel
    let versionId = null;
    const selectedVersionValue =
      flowHeaderConfig.selectedVersion ?? flowHeaderConfig.flowVersionLabel;
    if (Array.isArray(flowHeaderConfig.versions) && selectedVersionValue) {
      const foundVersion = flowHeaderConfig.versions.find(
        (v) =>
          String(v.value) === String(selectedVersionValue) ||
          String(v.label) === String(selectedVersionValue)
      );
      versionId = foundVersion?.id || foundVersion?.uuid || null;
    }
    // Fallback to normalized version if not found
    if (!versionId) {
      versionId = normalizeVersionId(selectedVersionValue);
    }

    if (!flowId) {
      const error = new Error('Unable to publish flow: missing flow id.');
      toast.error(error.message);
      throw error;
    }

    if (!versionId) {
      const error = new Error('Unable to publish flow: missing version id.');
      toast.error(error.message);
      throw error;
    }

    try {
      await publishFlow(flowId, { version_id: versionId });
      setFlowVisibility('public');
      toast.success('Flow published successfully.');
    } catch (error) {
      const message = getApiErrorMessage(error, 'Failed to publish flow.');
      toast.error(message);
      throw error;
    }
  };

  const handleUnpublishFlow = async () => {
    const flowId = flowHeaderConfig.flowId;

    if (!flowId) {
      const error = new Error('Unable to unpublish flow: missing flow id.');
      toast.error(error.message);
      throw error;
    }

    try {
      await unpublishFlow(flowId);
      setFlowVisibility('private');
      toast.success('Flow unpublished successfully.');
    } catch (error) {
      const message = getApiErrorMessage(error, 'Failed to unpublish flow.');
      toast.error(message);
      throw error;
    }
  };

  const handleDeleteFlow = async () => {
    const flowId = flowHeaderConfig.flowId;
    const flowName = flowHeaderConfig.flowName || t('deleteDialog.defaultFlowName');

    if (!flowId) {
      const errorMessage =
        t('deleteDialog.missingFlowId') || 'Unable to delete flow. Please try again.';
      toast.error(errorMessage);
      const error = new Error(errorMessage);
      throw error;
    }

    try {
      await deleteFlow(flowId);
      toast.success(t('deleteDialog.success', { name: flowName }));
      navigate('/flows');
    } catch (error) {
      const message = getApiErrorMessage(error, t('deleteDialog.error'));
      toast.error(message);
      throw error;
    }
  };

  return (
    <TopBar
      flow={{
        name: flowHeaderConfig.flowName || 'Untitled Flow',
        status: flowBadgeStatus,
        visibility: flowVisibility,
        version: String(flowVersionValue),
        steps: [{}],
      }}
      isRunning={Boolean(flowHeaderConfig.isExecuting)}
      runElapsedLabel={null}
      versionHistory={versionHistory}
      onRestoreVersion={(version) => {
        flowHeaderConfig.onVersionChange?.(String(version.value ?? version.id));
      }}
      isVersionLoading={flowHeaderConfig.isVersionLoading}
      onSaveOverwrite={() => {
        flowHeaderConfig.onSubmit?.();
        return true;
      }}
      onCommitNewVersion={() => {
        if (flowHeaderConfig.isSaveVersionDisabled) {
          return false;
        }
        flowHeaderConfig.onSaveVersion?.();
        return true;
      }}
      hasUnsavedChanges={Boolean(flowHeaderConfig.hasUnsavedChanges)}
      onRunNow={flowHeaderConfig.onExecuteFlow}
      showRightPanelToggle
      rightPanelOpen={isBuilderChatSidebarOpen}
      onToggleRightPanel={onToggleBuilderSidebar}
      pageMode={flowHeaderConfig.pageMode || pageMode}
      onSetPageMode={(mode) => {
        if (mode === 'edit' && flowHeaderConfig.canEnterEditMode === false) return;
        dispatch(setPageMode(mode));
      }}
      onDiscardChanges={flowHeaderConfig.onDiscardChanges}
      allowEditMode={flowHeaderConfig.canEnterEditMode !== false}
      isLoading={flowHeaderConfig.isFlowHydrationLoading}
      onPublishFlow={handlePublishFlow}
      onUnpublishFlow={handleUnpublishFlow}
      onDeleteFlow={flowHeaderConfig.flowId ? handleDeleteFlow : undefined}
    />
  );
}

export function FlowBuilderBreadcrumbNode({ flowHeaderConfig }) {
  const shouldHideFlowTitle =
    flowHeaderConfig.isEditMode && Boolean(flowHeaderConfig.isFlowHydrationLoading);
  const flowTitle = shouldHideFlowTitle ? '' : flowHeaderConfig.flowName || 'Untitled Flow';

  if (shouldHideFlowTitle) {
    return <Skeleton className="h-2 w-[140px] rounded bg-secondary" />;
  }

  if (flowHeaderConfig.isEditingFlowName) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Input
          value={flowHeaderConfig.editingFlowName}
          onChange={(event) => flowHeaderConfig.onEditingFlowNameChange(event.target.value)}
          onKeyDown={flowHeaderConfig.onFlowNameKeyDown}
          onBlur={flowHeaderConfig.onFlowNameSave}
          className="h-7 w-[160px] text-xs"
          autoFocus
          placeholder="Untitled Flow"
        />
      </span>
    );
  }

  return (
    <button
      type="button"
      className="text-sm font-medium cursor-pointer transition-colors text-foreground min-w-0 max-w-[25vw] truncate whitespace-nowrap overflow-hidden text-left"
      onClick={flowHeaderConfig.onFlowNameEdit}
      title={flowTitle}
    >
      {flowTitle}
    </button>
  );
}
