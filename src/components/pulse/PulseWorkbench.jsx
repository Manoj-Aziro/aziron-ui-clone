import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, GitPullRequest, ShieldCheck, Wrench } from 'lucide-react';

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
import {
  approvalFindings,
  approvalSummaryText,
  relativeTime,
  verdictTone,
} from '@/lib/pulse/format';
import { ItemOwnerAvatar, SeverityChip, StatusPill } from '@/components/pulse/atoms';

function MasterItem({ row, kind, active, onClick }) {
  const meta =
    kind === 'session'
      ? row.session_type
      : kind === 'approval'
        ? row.approval_type
        : row.repo_full_name || '';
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

function ApprovalDetail({ approval, onDecide }) {
  const findings = approvalFindings(approval);
  const verdict = approval?.proposed_payload?.verdict;
  return (
    <div className="space-y-4">
      <div>
        <div className="text-base font-semibold">{approval.title}</div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{approval.approval_type}</span>
          {approval.created_at ? <span>· {relativeTime(approval.created_at)}</span> : null}
          {verdict ? (
            <span
              className={`rounded-full border px-2 py-0.5 font-medium ${verdictTone[verdict] || 'border-border'}`}
            >
              {verdict.replace('_', ' ')}
            </span>
          ) : null}
        </div>
        {approvalSummaryText(approval) ? (
          <p className="mt-1 text-sm text-muted-foreground">{approvalSummaryText(approval)}</p>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => onDecide(approval.id, 'approve')}>
          <CheckCircle2 className="h-4 w-4" /> Approve
        </Button>
        <Button size="sm" variant="outline" onClick={() => onDecide(approval.id, 'reject')}>
          Reject
        </Button>
        {approval.session_id ? (
          <Button size="sm" variant="ghost" asChild>
            <Link to={`/pulse/sessions/${approval.session_id}`}>
              Open full review <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        ) : null}
      </div>
      {findings.length > 0 ? (
        <div className="space-y-2">
          <div className="text-xs font-medium uppercase text-muted-foreground">
            {findings.length} finding{findings.length === 1 ? '' : 's'}
          </div>
          {findings.map((finding, index) => {
            const location = `${finding.path || 'general'}${finding.line ? `:${finding.line}` : ''}`;
            return (
              <div
                key={finding.finding_id || `${location}-${index}`}
                className="rounded-md border p-3"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                    {finding.severity || 'warning'}
                  </span>
                  <span className="font-mono text-[11px] text-foreground/80">{location}</span>
                </div>
                {finding.body ? (
                  <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">
                    {finding.body}
                  </p>
                ) : null}
                {finding.fix_mode === 'suggestion' && finding.suggested_change ? (
                  <pre className="mt-1 overflow-x-auto rounded bg-slate-950 p-2 text-[11px] leading-4 text-slate-100">
                    <code>{finding.suggested_change}</code>
                  </pre>
                ) : null}
              </div>
            );
          })}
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
  }, [session.id]);

  const s = detail || session;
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
        <TabsContent value="overview" className="mt-3 space-y-2 text-sm">
          {s.repo_full_name ? (
            <div>
              <span className="text-muted-foreground">Repo:</span> {s.repo_full_name}
            </div>
          ) : null}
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
          {s.status === 'failed' && s.error_message ? (
            <p className="rounded border border-red-200 bg-red-50 p-2 text-xs text-red-700">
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
  startingItem,
  onStart,
  onDecide,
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
            <div className="w-72 shrink-0 overflow-y-auto rounded-lg border">
              {rows.map((row) => (
                <MasterItem
                  key={row.id}
                  row={row}
                  kind={kind}
                  active={row.id === effectiveId}
                  onClick={() => setSelectedId(row.id)}
                />
              ))}
            </div>
            <div className="min-w-0 flex-1 overflow-y-auto rounded-lg border p-4">
              {!selected ? (
                <div className="text-sm text-muted-foreground">Select an item to see details.</div>
              ) : kind === 'approval' ? (
                <ApprovalDetail approval={selected} onDecide={onDecide} />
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
