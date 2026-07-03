import { useMemo, useState } from 'react';
import {
  GitBranch,
  GitPullRequest,
  Play,
  RefreshCcw,
  ShieldCheck,
  TestTube2,
  Wrench,
} from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { deriveSeverity, relativeTime, SEVERITY_RANK } from '@/lib/pulse/format';
import { ItemOwnerAvatar, SeverityChip, StatusPill } from '@/components/pulse/atoms';

const LARGE_REPO_THRESHOLD = 10;

function repoState(repoStatus) {
  const status = String(repoStatus?.status || '').toLowerCase();
  if (!repoStatus) return { label: 'Connected', dot: 'bg-slate-400', title: 'connected' };
  if (status === 'ready') return { label: 'Ready', dot: 'bg-emerald-500', title: 'indexed' };
  if (status.includes('index') || status.includes('sync') || status.includes('pending')) {
    return {
      label: 'Indexing',
      dot: 'animate-pulse bg-blue-500',
      title: repoStatus.status || 'indexing',
    };
  }
  if (status.includes('disconnect') || status.includes('failed') || status.includes('error')) {
    return {
      label: 'Disconnected',
      dot: 'bg-amber-500',
      title: repoStatus.status || 'disconnected',
    };
  }
  return { label: repoStatus.status || 'Pending', dot: 'bg-amber-500', title: repoStatus.status };
}

function laneStats(lane) {
  const highest = lane.items
    .map((item) => deriveSeverity(item).key)
    .sort((a, b) => (SEVERITY_RANK[a] ?? 4) - (SEVERITY_RANK[b] ?? 4))[0];
  const newest = lane.items
    .map((item) => item.created_at)
    .filter(Boolean)
    .sort()
    .at(-1);
  return {
    highest: highest && highest !== 'Unprioritized' ? highest : null,
    newest: newest ? relativeTime(newest) : '',
  };
}

function defaultOpenRepos(groups) {
  const active = groups.filter((lane) => lane.items.length > 0).slice(0, 3);
  const lanes = active.length > 0 ? active : groups.slice(0, 3);
  return lanes.map((lane) => lane.repo);
}

function PulseItemCard({ item, startingItem, onStart, session, onViewSession }) {
  const age = relativeTime(item.created_at);
  const reviewing = startingItem === `${item.id}:pr_review`;
  const testing = startingItem === `${item.id}:run_ut`;
  const rcaing = startingItem === `${item.id}:rca`;
  const fixing = startingItem === `${item.id}:fix`;
  const busy = Boolean(startingItem && startingItem.startsWith(`${item.id}:`));
  const isPR = item.item_type === 'pull_request';
  return (
    <div className="rounded-lg border bg-card p-3 shadow-sm transition hover:border-foreground/20 hover:shadow-md">
      <div className="flex items-center gap-2">
        <SeverityChip item={item} />
        <StatusPill value={item.status} />
        <span className="ml-auto text-[10px] uppercase tracking-wide text-muted-foreground">
          {(item.item_type || 'item').replace('_', ' ')}
        </span>
      </div>
      {item.html_url ? (
        <a
          href={item.html_url}
          target="_blank"
          rel="noreferrer"
          className="mt-2 block truncate text-sm font-medium underline-offset-4 hover:underline"
          title={item.title}
        >
          {item.title}
        </a>
      ) : (
        <div className="mt-2 truncate text-sm font-medium" title={item.title}>
          {item.title}
        </div>
      )}
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <ItemOwnerAvatar item={item} size="h-5 w-5" />
        <span className="truncate">{item.assignee || item.author || 'unassigned'}</span>
        {age ? <span className="ml-auto whitespace-nowrap">{age}</span> : null}
      </div>
      {session ? (
        <button
          type="button"
          onClick={() => onViewSession?.(session)}
          className="mt-2 inline-flex w-fit items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          <Play className="h-3.5 w-3.5" />
          View {session.session_type} session
          <span className="text-muted-foreground">· {session.status}</span>
        </button>
      ) : (
        <div className="mt-2 h-5" />
      )}
      <div className="mt-3 flex flex-wrap gap-1.5 border-t pt-2.5">
        {isPR ? (
          <>
            <Button size="sm" disabled={busy} onClick={() => onStart(item, 'run_ut')}>
              {testing ? (
                <RefreshCcw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <TestTube2 className="h-3.5 w-3.5" />
              )}
              {testing ? 'Leasing…' : 'Run UT'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onStart(item, 'pr_review')}
            >
              {reviewing ? (
                <RefreshCcw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <GitPullRequest className="h-3.5 w-3.5" />
              )}
              {reviewing ? 'Starting…' : 'Review'}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onStart(item, 'rca')}
            >
              {rcaing ? (
                <RefreshCcw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              {rcaing ? '…' : 'RCA'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onStart(item, 'fix')}
            >
              {fixing ? (
                <RefreshCcw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wrench className="h-3.5 w-3.5" />
              )}
              {fixing ? '…' : 'Fix'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function RepoHeader({ lane, repoStatus, compact = false }) {
  const state = repoState(repoStatus);
  const stats = laneStats(lane);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <GitBranch className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="truncate text-sm font-semibold" title={lane.repo}>
        {lane.repo}
      </span>
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', state.dot)} title={state.title} />
      {compact ? (
        <span className="hidden shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-flex">
          {state.label}
        </span>
      ) : null}
      {stats.highest ? (
        <Badge variant="outline" className="hidden shrink-0 sm:inline-flex">
          {stats.highest}
        </Badge>
      ) : null}
      {stats.newest ? (
        <span className="hidden shrink-0 text-xs text-muted-foreground md:inline">
          {stats.newest}
        </span>
      ) : null}
      <Badge variant="secondary" className="ml-auto shrink-0">
        {lane.items.length}
      </Badge>
    </div>
  );
}

function RepoLaneCards({ lane, startingItem, onStart, sessionByItemId, onViewSession }) {
  return (
    <div className="grid min-h-0 grid-cols-1 gap-2.5 overflow-y-auto p-2.5">
      {lane.items.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-background/60 p-6 text-center text-sm text-muted-foreground">
          No matching inbox items for this repository.
        </div>
      ) : (
        lane.items.map((item) => (
          <PulseItemCard
            key={item.id}
            item={item}
            startingItem={startingItem}
            onStart={onStart}
            session={sessionByItemId?.get(item.id)}
            onViewSession={onViewSession}
          />
        ))
      )}
    </div>
  );
}

export default function PulseRepoBoard({
  groups,
  startingItem,
  onStart,
  repoStatusByName,
  sessionByItemId,
  onViewSession,
  accordionValue: controlledAccordionValue,
  onAccordionValueChange,
  showAccordionToolbar = true,
}) {
  const largeRepoSet = groups.length > LARGE_REPO_THRESHOLD;
  const initialOpenRepos = useMemo(
    () => (largeRepoSet ? defaultOpenRepos(groups) : []),
    [groups, largeRepoSet]
  );
  const [openRepos, setOpenRepos] = useState([]);
  const [accordionTouched, setAccordionTouched] = useState(false);
  const internalAccordionValue = useMemo(() => {
    if (!largeRepoSet) return [];
    if (!accordionTouched) return initialOpenRepos;
    const knownRepos = new Set(groups.map((lane) => lane.repo));
    return openRepos.filter((repo) => knownRepos.has(repo));
  }, [accordionTouched, groups, initialOpenRepos, largeRepoSet, openRepos]);
  const updateOpenRepos = (value) => {
    if (onAccordionValueChange) {
      onAccordionValueChange(value);
      return;
    }
    setAccordionTouched(true);
    setOpenRepos(value);
  };
  const accordionValue = controlledAccordionValue ?? internalAccordionValue;

  if (!groups.length) {
    return (
      <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
        No items match your filters.
      </div>
    );
  }

  if (largeRepoSet) {
    return (
      <div className="space-y-3" data-testid="pulse-repo-board-accordion">
        {showAccordionToolbar ? (
          <div
            className="sticky -top-3 z-30 -mx-3 -mt-3 bg-card px-3 py-3"
            data-testid="pulse-repo-board-toolbar-mask"
          >
            <div
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 shadow-lg ring-1 ring-border/40"
              data-testid="pulse-repo-board-toolbar"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold">Repo lanes</div>
                <div className="text-xs text-muted-foreground">
                  {groups.length} repos · accordion view for large inboxes
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => updateOpenRepos(groups.map((lane) => lane.repo))}
              >
                Expand visible
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => updateOpenRepos([])}>
                Collapse visible
              </Button>
            </div>
          </div>
        ) : null}
        <Accordion
          type="multiple"
          value={accordionValue}
          onValueChange={updateOpenRepos}
          className="space-y-2"
        >
          {groups.map((lane) => {
            const repoStatus = repoStatusByName?.get(lane.repo?.toLowerCase());
            return (
              <AccordionItem
                key={lane.repo}
                value={lane.repo}
                className="overflow-hidden rounded-xl border bg-muted/30"
              >
                <AccordionTrigger className="px-3 py-2.5 hover:no-underline">
                  <RepoHeader lane={lane} repoStatus={repoStatus} compact />
                </AccordionTrigger>
                <AccordionContent className="pb-2 pt-0">
                  <RepoLaneCards
                    lane={lane}
                    startingItem={startingItem}
                    onStart={onStart}
                    sessionByItemId={sessionByItemId}
                    onViewSession={onViewSession}
                  />
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </div>
    );
  }

  const scrollableLanes = groups.length > 3;
  const laneGridClass = scrollableLanes
    ? 'flex w-max min-w-full snap-x items-start gap-4 pb-3'
    : cn(
        'grid min-w-full grid-cols-1 items-start gap-4 pb-3',
        groups.length === 2 && 'xl:grid-cols-2',
        groups.length === 3 && 'xl:grid-cols-3'
      );
  return (
    <div
      className="w-full min-w-0 overflow-x-auto overscroll-x-contain"
      data-testid="pulse-repo-board-lanes"
    >
      <div className={laneGridClass} data-testid="pulse-repo-board-lane-track">
        {groups.map((lane) => {
          const repoStatus = repoStatusByName?.get(lane.repo?.toLowerCase());
          return (
            <div
              key={lane.repo}
              className={cn(
                'flex max-h-[42rem] min-w-0 flex-col overflow-hidden rounded-xl border bg-muted/30',
                scrollableLanes
                  ? 'w-[340px] shrink-0 snap-start sm:w-[380px] xl:w-[420px]'
                  : 'w-full'
              )}
            >
              <div className="flex items-center gap-2 rounded-t-xl border-b bg-card/95 px-3 py-2.5 backdrop-blur">
                <RepoHeader lane={lane} repoStatus={repoStatus} />
              </div>
              <RepoLaneCards
                lane={lane}
                startingItem={startingItem}
                onStart={onStart}
                sessionByItemId={sessionByItemId}
                onViewSession={onViewSession}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
