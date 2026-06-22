import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Code2,
  ExternalLink,
  GitBranch,
  GitCompare,
  Loader2,
  Maximize2,
  Minimize2,
  PlugZap,
  RefreshCw,
  X,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { PulseIDE } from '@/components/pulse/PulseIDE';
import PulseChangesDiff from '@/components/pulse/PulseChangesDiff';

// Lifecycle-gated editor pane. The live code-server iframe is mounted ONLY when state === 'ready';
// every other state renders our own card so code-server's raw reconnect dialog never leaks.
function EditorPane({ state, branch, pulseId, workspacePath, label, onRetry, onViewChanges }) {
  if (state === 'ready') {
    return <PulseIDE pulseId={pulseId} workspacePath={workspacePath} label={label} />;
  }
  if (state === 'preparing') {
    return (
      <div className="grid h-full place-items-center p-8">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border bg-card p-8 text-center shadow-sm">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <h4 className="text-sm font-bold">Preparing workspace…</h4>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Provisioning a code-server pod and attaching the{' '}
            {branch ? <span className="font-mono">{branch}</span> : 'fix'} worktree. This usually
            takes ~10s.
          </p>
        </div>
      </div>
    );
  }
  if (state === 'error') {
    return (
      <div className="grid h-full place-items-center p-8">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border bg-card p-8 text-center shadow-sm">
          <span className="grid h-12 w-12 place-items-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300">
            <AlertTriangle className="h-6 w-6" />
          </span>
          <h4 className="text-sm font-bold">Couldn&apos;t load the editor</h4>
          <p className="text-xs leading-relaxed text-muted-foreground">
            The workspace didn&apos;t respond. The runner may still be starting — retry, or review
            the changes from git.
          </p>
          <div className="mt-1 flex gap-2">
            <Button size="sm" onClick={onRetry}>
              <RefreshCw className="h-4 w-4" /> Retry
            </Button>
            <Button size="sm" variant="outline" onClick={onViewChanges}>
              <GitCompare className="h-4 w-4" /> View changes
            </Button>
          </div>
        </div>
      </div>
    );
  }
  // paused (default) — runner dropped; changes are safe.
  return (
    <div className="grid h-full place-items-center p-8">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border bg-card p-8 text-center shadow-sm">
        <span className="grid h-12 w-12 place-items-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300">
          <PlugZap className="h-6 w-6" />
        </span>
        <h4 className="text-sm font-bold">Workspace paused</h4>
        <p className="text-xs leading-relaxed text-muted-foreground">
          The runner went down, so the live editor is disconnected. It reconnects automatically once
          a healthy runner attaches — your changes are safe.
        </p>
        <div className="mt-1 flex gap-2">
          <Button size="sm" onClick={onRetry}>
            <RefreshCw className="h-4 w-4" /> Reopen editor
          </Button>
          <Button size="sm" variant="outline" onClick={onViewChanges}>
            <GitCompare className="h-4 w-4" /> View changes
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function PulseWorkspaceDrawer({
  open,
  onClose,
  sessionId,
  branch,
  state = 'paused',
  initialTab = 'changes',
  pulseId,
  workspacePath,
  label,
  newTabHref,
  onRetry,
}) {
  // Editor embed temporarily disabled — show only the code diff. The embedded VS Code editor's
  // live agent conversation hits a code-server multi-client webview limitation; until that's solved
  // we surface the conversation in the Pulse timeline and keep the workspace pane to the diff.
  // Flip EDITOR_ENABLED back to true to restore the editor (the EditorPane code below is intact).
  const EDITOR_ENABLED = true;
  const [tab, setTab] = useState(EDITOR_ENABLED ? initialTab : 'changes');
  const [full, setFull] = useState(false);

  // Reset to the requested tab each time the drawer opens — adjust state during render
  // (React's recommended pattern) rather than in an effect.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setTab(EDITOR_ENABLED ? initialTab : 'changes');
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && open) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Editor opens full-screen by default (a side panel is too cramped for editing).
  const selectTab = (t) => {
    if (!EDITOR_ENABLED && t === 'editor') return;
    setTab(t);
    if (t === 'editor') setFull(true);
  };

  return (
    <>
      <div
        className={cn(
          'fixed inset-0 z-[80] bg-black/55 backdrop-blur-[2px] transition-opacity',
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
        onClick={onClose}
      />
      <aside
        className={cn(
          'fixed inset-y-0 right-0 z-[81] flex flex-col border-l bg-background shadow-2xl transition-transform duration-300',
          full ? 'w-screen' : 'w-[min(64vw,900px)]',
          open ? 'translate-x-0' : 'translate-x-full'
        )}
        aria-label="Workspace"
      >
        <div className="flex shrink-0 items-center gap-2 border-b px-3.5 py-2.5">
          <span className="flex items-center gap-2 text-sm font-bold">
            <GitCompare className="h-4 w-4 text-primary" /> Workspace
          </span>
          {branch ? (
            <span className="hidden items-center gap-1.5 rounded-full border bg-card px-2 py-0.5 text-xs text-muted-foreground sm:inline-flex">
              <GitBranch className="h-3 w-3" />
              <span className="font-mono">{branch}</span>
            </span>
          ) : null}
          <div className="ml-2 inline-flex gap-1 rounded-lg border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => selectTab('changes')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold',
                tab === 'changes' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
              )}
            >
              <GitCompare className="h-3.5 w-3.5" /> Changes
            </button>
            {EDITOR_ENABLED ? (
              <button
                type="button"
                onClick={() => selectTab('editor')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold',
                  tab === 'editor' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                )}
              >
                <Code2 className="h-3.5 w-3.5" /> Editor
              </button>
            ) : null}
          </div>
          <div className="flex-1" />
          {EDITOR_ENABLED && newTabHref ? (
            <Button asChild size="sm" variant="outline">
              <a
                href={newTabHref}
                target="_blank"
                rel="noreferrer"
                title="Open the editor in a new tab"
              >
                <ExternalLink className="h-4 w-4" /> New tab
              </a>
            </Button>
          ) : null}
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setFull((v) => !v)}
            title={full ? 'Restore to panel' : 'Maximize'}
          >
            {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
          <Button size="icon" variant="ghost" onClick={onClose} title="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          {/* Render the active pane only while open — so the Changes fetch and the editor iframe
              never mount behind a closed drawer, and the iframe unmounts on any non-editor pane. */}
          {!open ? null : tab === 'changes' || !EDITOR_ENABLED ? (
            <PulseChangesDiff sessionId={sessionId} />
          ) : (
            <EditorPane
              state={state}
              branch={branch}
              pulseId={pulseId}
              workspacePath={workspacePath}
              label={label}
              onRetry={onRetry}
              onViewChanges={() => setTab('changes')}
            />
          )}
        </div>
      </aside>
    </>
  );
}
