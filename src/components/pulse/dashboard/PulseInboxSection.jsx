import {
  AlertOctagon,
  DownloadCloud,
  GitPullRequest,
  Inbox as InboxIcon,
  RefreshCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  TestTube2,
  Wrench,
} from 'lucide-react';

import { EmptyState, ItemOwnerAvatar, SeverityChip, StatusPill } from '@/components/pulse/atoms';
import PulseFilterBar from '@/components/pulse/PulseFilterBar';
import PulseRepoBoard from '@/components/pulse/PulseRepoBoard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { inboxOwner, relativeTime } from '@/lib/pulse/format';

import { InboxSkeleton } from './PulseDashboardSkeletons';
import { formatNumber } from './pulseDashboardData';

function SourceBadge({ source }) {
  const key = String(source || '').toLowerCase();
  const label = key === 'gerrit' ? 'Gerrit' : key === 'github' ? 'GitHub' : '';
  if (!label) return null;

  return (
    <Badge
      variant="outline"
      className={cn(
        'shrink-0 text-[10px] font-medium uppercase',
        key === 'gerrit' ? 'border-sky-500/40 text-sky-600' : 'border-border text-muted-foreground'
      )}
    >
      {label}
    </Badge>
  );
}

function InboxItemRow({ item, startingItem, onStart }) {
  const owner = inboxOwner(item);
  const age = relativeTime(item.created_at);
  const reviewing = startingItem === `${item.id}:pr_review`;
  const testing = startingItem === `${item.id}:run_ut`;
  const rcaing = startingItem === `${item.id}:rca`;
  const fixing = startingItem === `${item.id}:fix`;
  const busy = Boolean(startingItem && startingItem.startsWith(`${item.id}:`));
  const isPR = item.item_type === 'pull_request';

  return (
    <div className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityChip item={item} />
          <StatusPill value={item.status} />
        </div>
        {item.html_url ? (
          <a
            href={item.html_url}
            target="_blank"
            rel="noreferrer"
            className="mt-1 block truncate text-sm font-medium underline-offset-4 hover:underline"
          >
            {item.title}
          </a>
        ) : (
          <div className="mt-1 truncate text-sm font-medium">{item.title}</div>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="uppercase">{(item.item_type || '').replace('_', ' ') || 'item'}</span>
          <SourceBadge source={item.source} />
          {item.repo_full_name ? <span>{item.repo_full_name}</span> : null}
          {owner ? (
            <span className="inline-flex items-center gap-1">
              <ItemOwnerAvatar item={item} size="h-5 w-5" />
              {owner}
            </span>
          ) : null}
          {age ? <span>{age}</span> : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {isPR ? (
          <>
            <Button size="sm" disabled={busy} onClick={() => onStart(item, 'run_ut')}>
              {testing ? (
                <RefreshCcw className="h-4 w-4 animate-spin" />
              ) : (
                <TestTube2 className="h-4 w-4" />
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
                <RefreshCcw className="h-4 w-4 animate-spin" />
              ) : (
                <GitPullRequest className="h-4 w-4" />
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
                <RefreshCcw className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              {rcaing ? 'Starting…' : 'RCA'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onStart(item, 'fix')}
            >
              {fixing ? (
                <RefreshCcw className="h-4 w-4 animate-spin" />
              ) : (
                <Wrench className="h-4 w-4" />
              )}
              {fixing ? 'Starting…' : 'Fix'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export default function PulseInboxSection({
  connections,
  error,
  filteredInbox,
  filters,
  groups,
  inbox,
  isSyncingInbox,
  loading,
  onManageRepos,
  onStartFromInbox,
  onSyncInbox,
  onViewChange,
  onViewSession,
  repoFilterOptions,
  repoStatusByName,
  sessionByItemId,
  setFilters,
  sortedFiltered,
  startingItem,
  view,
  viewportRef,
}) {
  return (
    <section
      ref={viewportRef}
      aria-label="Pulse inbox"
      className="flex h-[clamp(32rem,72vh,48rem)] flex-col overflow-hidden rounded-xl border border-border bg-card"
    >
      {loading ? (
        <InboxSkeleton />
      ) : (
        <>
          <div className="relative flex shrink-0 flex-col gap-3 border-b border-border px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <InboxIcon className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">Inbox</h2>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {formatNumber(inbox.length)} items · across linked repos
                </span>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onSyncInbox}
                  disabled={isSyncingInbox || connections.length === 0}
                  className="hidden h-8 gap-1.5 text-xs md:inline-flex"
                >
                  <DownloadCloud className={cn('h-3.5 w-3.5', isSyncingInbox && 'animate-pulse')} />
                  {isSyncingInbox ? 'Syncing inbox...' : 'Sync inbox'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onManageRepos}
                  className="hidden h-8 gap-1.5 text-xs md:inline-flex"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Manage Repos
                </Button>
              </div>
            </div>
            <PulseFilterBar
              filters={filters}
              setFilters={setFilters}
              repoOptions={repoFilterOptions}
              view={view}
              onViewChange={onViewChange}
              shown={filteredInbox.length}
              total={inbox.length}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto overscroll-contain p-3">
            {error ? (
              <div className="rounded-lg border bg-card">
                <EmptyState icon={AlertOctagon} title="Inbox unavailable" className="py-12">
                  {error.message || 'Pulse could not load inbox items right now.'}
                </EmptyState>
              </div>
            ) : view === 'board' && groups.length > 0 ? (
              <PulseRepoBoard
                groups={groups}
                startingItem={startingItem}
                onStart={onStartFromInbox}
                repoStatusByName={repoStatusByName}
                sessionByItemId={sessionByItemId}
                onViewSession={onViewSession}
              />
            ) : filteredInbox.length === 0 ? (
              <div className="rounded-lg border bg-card">
                {inbox.length === 0 ? (
                  <EmptyState icon={InboxIcon} title="Inbox is clear" className="py-12">
                    New GitHub PRs, issues, and incidents land here after repositories are linked
                    and synced.
                  </EmptyState>
                ) : (
                  <EmptyState icon={Search} title="No items match your filters" className="py-12">
                    Adjust the repo, status, severity, or owner filters to bring matching inbox
                    items back into view.
                  </EmptyState>
                )}
              </div>
            ) : (
              <div className="min-w-[52rem] divide-y rounded-lg border bg-card">
                {sortedFiltered.map((item) => (
                  <InboxItemRow
                    key={item.id}
                    item={item}
                    startingItem={startingItem}
                    onStart={onStartFromInbox}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
