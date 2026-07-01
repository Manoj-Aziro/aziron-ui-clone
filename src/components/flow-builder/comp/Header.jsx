import { useCallback, useEffect, memo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown,
  Globe,
  Loader2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PanelRight,
  PanelRightClose,
  Pencil,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAuthUser } from '@/hooks/use-auth';
import { Popover, PopoverTrigger } from '@/components/ui/popover';
import { FlowSettingsDialog } from './FlowSettingsDialog';
import { ForkFlowDialog } from './ForkFlowDialog';
import { MoreOptionsMenu } from './MoreOptionsMenu';
import { PublishDialogs } from './PublishDialogs';
import { SaveSplitButton } from './SaveSplitButton';
import { VersionHistoryPanel } from './VersionHistoryPanel';

const STATUS_BADGE = {
  idle: { label: 'Idle', text: 'var(--muted-foreground)', dot: 'var(--muted-foreground)' },
  running: { label: 'Running', text: 'var(--primary)', dot: 'var(--primary)' },
  completed: { label: 'Completed', text: 'rgb(16 185 129)', dot: 'rgb(16 185 129)' },
  success: { label: 'Completed', text: 'rgb(16 185 129)', dot: 'rgb(16 185 129)' },
  error: { label: 'Error', text: 'rgb(239 68 68)', dot: 'rgb(239 68 68)' },
  draft: { label: 'Draft', text: 'rgb(245 158 11)', dot: 'rgb(245 158 11)' },
};

const flowPropType = PropTypes.shape({
  description: PropTypes.string,
  user_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  read_only: PropTypes.bool,
  status: PropTypes.string,
  visibility: PropTypes.string,
  version: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  name: PropTypes.string,
});

const fullscreenTargetRefPropType = PropTypes.shape({
  current: PropTypes.any,
});

function TopBar({
  flow,
  onBack,
  onDeleteFlow,
  isRunning,
  onSaveFlowSettings,
  versionHistory = [],
  onSaveOverwrite,
  onCommitNewVersion,
  onRestoreVersion,
  isVersionLoading,
  hasUnsavedChanges = false,
  pageMode = 'view',
  onSetPageMode,
  allowEditMode = true,
  showRightPanelToggle,
  rightPanelOpen,
  onToggleRightPanel,
  showToast,
  onPublishFlow,
  onUnpublishFlow,
  fullscreenTargetRef,
  onForkFlow,
  isLoading = false,
  onDiscardChanges,
}) {
  const { t } = useTranslation('flows');
  const [workspaceFullscreen, setWorkspaceFullscreen] = useState(false);
  const [forkOpen, setForkOpen] = useState(false);
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeletePending, setIsDeletePending] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [unpublishOpen, setUnpublishOpen] = useState(false);
  const [publishBusy, setPublishBusy] = useState(false);
  const [settingsDescDraft, setSettingsDescDraft] = useState(() => flow.description ?? '');

  const [saveStatus, setSaveStatus] = useState('idle');
  const [saving, setSaving] = useState(false);

  const [versionPanelOpen, setVersionPanelOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const hasCssFullscreenRef = useRef(false);

  const authUser = useAuthUser();
  const currentUserId = authUser?.id || authUser?.user_id || authUser?.userId || null;
  // If flow has no owner (user_id absent/null) treat it as editable by anyone.
  // Only lock it down when an owner is explicitly set and doesn't match.
  const hasFlowOwner = flow?.user_id !== null && flow?.user_id !== undefined;
  const isOwnedByCurrentUser =
    !hasFlowOwner || (Boolean(currentUserId) && String(currentUserId) === String(flow.user_id));
  const isReadOnly = Boolean(flow?.read_only);
  const canFork = hasFlowOwner && !isOwnedByCurrentUser && Boolean(onForkFlow);
  const badge = hasUnsavedChanges
    ? STATUS_BADGE.draft
    : (STATUS_BADGE[flow.status] ?? STATUS_BADGE.idle);

  const isPublished = flow.visibility === 'public';
  const versionLabel =
    typeof flow.version === 'string' && flow.version.trim()
      ? flow.version.trim().startsWith('v')
        ? flow.version.trim()
        : `v${flow.version.trim()}`
      : 'v0.1';

  // Save is only allowed when there are unsaved changes AND we're in edit mode
  const saveAllowed = hasUnsavedChanges && Boolean(onSaveOverwrite || onCommitNewVersion);
  const isSaveDisabled = pageMode === 'view';
  const effectiveSaveAllowed = saveAllowed && !isSaveDisabled;

  const applyCssFullscreen = (element, enter) => {
    if (!element) return;
    if (enter) {
      element.style.position = 'fixed';
      element.style.inset = '0';
      element.style.zIndex = '9999';
      element.style.width = '100vw';
      element.style.height = '100vh';
      element.style.overflow = 'hidden';
      element.style.backgroundColor = 'var(--background, white)';
      return;
    }

    element.style.removeProperty('position');
    element.style.removeProperty('inset');
    element.style.removeProperty('z-index');
    element.style.removeProperty('width');
    element.style.removeProperty('height');
    element.style.removeProperty('overflow');
    element.style.removeProperty('background-color');
  };

  useEffect(() => {
    const onFullscreenChange = () => {
      setWorkspaceFullscreen(Boolean(document.fullscreenElement) || hasCssFullscreenRef.current);
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    if (!workspaceFullscreen || document.fullscreenElement) return;

    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      applyCssFullscreen(fullscreenTargetRef?.current, false);
      hasCssFullscreenRef.current = false;
      setWorkspaceFullscreen(false);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [workspaceFullscreen, fullscreenTargetRef]);
  const handleSave = useCallback(
    async (asNewVersion = false) => {
      if (!effectiveSaveAllowed || saving) return;

      const saveFunction = asNewVersion
        ? onCommitNewVersion
        : (onSaveOverwrite ?? onCommitNewVersion);

      if (!saveFunction) return;

      try {
        setSaving(true);
        setSaveStatus('saving');

        // Await async save handler
        const result = await saveFunction();

        // Optional explicit failure contract
        if (result === false) {
          throw new Error('Save failed');
        }

        setSaveStatus('saved');

        window.setTimeout(() => {
          setSaveStatus('idle');
          setSaving(false);
        }, 1600);
      } catch (error) {
        console.error('Failed to save flow:', error);

        setSaveStatus('error');
        setSaving(false);

        showToast?.(error?.message || 'Failed to save flow. Please try again.');

        // Reset error state after delay
        window.setTimeout(() => {
          setSaveStatus('idle');
        }, 2200);
      }
    },
    [onCommitNewVersion, onSaveOverwrite, effectiveSaveAllowed, saving, showToast]
  );

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 's') {
        event.preventDefault();
        if (!effectiveSaveAllowed) return;
        handleSave(event.shiftKey);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSave, effectiveSaveAllowed]);

  const handleExport = () => {
    const json = JSON.stringify(flow, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${flow.name.replace(/\s+/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  };

  const closeAllPopovers = () => {
    setMenuOpen(false);
    setSaveMenuOpen(false);
    setVersionPanelOpen(false);
  };

  const toggleFullscreen = useCallback(async () => {
    const target = fullscreenTargetRef?.current ?? document.documentElement;

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }

      if (target?.requestFullscreen) {
        await target.requestFullscreen();
        return;
      }
    } catch (error) {
      console.error('Fullscreen API failed, using CSS fallback:', error);
    }

    if (!target) return;
    if (workspaceFullscreen) {
      applyCssFullscreen(target, false);
      hasCssFullscreenRef.current = false;
      setWorkspaceFullscreen(false);
      return;
    }

    applyCssFullscreen(target, true);
    hasCssFullscreenRef.current = true;
    setWorkspaceFullscreen(true);
  }, [fullscreenTargetRef, workspaceFullscreen]);

  const handleConfirmDelete = useCallback(async () => {
    if (!onDeleteFlow || isDeletePending) {
      return;
    }

    try {
      setIsDeletePending(true);
      await onDeleteFlow(flow);
      setConfirmDelete(false);
      onBack?.();
    } catch (error) {
      console.error('Failed to delete flow:', error);
      showToast?.(error?.message || 'Failed to delete flow. Please try again.');
      // Dialog remains open for retry
    } finally {
      setIsDeletePending(false);
    }
  }, [flow, isDeletePending, onBack, onDeleteFlow, showToast]);

  const handleDeleteDialogOpenChange = useCallback(
    (open) => {
      if (!open && !isDeletePending) {
        setConfirmDelete(false);
      }
    },
    [isDeletePending]
  );

  return (
    <>
      <div className="flex flex-shrink-0 items-center gap-2 w-[100%] justify-between">
        {isLoading ? (
          <>
            <Skeleton className="h-6 w-32 rounded-full bg-secondary" />
            <div className="flex items-center gap-2 ml-auto">
              <Skeleton className="h-7 w-10 rounded-md bg-secondary" />
              <Skeleton className="h-7 w-6 rounded-md bg-secondary" />
              <Skeleton className="h-7 w-6 rounded-md bg-secondary" />
              <div className="h-5 w-px bg-border dark:bg-[#334155]" />
              <Skeleton className="h-7 w-9 rounded-md bg-secondary" />
              <Skeleton className="h-7 w-20 rounded-md bg-secondary" />
              <Skeleton className="h-7 w-20 rounded-md bg-secondary" />
            </div>
          </>
        ) : (
          <>
            <Popover open={versionPanelOpen} onOpenChange={setVersionPanelOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-haspopup="listbox"
                  className="min-w-24 h-7 inline-flex flex-shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 py-1 text-[12px] font-medium transition-colors hover:bg-muted/60"
                  style={{ color: badge.text }}
                >
                  <span
                    className="size-1.5 flex-shrink-0 rounded-full"
                    style={{ background: badge.dot }}
                  />
                  <span>{badge.label}</span>
                  {isVersionLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin mx-auto" />
                  ) : (
                    <>
                      <span className="text-muted-foreground">· {versionLabel}</span>
                      <ChevronDown
                        size={10}
                        className={`ml-0.5 text-muted-foreground transition-transform ${versionPanelOpen ? 'rotate-180' : ''}`}
                      />
                    </>
                  )}
                </button>
              </PopoverTrigger>
              <VersionHistoryPanel
                versionHistory={versionHistory}
                onRestoreVersion={onRestoreVersion}
                onClose={() => setVersionPanelOpen(false)}
              />
            </Popover>
            <div className="flex items-center gap-2">
              <div className="flex gap-1">
                {pageMode === 'edit' && (
                  <SaveSplitButton
                    saveAllowed={effectiveSaveAllowed}
                    saveStatus={saveStatus}
                    saveMenuOpen={saveMenuOpen}
                    setSaveMenuOpen={setSaveMenuOpen}
                    onSave={handleSave}
                  />
                )}

                {showRightPanelToggle && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        data-testid="flow-builder-panel-toggle"
                        onClick={onToggleRightPanel}
                        onMouseEnter={closeAllPopovers}
                        aria-label={rightPanelOpen ? 'Hide panel' : 'Show panel'}
                        aria-pressed={rightPanelOpen}
                        className={cn(
                          'size-8 flex-shrink-0 rounded-[6px]',
                          rightPanelOpen
                            ? 'bg-primary/10 text-primary hover:bg-primary/20'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        )}
                      >
                        {rightPanelOpen ? (
                          <PanelRightClose size={16} strokeWidth={2} />
                        ) : (
                          <PanelRight size={16} strokeWidth={2} />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {rightPanelOpen ? 'Hide side panel' : 'Show side panel'}
                    </TooltipContent>
                  </Tooltip>
                )}

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={toggleFullscreen}
                      onMouseEnter={closeAllPopovers}
                      aria-pressed={workspaceFullscreen}
                      aria-label={
                        workspaceFullscreen
                          ? 'Exit fullscreen (same as Esc)'
                          : 'Enter fullscreen workspace'
                      }
                      className={cn(
                        'size-8 flex-shrink-0 rounded-[6px]',
                        workspaceFullscreen
                          ? 'bg-primary/15 text-primary hover:bg-primary/25'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      )}
                    >
                      {workspaceFullscreen ? (
                        <Minimize2 size={16} strokeWidth={2} aria-hidden />
                      ) : (
                        <Maximize2 size={16} strokeWidth={2} aria-hidden />
                      )}
                    </Button>
                  </TooltipTrigger>

                  <TooltipContent>
                    {workspaceFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  </TooltipContent>
                </Tooltip>
              </div>

              <div className="h-5 w-px bg-border dark:bg-[#334155]" />

              <Popover open={menuOpen} onOpenChange={setMenuOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="More options"
                    aria-haspopup="true"
                    className="size-8 flex-shrink-0 rounded-[6px] text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <MoreHorizontal size={16} />
                  </Button>
                </PopoverTrigger>
                <MoreOptionsMenu
                  canFork={canFork}
                  canDelete={!isReadOnly && Boolean(onDeleteFlow)}
                  onFork={() => {
                    setMenuOpen(false);
                    setForkOpen(true);
                  }}
                  onExport={handleExport}
                  onShare={() => {
                    showToast?.('Share is coming soon — contact support for sharing options.');
                    setMenuOpen(false);
                  }}
                  onSettings={() => {
                    setSettingsDescDraft(flow.description ?? '');
                    setSettingsOpen(true);
                    setMenuOpen(false);
                  }}
                  onDelete={() => {
                    setConfirmDelete(true);
                    setMenuOpen(false);
                  }}
                />
              </Popover>

              {!isRunning && (
                <>
                  {pageMode === 'edit' && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        if (hasUnsavedChanges) {
                          setConfirmDiscard(true);
                        } else {
                          onSetPageMode?.('view');
                        }
                      }}
                      onMouseEnter={closeAllPopovers}
                      className="flex h-7 flex-shrink-0 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 !text-[0.8rem] font-medium text-foreground transition-colors hover:bg-muted dark:border-border dark:bg-[#1e293b] dark:text-[#f8fafc] dark:hover:bg-slate-950"
                    >
                      Cancel
                    </Button>
                  )}

                  {pageMode === 'view' && allowEditMode && !isReadOnly && (
                    <Button
                      variant="ghost"
                      disabled={!isOwnedByCurrentUser}
                      title={
                        isOwnedByCurrentUser ? undefined : 'You can only edit flows that you own.'
                      }
                      onClick={() => {
                        if (!isOwnedByCurrentUser) return;
                        // Close any open dropdowns
                        setVersionPanelOpen(false);
                        setMenuOpen(false);
                        setSaveMenuOpen(false);
                        // Switch to edit mode
                        onSetPageMode?.('edit');
                      }}
                      onMouseEnter={closeAllPopovers}
                      className="flex h-7 flex-shrink-0 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 !text-[0.8rem] font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 dark:border-border dark:bg-[#1e293b] dark:text-[#f8fafc] dark:hover:bg-slate-950"
                    >
                      {' '}
                      <Pencil size={13} strokeWidth={2} /> Edit{' '}
                    </Button>
                  )}

                  {isPublished
                    ? !isReadOnly && (
                        <Button
                          disabled={!isOwnedByCurrentUser}
                          title={
                            isOwnedByCurrentUser
                              ? undefined
                              : 'You can only change publish status for flows that you own.'
                          }
                          onClick={() => setUnpublishOpen(true)}
                          onMouseEnter={closeAllPopovers}
                          className="flex h-7 flex-shrink-0 items-center gap-1.5 rounded-[6px] border border-emerald-300 bg-emerald-50 px-3 !text-[0.8rem] font-semibold text-emerald-800 transition-colors hover:border-emerald-400 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                        >
                          {' '}
                          <Globe size={13} className="text-muted-foreground" /> Published{' '}
                        </Button>
                      )
                    : !isReadOnly && (
                        <Button
                          type="button"
                          disabled={!isOwnedByCurrentUser}
                          title={
                            isOwnedByCurrentUser
                              ? undefined
                              : 'You can only publish flows that you own.'
                          }
                          onClick={() => setPublishOpen(true)}
                          onMouseEnter={closeAllPopovers}
                          className="flex h-7 flex-shrink-0 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 !text-[0.8rem] font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 dark:border-border dark:bg-[#1e293b] dark:text-[#f8fafc] dark:hover:bg-slate-950"
                        >
                          {' '}
                          <Globe size={10} className="text-muted-foreground" /> Publish{' '}
                        </Button>
                      )}
                </>
              )}
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmDiscard}
        onClose={(open) => {
          if (!open) setConfirmDiscard(false);
        }}
        onConfirm={() => {
          setConfirmDiscard(false);
          onDiscardChanges?.();
          onSetPageMode?.('view');
        }}
        title="Discard unsaved changes?"
        description="You have unsaved changes. Switching to view mode will discard them. This cannot be undone."
        confirmText="Discard changes"
      />

      {confirmDelete && (
        <ConfirmDialog
          open={confirmDelete}
          onClose={handleDeleteDialogOpenChange}
          onConfirm={handleConfirmDelete}
          title={t('deleteDialog.title', {
            name: flow?.name || t('deleteDialog.defaultFlowName'),
          })}
          description={t('deleteDialog.description')}
          confirmText={t('deleteDialog.confirm')}
          loading={isDeletePending}
        />
      )}

      <FlowSettingsDialog
        open={settingsOpen}
        descriptionDraft={settingsDescDraft}
        setDescriptionDraft={setSettingsDescDraft}
        onClose={() => setSettingsOpen(false)}
        onSave={() => {
          onSaveFlowSettings?.({ description: settingsDescDraft.trim() });
          showToast?.('Settings saved');
          setSettingsOpen(false);
        }}
      />

      <ForkFlowDialog
        open={forkOpen}
        onOpenChange={setForkOpen}
        sourceFlow={flow}
        onConfirm={(options) => onForkFlow?.(options)}
      />

      <PublishDialogs
        flow={flow}
        versionLabel={versionLabel}
        publishOpen={publishOpen}
        setPublishOpen={setPublishOpen}
        unpublishOpen={unpublishOpen}
        setUnpublishOpen={setUnpublishOpen}
        publishBusy={publishBusy}
        setPublishBusy={setPublishBusy}
        onPublishFlow={onPublishFlow}
        onUnpublishFlow={onUnpublishFlow}
      />

      <span className="hidden" aria-hidden>
        {saving ? 'saving' : ''}
      </span>
    </>
  );
}

TopBar.propTypes = {
  flow: flowPropType,
  onBack: PropTypes.func,
  onDeleteFlow: PropTypes.func,
  isRunning: PropTypes.bool,
  onSaveFlowSettings: PropTypes.func,
  versionHistory: PropTypes.array,
  onSaveOverwrite: PropTypes.func,
  onCommitNewVersion: PropTypes.func,
  onRestoreVersion: PropTypes.func,
  isVersionLoading: PropTypes.bool,
  hasUnsavedChanges: PropTypes.bool,
  pageMode: PropTypes.string,
  onSetPageMode: PropTypes.func,
  allowEditMode: PropTypes.bool,
  showRightPanelToggle: PropTypes.bool,
  rightPanelOpen: PropTypes.bool,
  onToggleRightPanel: PropTypes.func,
  showToast: PropTypes.func,
  onPublishFlow: PropTypes.func,
  onUnpublishFlow: PropTypes.func,
  fullscreenTargetRef: fullscreenTargetRefPropType,
  onForkFlow: PropTypes.func,
  isLoading: PropTypes.bool,
  onDiscardChanges: PropTypes.func,
};

export default memo(TopBar);
