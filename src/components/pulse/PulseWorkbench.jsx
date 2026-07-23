/* eslint-disable react-hooks/incompatible-library */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowUpRight, GitPullRequest, ShieldCheck, Wrench } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';
import { relativeTime } from '@/lib/pulse/format';
import { ItemOwnerAvatar, SeverityChip, StatusPill } from '@/components/pulse/atoms';

function MasterItem({ row, kind, active, onClick }) {
  const meta = kind === 'session' ? row.session_type : row.repo_full_name || '';
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'w-full border-b px-3 py-2.5 text-left last:border-0 hover:bg-muted/50',
        active && 'bg-muted'
      )}
    >
      <div className="truncate text-sm font-medium">{row.title || row.id}</div>
      <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
        <StatusPill value={row.status} />
        <span className="truncate">{meta}</span>
        {row.created_at ? (
          <span className="ml-auto whitespace-nowrap">{relativeTime(row.created_at)}</span>
        ) : null}
      </div>
    </button>
  );
}

function MasterList({ rows, kind, effectiveId, onSelect, hasMore, isLoadingMore, onLoadMore }) {
  const scrollRef = useRef(null);
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 56,
    overscan: 8,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const lastVirtualIndex = virtualItems.length ? virtualItems[virtualItems.length - 1].index : -1;

  useEffect(() => {
    if (lastVirtualIndex >= rows.length - 1 && hasMore && !isLoadingMore) {
      onLoadMore?.();
    }
  }, [lastVirtualIndex, rows.length, hasMore, isLoadingMore, onLoadMore]);

  return (
    <div ref={scrollRef} className="w-72 shrink-0 overflow-y-auto rounded-lg border">
      <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: 'relative' }}>
        {virtualItems.map((virtualRow) => {
          const row = rows[virtualRow.index];
          return (
            <div
              key={row.id}
              data-index={virtualRow.index}
              ref={rowVirtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${virtualRow.start}px)`,
              }}
            >
              <MasterItem
                row={row}
                kind={kind}
                active={row.id === effectiveId}
                onClick={() => onSelect(row.id)}
              />
            </div>
          );
        })}
      </div>
      {isLoadingMore ? (
        <div className="border-t px-3 py-2 text-center text-xs text-muted-foreground">
          Loading more…
        </div>
      ) : null}
    </div>
  );
}

function InboxDetail({ item, startingItem, onStart }) {
  const busy = Boolean(startingItem && startingItem.startsWith(`${item.id}:`));
  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <SeverityChip item={item} />
          <StatusPill value={item.status} />
          <span className="text-[10px] uppercase text-muted-foreground">
            {(item.item_type || 'item').replace('_', ' ')}
          </span>
        </div>
        <div className="mt-1 text-base font-semibold">{item.title}</div>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          {item.repo_full_name ? <span>{item.repo_full_name}</span> : null}
          <ItemOwnerAvatar item={item} size="h-5 w-5" />
          <span>{item.assignee || item.author || 'unassigned'}</span>
          {item.created_at ? <span>· {relativeTime(item.created_at)}</span> : null}
        </div>
      </div>
      {item.body ? (
        <p className="whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
          {item.body}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {item.item_type === 'pull_request' && (
          <Button size="sm" disabled={busy} onClick={() => onStart(item, 'pr_review')}>
            <GitPullRequest className="h-4 w-4" /> Review
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onStart(item, 'rca')}>
          <ShieldCheck className="h-4 w-4" /> RCA
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onStart(item, 'fix')}>
          <Wrench className="h-4 w-4" /> Fix
        </Button>
        {item.html_url ? (
          <Button size="sm" variant="ghost" asChild>
            <a href={item.html_url} target="_blank" rel="noreferrer">
              Open source <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function SessionDetail({ session }) {
  const [detail, setDetail] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      pulseApi.session(session.id).catch(() => null),
      pulseApi.sessionEvents(session.id).catch(() => null),
    ]).then(([sessionRes, eventsRes]) => {
      if (cancelled) return;
      setDetail(sessionRes || session);
      setEvents(eventsRes?.events || (Array.isArray(eventsRes) ? eventsRes : []));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [session]);

  const s = detail || session;
  const latestEvent = events.length ? events[events.length - 1] : null;
  const live = ['pending', 'running'].includes(s.status);
  return (
    <div className="space-y-3">
      <div>
        <div className="text-base font-semibold">{s.title}</div>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          <StatusPill value={s.status} />
          <span>{s.session_type}</span>
          {s.created_at ? <span>· {relativeTime(s.created_at)}</span> : null}
        </div>
      </div>
      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-3 space-y-3 text-sm">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
            {s.repo_full_name ? (
              <div className="col-span-2 min-w-0">
                <dt className="text-xs text-muted-foreground">Repo</dt>
                <dd className="truncate">{s.repo_full_name}</dd>
              </div>
            ) : null}
            {s.created_at ? (
              <div>
                <dt className="text-xs text-muted-foreground">Started</dt>
                <dd title={new Date(s.created_at).toLocaleString()}>
                  {relativeTime(s.created_at)}
                </dd>
              </div>
            ) : null}
            {s.completed_at ? (
              <div>
                <dt className="text-xs text-muted-foreground">Finished</dt>
                <dd title={new Date(s.completed_at).toLocaleString()}>
                  {relativeTime(s.completed_at)}
                </dd>
              </div>
            ) : null}
          </dl>
          {s.pr_url ? (
            <div className="truncate">
              <span className="text-muted-foreground">PR:</span>{' '}
              <a
                href={s.pr_url}
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline"
              >
                {s.pr_url}
              </a>
            </div>
          ) : null}
          {s.summary ? <p className="text-muted-foreground">{s.summary}</p> : null}
          {live ? (
            <div className="flex items-start gap-2 rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
              <span className="mt-1 h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
              <span>
                {latestEvent ? (
                  <>
                    <span className="font-medium text-foreground">
                      {latestEvent.title || latestEvent.event_type}
                    </span>
                    {latestEvent.message ? ` — ${latestEvent.message}` : ''}
                  </>
                ) : (
                  'Working… open the Timeline tab or the full session for live updates.'
                )}
              </span>
            </div>
          ) : null}
          {!live && !s.summary && !s.pr_url ? (
            <p className="text-muted-foreground">No output recorded for this session.</p>
          ) : null}
          {s.status === 'failed' && s.error_message ? (
            <p className="rounded border border-red-200 bg-red-50 p-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              {s.error_message}
            </p>
          ) : null}
        </TabsContent>
        <TabsContent value="timeline" className="mt-3">
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="text-sm text-muted-foreground">No timeline events.</div>
          ) : (
            <ol className="space-y-2 border-l pl-4">
              {events.map((event) => (
                <li
                  key={event.id || `${event.event_type}-${event.occurred_at}`}
                  className="relative"
                >
                  <span className="absolute -left-[1.4rem] top-1 h-2 w-2 rounded-full bg-primary" />
                  <div className="text-sm font-medium">{event.title || event.event_type}</div>
                  {event.message ? (
                    <div className="text-xs text-muted-foreground">{event.message}</div>
                  ) : null}
                  {event.occurred_at ? (
                    <div className="text-[10px] text-muted-foreground">
                      {relativeTime(event.occurred_at)}
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </TabsContent>
      </Tabs>
      <Button size="sm" variant="outline" asChild>
        <Link to={`/pulse/sessions/${s.id}`}>
          Open full session <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </Button>
    </div>
  );
}

export default function PulseWorkbench({
  open,
  onOpenChange,
  config,
  rows,
  loading,
  hasMore,
  isLoadingMore,
  onLoadMore,
  startingItem,
  onStart,
}) {
  const [selectedId, setSelectedId] = useState(null);

  // Derive the effective selection (defaults to the first row) without an effect, so a
  // changing list never desyncs and we avoid set-state-in-effect.
  const kind = config?.kind;
  const effectiveId =
    selectedId && rows.some((r) => r.id === selectedId) ? selectedId : rows[0]?.id;
  const selected = rows.find((r) => r.id === effectiveId) || null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col overflow-hidden sm:max-w-5xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            {config?.title}
            {!loading ? <Badge variant="secondary">{rows.length}</Badge> : null}
          </SheetTitle>
          <SheetDescription>{config?.description}</SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="mt-4 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="mt-4 rounded-lg border p-10 text-center text-sm text-muted-foreground">
            {config?.empty || 'No items in this view right now.'}
          </div>
        ) : (
          <div className="mt-4 flex min-h-0 flex-1 gap-4">
            <MasterList
              rows={rows}
              kind={kind}
              effectiveId={effectiveId}
              onSelect={setSelectedId}
              hasMore={hasMore}
              isLoadingMore={isLoadingMore}
              onLoadMore={onLoadMore}
            />
            <div className="min-w-0 flex-1 overflow-y-auto rounded-lg border p-4">
              {!selected ? (
                <div className="text-sm text-muted-foreground">Select an item to see details.</div>
              ) : kind === 'session' ? (
                <SessionDetail key={selected.id} session={selected} />
              ) : (
                <InboxDetail item={selected} startingItem={startingItem} onStart={onStart} />
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
