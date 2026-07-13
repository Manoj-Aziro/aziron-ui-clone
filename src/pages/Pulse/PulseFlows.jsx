import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, GitBranch, LayoutGrid, List, Plus, RefreshCw, Search, X } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/pulse/format';
import { pulseApi } from '@/services/pulseApiService';
import { AUTO_FIX_FLOW } from '@/lib/pulse/flowGraph';

const BUILTIN_AUTO_FIX_NAMES = new Set(['Auto-fix (multi-mode)', 'Auto-Fix']);

// ─── helpers ────────────────────────────────────────────────────────────────

const STAGE_COLORS = [
  'bg-violet-500/20 text-violet-700 dark:text-violet-300',
  'bg-blue-500/20 text-blue-700 dark:text-blue-300',
  'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
  'bg-amber-500/20 text-amber-700 dark:text-amber-300',
  'bg-rose-500/20 text-rose-700 dark:text-rose-300',
];
function stageColor(mode, idx) {
  return STAGE_COLORS[idx % STAGE_COLORS.length];
}

function FlowIdentityIcon({ className }) {
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground transition-colors',
        className
      )}
    >
      <FlowTileIcon className="h-4 w-4" />
    </span>
  );
}

// ─── sub-components ─────────────────────────────────────────────────────────

function FlowCardSkeleton({ view = 'list' }) {
  return (
    <div
      className={cn(
        'space-y-3',
        view === 'grid' ? 'rounded-lg border bg-card p-4 shadow-sm' : 'px-4 py-4'
      )}
    >
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-8 rounded-lg" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-24" />
        </div>
        <Skeleton className="h-5 w-14 rounded-full" />
      </div>
      <div className="flex gap-1.5">
        <Skeleton className="h-5 w-16 rounded-md" />
        <Skeleton className="h-5 w-16 rounded-md" />
        <Skeleton className="h-5 w-16 rounded-md" />
      </div>
      <Skeleton className="h-3 w-40" />
    </div>
  );
}

function FlowCard({ flow, onOpen, openingId, view = 'list' }) {
  const stages = (flow.graph?.nodes || []).map((n) => n.mode).filter(Boolean);
  const isOpening = openingId === flow.id;
  const isGrid = view === 'grid';
  const description = flow.description || '';
  const repeatsPipeline =
    stages.length > 0 && stages.every((stage) => description.toLowerCase().includes(stage));
  const showDescription = description && !repeatsPipeline;

  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={isOpening}
      className={cn(
        'group w-full text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        isGrid
          ? 'rounded-lg border bg-card p-4 shadow-sm hover:border-primary/30 hover:bg-card/95 hover:shadow-md'
          : 'grid gap-4 px-4 py-4 hover:bg-muted/40 focus-visible:ring-inset md:grid-cols-[minmax(0,1.15fr)_minmax(260px,0.9fr)_minmax(150px,auto)] md:items-center',
        isOpening && 'opacity-60 cursor-wait'
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
          {isOpening ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <FlowTileIcon className="h-4 w-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-foreground">{flow.name}</div>
          {showDescription ? (
            <div className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
              {description}
            </div>
          ) : null}
        </div>
      </div>

      <div className={cn('min-w-0', isGrid && 'mt-4')}>
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase text-muted-foreground">
          <ArrowRight className="h-3.5 w-3.5" />
          Pipeline
        </div>
        {stages.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1">
            {stages.map((mode, idx) => (
              <span key={`${mode}-${idx}`} className="flex items-center gap-1">
                <span
                  className={cn(
                    'inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold',
                    stageColor(mode, idx)
                  )}
                >
                  {mode}
                </span>
                {idx < stages.length - 1 ? (
                  <ArrowRight className="h-3 w-3 text-muted-foreground/50" />
                ) : null}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">No stages configured</span>
        )}
      </div>

      <div
        className={cn(
          'min-w-0 border-t pt-3 text-xs text-muted-foreground',
          isGrid
            ? 'mt-4 flex items-center justify-between gap-3'
            : 'md:border-t-0 md:pt-0 md:text-right'
        )}
      >
        {flow.repo_full_name ? (
          <span className="inline-flex max-w-full items-center gap-1 truncate">
            <GitBranch className="h-3 w-3 shrink-0" />
            <span className="truncate">{flow.repo_full_name}</span>
          </span>
        ) : (
          <span className="italic">no default repo</span>
        )}
        {flow.created_at ? (
          <div className={cn('whitespace-nowrap', !isGrid && 'mt-1')}>
            {relativeTime(flow.created_at)}
          </div>
        ) : null}
      </div>
    </button>
  );
}

function RepoSelect({ activeConn, activeConnection, connections, loading, onSelectConnection }) {
  if (loading) {
    return <Skeleton className="h-9 w-full min-w-0 rounded-md sm:w-[24rem] lg:w-[28rem]" />;
  }

  if (connections.length === 0) return null;

  return (
    <Select value={activeConn} onValueChange={onSelectConnection}>
      <SelectTrigger className="h-9 w-full min-w-0 sm:w-[24rem] lg:w-[28rem]" showChevron>
        <GitBranch className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <SelectValue placeholder="Default repo">
          {activeConnection?.repo_full_name || 'Default repo'}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {connections.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.repo_full_name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CreateFlowButton({ creating, loading, onCreate }) {
  return (
    <Button
      size="sm"
      onClick={onCreate}
      disabled={creating || loading}
      className="h-9 px-3 text-xs"
    >
      {creating ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
      {creating ? 'Creating...' : 'New Auto-Fix flow'}
    </Button>
  );
}

function ViewToggle({ value, onChange }) {
  const options = [
    { value: 'list', label: 'Horizontal', icon: List },
    { value: 'grid', label: 'Grid', icon: LayoutGrid },
  ];

  return (
    <div className="inline-flex rounded-lg border bg-background p-1" aria-label="Flow layout">
      {options.map(({ value: optionValue, label, icon: Icon }) => {
        const active = value === optionValue;
        return (
          <button
            key={optionValue}
            type="button"
            onClick={() => onChange(optionValue)}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-semibold transition',
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
            aria-pressed={active}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="sr-only">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ─── page ────────────────────────────────────────────────────────────────────

export default function PulseFlows() {
  const navigate = useNavigate();
  const [flows, setFlows] = useState([]);
  const [connections, setConnections] = useState([]);
  const [connId, setConnId] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [openingId, setOpeningId] = useState(null);
  const [query, setQuery] = useState('');
  const [view, setView] = useState('grid');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [f, c] = await Promise.all([pulseApi.flows(), pulseApi.gitConnections()]);
      setFlows(f?.flows || []);
      setConnections(c?.connections || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load flows');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return flows;
    return flows.filter(
      (f) =>
        f.name?.toLowerCase().includes(q) ||
        f.description?.toLowerCase().includes(q) ||
        f.repo_full_name?.toLowerCase().includes(q) ||
        (f.graph?.nodes || []).some((n) => n.mode?.toLowerCase().includes(q))
    );
  }, [flows, query]);

  const activeConn = connId || connections[0]?.id || '';
  const activeConnection = connections.find((c) => c.id === activeConn);
  const createAutoFix = async () => {
    const conn = connections.find((c) => c.id === activeConn);
    const template = flows.find((flow) => BUILTIN_AUTO_FIX_NAMES.has(flow.name));
    setCreating(true);
    try {
      const flow = await pulseApi.createFlow({
        name: 'Auto-Fix',
        description:
          template?.description || 'Built-in multi-mode fix pipeline on a shared branch.',
        graph: template?.graph || AUTO_FIX_FLOW,
        git_connection_id: conn?.id || undefined,
        repo_full_name: conn?.repo_full_name || undefined,
      });
      toast.success('Auto-Fix flow created');
      navigate(`/pulse/flows/${flow.id}`);
    } catch (error) {
      toast.error(error.message || 'Failed to create flow');
    } finally {
      setCreating(false);
    }
  };

  const openFlow = async (flow) => {
    setOpeningId(flow.id);
    try {
      const res = await pulseApi.flowRuns(flow.id);
      const latest = (res?.runs || [])[0];
      if (latest) {
        navigate(`/pulse/flows/${flow.id}/runs/${latest.id}`);
      } else {
        toast.info('No runs yet — trigger this flow from an issue or ticket.');
      }
    } catch {
      toast.error('Failed to load runs for this flow');
    } finally {
      setOpeningId(null);
    }
  };

  const showSearch = flows.length > 3 || query;

  return (
    <div className="flex min-h-full flex-col bg-muted/30">
      <main className="mx-auto flex w-full max-w-[1500px] flex-col gap-4 p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <FlowIdentityIcon className="h-9 w-9 text-primary" />
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight">Flows</h1>
              <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
                Multi-mode flows chain FusionX roles on one shared branch, opening a single PR at
                the end.
              </p>
            </div>
          </div>

          <CreateFlowButton creating={creating} loading={loading} onCreate={createAutoFix} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <RepoSelect
              activeConn={activeConn}
              activeConnection={activeConnection}
              connections={connections}
              loading={loading}
              onSelectConnection={setConnId}
            />
            <ViewToggle value={view} onChange={setView} />
          </div>
          {!loading && flows.length > 0 && showSearch ? (
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search flows, stages, or repos"
                className="h-9 pl-8 pr-8 text-sm"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {loading ? (
          <div
            className={cn(
              view === 'grid'
                ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3'
                : 'overflow-hidden rounded-xl border bg-card shadow-sm divide-y'
            )}
          >
            {Array.from({ length: 3 }).map((_, i) => (
              <FlowCardSkeleton key={i} view={view} />
            ))}
          </div>
        ) : flows.length === 0 ? (
          <div className="flex flex-col items-center gap-4 rounded-xl border bg-card px-6 py-16 text-center shadow-sm">
            <span className="grid h-12 w-12 place-items-center rounded-xl border bg-background text-muted-foreground">
              <FlowTileIcon className="h-6 w-6" />
            </span>
            <div>
              <p className="text-sm font-semibold">No flows yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Create the Auto-Fix preset to get started. Flows chain FusionX roles on a shared
                branch and open a single PR at the end.
              </p>
            </div>
            <Button
              size="sm"
              onClick={createAutoFix}
              disabled={creating}
              className="h-8 px-3 text-xs"
            >
              {creating ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {creating ? 'Creating...' : 'New Auto-Fix flow'}
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-12 text-center shadow-sm">
            <Search className="h-8 w-8 text-muted-foreground/50" />
            <div>
              <p className="text-sm font-semibold">No matching flows</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try a different name, stage, or repo.
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setQuery('')}
              className="h-7 px-2 text-xs"
            >
              Clear search
            </Button>
          </div>
        ) : (
          <div
            className={cn(
              view === 'grid'
                ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3'
                : 'overflow-hidden rounded-xl border bg-card shadow-sm divide-y'
            )}
          >
            {filtered.map((flow) => (
              <FlowCard
                key={flow.id}
                flow={flow}
                openingId={openingId}
                onOpen={() => openFlow(flow)}
                view={view}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
