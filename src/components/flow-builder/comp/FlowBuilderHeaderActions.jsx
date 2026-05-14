import TopBar from '@/components/flow-builder/comp/Header';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { selectPageMode, setPageMode } from '@/redux/slices/flowBuilderSlice';
import { normalizeFlowStatusFromExecution } from '../normalizers';

export function FlowBuilderHeaderActions({
  flowHeaderConfig,
  isBuilderChatSidebarOpen,
  onToggleBuilderSidebar,
}) {
  const dispatch = useAppDispatch();
  const pageMode = useAppSelector(selectPageMode);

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

  return (
    <TopBar
      flow={{
        name: flowHeaderConfig.flowName || 'Untitled Flow',
        status: flowBadgeStatus,
        visibility: 'private',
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
      onSetPageMode={(mode) => dispatch(setPageMode(mode))}
      isLoading={flowHeaderConfig.isFlowHydrationLoading}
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
      className="text-sm font-medium cursor-pointer transition-colors text-foreground w-[160px] truncate"
      onClick={flowHeaderConfig.onFlowNameEdit}
      title="Click to edit flow name"
    >
      {flowTitle}
    </button>
  );
}
