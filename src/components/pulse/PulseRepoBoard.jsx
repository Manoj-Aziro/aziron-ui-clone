import { GitBranch, GitPullRequest, Play, RefreshCcw, ShieldCheck, Wrench } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/pulse/format';
import { ItemOwnerAvatar, SeverityChip, StatusPill } from '@/components/pulse/atoms';

function PulseItemCard({ item, startingItem, onStart, session, onViewSession }) {
  const age = relativeTime(item.created_at);
  const reviewing = startingItem === `${item.id}:pr_review`;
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
          className="w-60 mt-2 truncate block text-sm font-medium underline-offset-4 hover:underline"
          title={item.title}
        >
          {item.title}
        </a>
      ) : (
        <div className="w-60 mt-2 truncate text-sm font-medium" title={item.title}>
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
        {isPR && (
          <Button size="sm" disabled={busy} onClick={() => onStart(item, 'pr_review')}>
            {reviewing ? (
              <RefreshCcw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <GitPullRequest className="h-3.5 w-3.5" />
            )}
            {reviewing ? 'Starting…' : 'Review'}
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onStart(item, 'rca')}>
          {rcaing ? (
            <RefreshCcw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" />
          )}
          {rcaing ? '…' : 'RCA'}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onStart(item, 'fix')}>
          {fixing ? (
            <RefreshCcw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Wrench className="h-3.5 w-3.5" />
          )}
          {fixing ? '…' : 'Fix'}
        </Button>
      </div>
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
}) {
  if (!groups.length) {
    return (
      <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
        No items match your filters.
      </div>
    );
  }
  return (
    <div className="flex gap-4 overflow-x-auto pb-3">
      {groups.map((lane) => {
        const repoStatus = repoStatusByName?.get(lane.repo?.toLowerCase());
        const indexed = repoStatus?.status === 'ready';
        return (
          <div
            key={lane.repo}
            className="flex w-full shrink-0 flex-col rounded-xl border bg-muted/30"
          >
            <div className="sticky top-0 z-10 flex items-center gap-2 rounded-t-xl border-b bg-card/95 px-3 py-2.5 backdrop-blur">
              <GitBranch className="h-4 w-4 text-muted-foreground" />
              <span className="truncate text-sm font-semibold" title={lane.repo}>
                {lane.repo}
              </span>
              {repoStatus ? (
                <span
                  className={cn(
                    'h-1.5 w-1.5 shrink-0 rounded-full',
                    indexed ? 'bg-emerald-500' : 'bg-amber-500'
                  )}
                  title={indexed ? 'indexed' : repoStatus.status || 'indexing'}
                />
              ) : null}
              <Badge variant="secondary" className="ml-auto">
                {lane.items.length}
              </Badge>
            </div>
            <div
              className={cn('grid grid-cols-[repeat(auto-fill,minmax(256px,1fr))] gap-2.5 p-2.5')}
            >
              {lane.items.map((item) => (
                <PulseItemCard
                  key={item.id}
                  item={item}
                  startingItem={startingItem}
                  onStart={onStart}
                  session={sessionByItemId?.get(item.id)}
                  onViewSession={onViewSession}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
