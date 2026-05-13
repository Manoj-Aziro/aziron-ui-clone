import { useCallback, useEffect, memo, useRef, useState } from 'react';
import {
  ChevronDown,
  Globe,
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
  error: { label: 'Error', text: 'rgb(239 68 68)', dot: 'rgb(239 68 68)' },
  draft: { label: 'Draft', text: 'rgb(245 158 11)', dot: 'rgb(245 158 11)' },
};

function TopBar({
  flow,
  onBack,
  isRunning,
  onSaveFlowSettings,
  versionHistory = [],
  onSaveOverwrite,
  onCommitNewVersion,
  onRestoreVersion,
  hasUnsavedChanges = false,
  pageMode = 'view',
  onSetPageMode,
  showRightPanelToggle,
  rightPanelOpen,
  onToggleRightPanel,
  showToast,
  onPublishFlow,
  onUnpublishFlow,
  fullscreenTargetRef,
  onForkFlow,
  isLoading = false,
}) {
  const [workspaceFullscreen, setWorkspaceFullscreen] = useState(false);
  const [forkOpen, setForkOpen] = useState(false);
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const saveMenuRef = useRef(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [unpublishOpen, setUnpublishOpen] = useState(false);
  const [publishBusy, setPublishBusy] = useState(false);
  const [settingsDescDraft, setSettingsDescDraft] = useState(() => flow.description ?? '');

  const [saveStatus, setSaveStatus] = useState('idle');
  const [saving, setSaving] = useState(false);

  const [versionPanelOpen, setVersionPanelOpen] = useState(false);
  const statusChipRef = useRef(null);
  const [versionPanelPos, setVersionPanelPos] = useState({ top: 0, left: 0 });
  const hasCssFullscreenRef = useRef(false);

  const authUser = useAuthUser();
  const currentUserId = authUser?.id || authUser?.user_id || authUser?.userId || null;
  const isOwner = currentUserId && flow?.user_id && String(currentUserId) === String(flow.user_id);
  const canFork = !isOwner && Boolean(onForkFlow);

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

  useEffect(() => {
    if (!versionPanelOpen) return;

    const onOut = (event) => {
      if (!event.target.closest('[data-version-panel]')) {
        setVersionPanelOpen(false);
      }
    };
    const onEsc = (event) => {
      if (event.key === 'Escape') {
        setVersionPanelOpen(false);
      }
    };

    document.addEventListener('mousedown', onOut, true);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOut, true);
      document.removeEventListener('keydown', onEsc);
    };
  }, [versionPanelOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event) => {
      if (
        btnRef.current &&
        !btnRef.current.contains(event.target) &&
        !event.target.closest('[data-menu]')
      ) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside, true);
    return () => document.removeEventListener('mousedown', handleClickOutside, true);
  }, [menuOpen]);

  useEffect(() => {
    if (!saveMenuOpen) return;
    const onOut = (event) => {
      if (saveMenuRef.current && !saveMenuRef.current.contains(event.target)) {
        setSaveMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', onOut);
    return () => document.removeEventListener('mousedown', onOut);
  }, [saveMenuOpen]);

  // Close dropdowns when hovering over other interactive elements
  useEffect(() => {
    if (!menuOpen && !versionPanelOpen && !saveMenuOpen) return;

    const handleHoverClose = (event) => {
      const target = event.target;
      const isHoveringButton = target.closest('button');
      const isHoveringDropdown =
        target.closest('[data-menu]') ||
        target.closest('[data-version-panel]') ||
        saveMenuRef.current?.contains(target);
      const isHoveringMoreButton = btnRef.current?.contains(target);
      const isHoveringVersionButton = statusChipRef.current?.contains(target);

      // If hovering a button that's not the current dropdown's trigger and not inside any dropdown
      if (isHoveringButton && !isHoveringDropdown) {
        if (menuOpen && !isHoveringMoreButton) {
          setMenuOpen(false);
        }
        if (versionPanelOpen && !isHoveringVersionButton) {
          setVersionPanelOpen(false);
        }
        if (saveMenuOpen && !saveMenuRef.current?.contains(target)) {
          setSaveMenuOpen(false);
        }
      }
    };

    document.addEventListener('mouseover', handleHoverClose);
    return () => document.removeEventListener('mouseover', handleHoverClose);
  }, [menuOpen, versionPanelOpen, saveMenuOpen]);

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

  const toggleVersionPanel = () => {
    if (!versionPanelOpen) {
      // Close other dropdowns
      setMenuOpen(false);
      setSaveMenuOpen(false);

      if (statusChipRef.current) {
        const rect = statusChipRef.current.getBoundingClientRect();
        setVersionPanelPos({
          top: rect.bottom + 8,
          left: Math.min(rect.left, window.innerWidth - 340),
        });
      }
    }
    setVersionPanelOpen((value) => !value);
  };

  const handleSaveMenuToggle = (open) => {
    if (open) {
      // Close other dropdowns
      setVersionPanelOpen(false);
      setMenuOpen(false);
    }
    setSaveMenuOpen(open);
  };

  const closeMenu = () => {
    setMenuOpen(false);
  };

  const handleExport = () => {
    const json = JSON.stringify(flow, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${flow.name.replace(/\s+/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
    closeMenu();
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
            <button
              type="button"
              ref={statusChipRef}
              data-version-panel
              aria-expanded={versionPanelOpen}
              aria-haspopup="listbox"
              onClick={toggleVersionPanel}
              className="inline-flex flex-shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 py-1 text-[12px] font-medium transition-colors hover:bg-muted/60"
              style={{ color: badge.text }}
            >
              <span
                className="size-1.5 flex-shrink-0 rounded-full"
                style={{ background: badge.dot }}
              />
              <span>{badge.label}</span>
              <span className="text-muted-foreground">· {versionLabel}</span>
              <ChevronDown
                size={10}
                className={`ml-0.5 text-muted-foreground transition-transform ${versionPanelOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <div>
              <VersionHistoryPanel
                open={versionPanelOpen}
                position={versionPanelPos}
                versionHistory={versionHistory}
                onRestoreVersion={onRestoreVersion}
                onClose={() => setVersionPanelOpen(false)}
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex">
                <SaveSplitButton
                  saveMenuRef={saveMenuRef}
                  saveAllowed={effectiveSaveAllowed}
                  saveStatus={saveStatus}
                  saveMenuOpen={saveMenuOpen}
                  setSaveMenuOpen={handleSaveMenuToggle}
                  onSave={handleSave}
                />

                {showRightPanelToggle && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={onToggleRightPanel}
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
                    {workspaceFullscreen
                      ? 'Exit fullscreen — press Esc or click (restore normal layout)'
                      : 'Enter fullscreen — Esc exits when expanded'}
                  </TooltipContent>
                </Tooltip>
              </div>

              <div className="h-5 w-px bg-border dark:bg-[#334155]" />

              <Button
                ref={btnRef}
                type="button"
                size="icon"
                variant="ghost"
                aria-label="More options"
                aria-haspopup="true"
                aria-expanded={menuOpen}
                onClick={() => {
                  if (menuOpen) {
                    setMenuOpen(false);
                  } else {
                    // Close other dropdowns
                    setVersionPanelOpen(false);
                    setSaveMenuOpen(false);

                    if (btnRef.current) {
                      const rect = btnRef.current.getBoundingClientRect();
                      setMenuPos({ top: rect.bottom + 4, left: rect.right - 180 });
                    }
                    setMenuOpen(true);
                  }
                }}
                className="size-8 flex-shrink-0 rounded-[6px] text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <MoreHorizontal size={16} />
              </Button>

              {!isRunning && (
                <>
                  {pageMode === 'view' && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          onClick={() => {
                            // Close any open dropdowns
                            setVersionPanelOpen(false);
                            setMenuOpen(false);
                            setSaveMenuOpen(false);
                            // Switch to edit mode
                            onSetPageMode?.('edit');
                          }}
                          className="flex h-7 flex-shrink-0 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 !text-[0.8rem] font-medium text-foreground transition-colors hover:bg-muted dark:border-border dark:bg-[#1e293b] dark:text-[#f8fafc] dark:hover:bg-slate-950"
                        >
                          {' '}
                          <Pencil size={13} strokeWidth={2} /> Edit{' '}
                        </Button>
                      </TooltipTrigger>

                      <TooltipContent>Edit flow — change steps and configuration</TooltipContent>
                    </Tooltip>
                  )}

                  {isPublished ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          onClick={() => setUnpublishOpen(true)}
                          className="flex h-7 flex-shrink-0 items-center gap-1.5 rounded-[6px] border border-emerald-300 bg-emerald-50 px-3 !text-[0.8rem] font-semibold text-emerald-800 transition-colors hover:border-emerald-400 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                        >
                          {' '}
                          <Globe size={13} className="text-muted-foreground" /> Published{' '}
                        </Button>
                      </TooltipTrigger>

                      <TooltipContent>Click to unpublish</TooltipContent>
                    </Tooltip>
                  ) : (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          onClick={() => setPublishOpen(true)}
                          className="flex h-7 flex-shrink-0 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 !text-[0.8rem] font-medium text-foreground transition-colors hover:bg-muted dark:border-border dark:bg-[#1e293b] dark:text-[#f8fafc] dark:hover:bg-slate-950"
                        >
                          {' '}
                          <Globe size={10} className="text-muted-foreground" /> Publish{' '}
                        </Button>
                      </TooltipTrigger>

                      <TooltipContent>Publish flow</TooltipContent>
                    </Tooltip>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>

      <MoreOptionsMenu
        open={menuOpen}
        position={menuPos}
        canFork={canFork}
        onFork={() => {
          closeMenu();
          setForkOpen(true);
        }}
        onExport={handleExport}
        onShare={() => {
          showToast?.('Share is coming soon — contact support for sharing options.');
          closeMenu();
        }}
        onSettings={() => {
          setSettingsDescDraft(flow.description ?? '');
          setSettingsOpen(true);
          closeMenu();
        }}
        onDelete={() => {
          setConfirmDelete(true);
          closeMenu();
        }}
      />

      {confirmDelete && (
        <ConfirmDialog
          title={`Delete "${flow.name}"?`}
          message="This flow will be permanently deleted. This action cannot be undone."
          confirmLabel="Delete Flow"
          confirmClass="flex-1 h-10 rounded-[8px] bg-[#ef4444] text-sm font-medium text-white transition-colors hover:bg-[#dc2626]"
          onConfirm={() => {
            showToast?.(`Flow "${flow.name}" deleted`);
            setConfirmDelete(false);
            onBack?.();
          }}
          onCancel={() => setConfirmDelete(false)}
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
        showToast={showToast}
      />

      <span className="hidden" aria-hidden>
        {saving ? 'saving' : ''}
      </span>
    </>
  );
}

export default memo(TopBar);
