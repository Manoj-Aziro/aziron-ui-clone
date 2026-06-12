import { useEffect, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import {
  Check,
  ChevronsUpDown,
  FileCode2,
  FileText,
  GitBranch,
  GitCompare,
  GitPullRequest,
  Loader2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { EmptyState } from '@/components/pulse/atoms';

function relTime(iso) {
  if (!iso) return '';
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true });
  } catch {
    return '';
  }
}

// Searchable branch picker (shadcn Popover-based; no cmdk dependency). Each item shows the branch
// name, its tip short-SHA and last-commit time. `branches` are {name, sha, committed_at, is_default}.
function BranchCombobox({ branches, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const filtered = q
    ? branches.filter((b) => (b.name || '').toLowerCase().includes(q.toLowerCase()))
    : branches;
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQ('');
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex max-w-[280px] items-center gap-1.5 rounded-md border bg-card px-2 py-1 font-mono text-[11px] text-foreground hover:bg-muted"
          title="Source branch to diff / raise the PR against"
        >
          <GitBranch className="h-3 w-3 shrink-0 text-muted-foreground" />
          <span className="truncate">{value || 'default'}</span>
          <ChevronsUpDown className="h-3 w-3 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <div className="flex items-center gap-2 border-b px-2.5 py-2">
          <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search branches…"
            className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div className="max-h-72 overflow-auto py-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted-foreground">
              No branches match.
            </div>
          ) : (
            filtered.map((b) => {
              const sha = (b.sha || '').slice(0, 7);
              const time = relTime(b.committed_at);
              return (
                <button
                  key={b.name}
                  type="button"
                  onClick={() => {
                    onChange(b.name);
                    setOpen(false);
                    setQ('');
                  }}
                  className={cn(
                    'flex w-full items-start gap-2 px-2.5 py-1.5 text-left hover:bg-muted',
                    b.name === value && 'bg-primary/10'
                  )}
                >
                  <Check
                    className={cn(
                      'mt-0.5 h-3.5 w-3.5 shrink-0',
                      b.name === value ? 'text-primary' : 'opacity-0'
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'truncate font-mono text-[12px]',
                          b.name === value ? 'text-primary' : 'text-foreground'
                        )}
                      >
                        {b.name}
                      </span>
                      {b.is_default ? (
                        <span className="shrink-0 rounded border px-1 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                          default
                        </span>
                      ) : null}
                    </span>
                    {sha || time ? (
                      <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                        {sha ? <span>{sha}</span> : null}
                        {sha && time ? <span>·</span> : null}
                        {time ? <span className="truncate">{time}</span> : null}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Read-only unified-diff renderer. Sourced from GET /sessions/{id}/changes (GitHub compare),
// so it works even when the runner/pod is down — this is the default Workspace view. The source
// (base) branch the fix branch is diffed against defaults to the repo's default branch, but can be
// changed via the picker (?base=…), which re-runs the GitHub compare.

function DiffBody({ unified }) {
  if (!unified) {
    return <div className="p-4 text-sm text-muted-foreground">No diff for this file.</div>;
  }
  const lines = unified.split('\n');
  return (
    <div className="font-mono text-[12px] leading-relaxed">
      {lines.map((line, i) => {
        let cls = 'text-muted-foreground';
        let bg = '';
        if (line.startsWith('@@')) {
          cls = 'text-primary';
          bg = 'bg-primary/10';
        } else if (line.startsWith('+') && !line.startsWith('+++')) {
          cls = 'text-foreground';
          bg = 'bg-emerald-500/10';
        } else if (line.startsWith('-') && !line.startsWith('---')) {
          cls = 'text-foreground';
          bg = 'bg-red-500/10';
        }
        return (
          <div key={i} className={cn('whitespace-pre px-3', bg, cls)}>
            {line || ' '}
          </div>
        );
      })}
    </div>
  );
}

// Additive, backwards-compatible options (all default to the current Pulse-fix behaviour):
//   hidePR           — hide the "Raise PR" button + compare-summary PR action (canvas has
//                      no remote, so /fix/complete 400s).
//   hideBranchPicker — hide the source-branch combobox (canvas always diffs vs the seed,
//                      and the base sha never matches a canvas-main branch row).
//   sourceLabel      — override the bottom banner text (the GitHub-read claim is false for
//                      a runner-pushed local diff). Falsy keeps the default banner.
export default function PulseChangesDiff({
  sessionId,
  hidePR = false,
  hideBranchPicker = false,
  sourceLabel,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [files, setFiles] = useState([]);
  const [diffs, setDiffs] = useState({});
  const [activeFile, setActiveFile] = useState(null);
  const [base, setBase] = useState(''); // '' = backend default (repo default branch)
  const [head, setHead] = useState('');
  const [branches, setBranches] = useState([]);
  const [raising, setRaising] = useState(false);

  // Branch list for the source-branch picker (best-effort; the picker hides if empty).
  useEffect(() => {
    let cancelled = false;
    pulseApi
      .getBranches(sessionId)
      .then((res) => {
        if (cancelled) return;
        // Tolerate both the new detailed shape ({name,sha,committed_at,is_default}) and the older
        // names-only shape (["main", …]) so the picker works before the backend is redeployed.
        const list = (res?.branches || [])
          .map((b) => (typeof b === 'string' ? { name: b } : b))
          .filter((b) => b && b.name);
        setBranches(list);
      })
      .catch(() => {
        if (!cancelled) setBranches([]);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  // (Re)load the diff whenever the session or the selected base branch changes.
  useEffect(() => {
    let cancelled = false;
    pulseApi
      .getChanges(sessionId, base)
      .then((res) => {
        if (cancelled) return;
        const f = res?.files || [];
        const d = {};
        (res?.diffs || []).forEach((x) => {
          d[x.path] = x.unified;
        });
        setFiles(f);
        setDiffs(d);
        setActiveFile(f[0]?.path || null);
        setHead(res?.head || '');
        if (!base && res?.base) setBase(res.base);
        setError(null);
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || 'Failed to load changes');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, base]);

  const totalAdd = files.reduce((s, f) => s + (f.additions || 0), 0);
  const totalDel = files.reduce((s, f) => s + (f.deletions || 0), 0);

  // Open a PR from the fix branch (head) into the selected base. When a fix completes, Pulse
  // already auto-opens the PR to the default branch — this lets the user target a different base
  // (or re-open) straight from the preview.
  const raisePR = async () => {
    setRaising(true);
    try {
      const res = await pulseApi.raiseFixPR(sessionId, base ? { base_branch: base } : {});
      if (res?.pr_url) {
        toast.success('Pull request opened');
        window.open(res.pr_url, '_blank', 'noopener');
      } else if (res?.pr_opened === false) {
        toast.error(res?.reason ? `PR not opened — ${res.reason}` : 'PR was not opened');
      } else {
        toast.success('Pull request requested');
      }
    } catch (e) {
      toast.error(e?.message || 'Failed to open PR');
    } finally {
      setRaising(false);
    }
  };

  // Source-branch picker + compare summary. Always shown so the user can re-target the diff even
  // when the current base yields no changes. branches are {name, sha, committed_at, is_default}.
  const baseOptions = branches.length ? branches : base ? [{ name: base, is_default: true }] : [];
  const CompareBar = (
    <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-3.5 py-2 text-xs">
      <GitCompare className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <span className="text-muted-foreground">Compare</span>
      {!hideBranchPicker && baseOptions.length > 0 ? (
        <BranchCombobox branches={baseOptions} value={base} onChange={setBase} />
      ) : (
        <span className="font-mono text-foreground">{base || 'default'}</span>
      )}
      <span className="text-muted-foreground">…</span>
      <span className="truncate font-mono text-foreground" title={head}>
        {head || 'fix branch'}
      </span>
      <div className="ml-auto flex items-center gap-2">
        {files.length > 0 ? (
          <span className="font-mono">
            <span className="text-emerald-600 dark:text-emerald-400">+{totalAdd}</span>{' '}
            <span className="text-red-600 dark:text-red-400">−{totalDel}</span>
          </span>
        ) : null}
        {files.length > 0 && !hidePR ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            onClick={raisePR}
            disabled={raising}
            title={`Open a PR from ${head || 'the fix branch'} into ${base || 'the default branch'}`}
          >
            {raising ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <GitPullRequest className="h-3.5 w-3.5" />
            )}
            Raise PR
          </Button>
        ) : null}
      </div>
    </div>
  );

  let pane;
  if (loading) {
    pane = (
      <div className="grid flex-1 place-items-center text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading changes…
        </span>
      </div>
    );
  } else if (error) {
    pane = (
      <div className="grid flex-1 place-items-center">
        <EmptyState icon={FileText} title="Couldn't load changes">
          {error}
        </EmptyState>
      </div>
    );
  } else if (files.length === 0) {
    pane = (
      <div className="grid flex-1 place-items-center">
        <EmptyState icon={FileText} title="No changes vs this branch">
          Pick a different source branch, or wait for the agent to edit the branch.
        </EmptyState>
      </div>
    );
  } else {
    pane = (
      <div className="flex min-h-0 flex-1">
        <div className="w-64 shrink-0 overflow-auto border-r bg-muted/30 p-2">
          <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Changed files
          </div>
          {files.map((f) => (
            <button
              key={f.path}
              type="button"
              onClick={() => setActiveFile(f.path)}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left',
                activeFile === f.path ? 'bg-primary/10' : 'hover:bg-muted'
              )}
            >
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span
                className={cn(
                  'min-w-0 flex-1 truncate font-mono text-[11px]',
                  activeFile === f.path ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                {f.path}
              </span>
              <span className="shrink-0 font-mono text-[10.5px]">
                {f.additions ? (
                  <span className="text-emerald-600 dark:text-emerald-400">+{f.additions}</span>
                ) : null}{' '}
                {f.deletions ? (
                  <span className="text-red-600 dark:text-red-400">−{f.deletions}</span>
                ) : null}
              </span>
            </button>
          ))}
        </div>
        <div className="min-w-0 flex-1 overflow-auto bg-background">
          {activeFile ? (
            <>
              <div className="sticky top-0 z-[1] flex items-center gap-2 border-b bg-card px-3.5 py-2.5 font-mono text-xs">
                <FileCode2 className="h-3.5 w-3.5 text-muted-foreground" />
                {activeFile}
                <span className="ml-auto rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10.5px] font-semibold text-primary">
                  read-only
                </span>
              </div>
              <DiffBody unified={diffs[activeFile]} />
            </>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {CompareBar}
      {pane}
      <div className="flex items-center gap-2 border-t bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300">
        <ShieldCheck className="h-3.5 w-3.5" />{' '}
        {sourceLabel ||
          'This diff is read straight from GitHub — it stays available even while the runner is down.'}
      </div>
    </div>
  );
}
