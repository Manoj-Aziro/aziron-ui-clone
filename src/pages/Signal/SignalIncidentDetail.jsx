import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BellOff,
  Bot,
  Check,
  CircleDot,
  DatabaseZap,
  FileText,
  GitMerge,
  History,
  Plus,
  RefreshCcw,
  RotateCcw,
  Ticket,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { cn } from '@/lib/utils';
import { ago, hhmmss } from '@/lib/signal/format';
import { joinBackendUrl } from '@/lib/backendUrl';
import { SeverityBadge, StateBadge } from '@/components/signal/atoms';
import StateStepper from '@/components/signal/StateStepper';
import CorrelationTimeline from '@/components/signal/CorrelationTimeline';
import RcaPanel from '@/components/signal/RcaPanel';
import AgentLoop from '@/components/signal/AgentLoop';
import { useSignalIncidentDetail } from '@/pages/Signal/hooks/useSignalIncidentDetail';

function Panel({ icon: Icon, title, right, children, className }) {
  return (
    <section className={cn('overflow-hidden rounded-xl border border-border bg-card', className)}>
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        {Icon ? <Icon className="h-4 w-4 text-primary" /> : null}
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {right ? <span className="ml-auto">{right}</span> : null}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function StatCell({ label, value, sub, valueClass }) {
  return (
    <div className="border-r border-border bg-card px-4 py-3 last:border-r-0">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={cn('mt-0.5 font-mono text-lg font-bold text-foreground', valueClass)}>
        {value}
        {sub ? (
          <span className="ml-1 text-[10px] font-normal text-muted-foreground">{sub}</span>
        ) : null}
      </div>
    </div>
  );
}

function ActionStatus({ action }) {
  const tone =
    action.status === 'verified'
      ? 'text-emerald-600 dark:text-emerald-400'
      : action.status === 'failed'
        ? 'text-destructive'
        : 'text-amber-600 dark:text-amber-400';
  return (
    <span className={cn('text-[10.5px] font-bold', tone)}>
      {action.name}: {action.status}
      {action.status === 'verifying' && action.verify_by
        ? ` until ${hhmmss(action.verify_by)}`
        : ''}
    </span>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-20 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-px sm:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Skeleton className="h-96 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    </div>
  );
}

// SignalIncidentDetail — the full incident view: state stepper, correlation
// timeline, RCA panel (confidence ring + evidence + remediation), agent loop,
// Jira ticket, similar incidents, and the action row (Rollback / Restart /
// Scale / Ack / Resolve / Postmortem). Data + write actions + 2500ms polling
// live in useSignalIncidentDetail.
export default function SignalIncidentDetail() {
  const { id } = useParams();
  const {
    incident,
    loading,
    error,
    actionError,
    pendingAction,
    postmortemUrl,
    runAction,
    ack,
    resolve,
    reload,
  } = useSignalIncidentDetail(id);

  if (loading && !incident) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <DetailSkeleton />
      </section>
    );
  }

  if (!incident) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <DatabaseZap className="h-5 w-5" />
            </EmptyMedia>
            <EmptyTitle>Incident not found</EmptyTitle>
            <EmptyDescription>{error?.message || `No incident with id ${id}.`}</EmptyDescription>
          </EmptyHeader>
          <div className="mt-4 flex gap-2">
            <Button variant="outline" onClick={reload}>
              Retry
            </Button>
            <Button asChild>
              <Link to="/signal/incidents">Back to incidents</Link>
            </Button>
          </div>
        </Empty>
      </section>
    );
  }

  const d = incident;
  const rca = d.rca || {};
  const isResolved = d.state === 'RESOLVED';
  const showRollback = Boolean(d.change_anchor) && (rca.confidence ?? 0) >= 90 && !isResolved;
  const showRestartScale = !isResolved && d.state !== 'FORMING';
  const sources = d.sources || [];

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      {/* header */}
      <header className="flex flex-wrap items-start gap-3">
        <Button variant="outline" size="icon" asChild aria-label="Back to incidents">
          <Link to="/signal/incidents">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive">
          <DatabaseZap className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold text-foreground">{d.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
            <span className="font-mono">{d.id}</span>
            <SeverityBadge severity={d.severity} />
            <StateBadge state={d.state} />
            <span>
              opened <b className="text-foreground">{hhmmss(d.opened_at)}</b> · last event{' '}
              {ago(d.last_event_at)}
            </span>
            {d.jira ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                <Ticket className="h-3 w-3" />
                {d.jira.key}
                {d.jira.simulated ? ' · simulated' : ''}
              </span>
            ) : null}
            {d.origin ? (
              <span className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300">
                declared via {d.origin.channel} · {d.origin.reporter}
              </span>
            ) : null}
            {d.suggested_owner ? (
              <span className="text-[10.5px] font-bold text-violet-600 dark:text-violet-400">
                → {d.suggested_owner}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href={joinBackendUrl(postmortemUrl)} target="_blank" rel="noopener noreferrer">
              <FileText className="h-4 w-4" />
              Postmortem
            </a>
          </Button>
          {d.acked_by ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              acked · {d.acked_by}
            </span>
          ) : (
            <Button variant="outline" size="sm" onClick={ack} disabled={pendingAction === 'ack'}>
              <BellOff className="h-4 w-4" />
              Ack
            </Button>
          )}
          {!isResolved ? (
            <Button size="sm" onClick={resolve} disabled={pendingAction === 'resolve'}>
              <Check className="h-4 w-4" />
              Resolve
            </Button>
          ) : null}
        </div>
      </header>

      {/* lifecycle stepper */}
      <StateStepper incident={d} />

      {/* remediation action row */}
      {(showRollback || showRestartScale || (d.actions || []).length || actionError) && (
        <div className="flex flex-wrap items-center gap-2">
          {showRollback ? (
            <Button onClick={() => runAction('rollback')} disabled={pendingAction === 'rollback'}>
              <RotateCcw className="h-4 w-4" />
              Rollback {d.change_anchor.ref}
            </Button>
          ) : null}
          {showRestartScale ? (
            <>
              <Button
                variant="outline"
                onClick={() => runAction('restart')}
                disabled={pendingAction === 'restart'}
              >
                <RefreshCcw className="h-4 w-4" />
                Restart pods
              </Button>
              <Button
                variant="outline"
                onClick={() => runAction('scale')}
                disabled={pendingAction === 'scale'}
              >
                <Plus className="h-4 w-4" />
                Scale +2
              </Button>
            </>
          ) : null}
          {actionError ? (
            <span className="text-[10.5px] font-semibold text-destructive">{actionError}</span>
          ) : null}
          {(d.actions || []).map((action, i) => (
            <ActionStatus key={`${action.name}-${i}`} action={action} />
          ))}
        </div>
      )}

      {/* stat strip */}
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-5">
        <StatCell label="Correlated events" value={d.event_count ?? 0} />
        <StatCell label="Sources involved" value={sources.length} sub="of 9" />
        <StatCell
          label="RCA confidence"
          value={`${rca.confidence ?? 0}%${rca.pending ? ' ⏳' : ''}`}
          valueClass={
            rca.pending
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-emerald-600 dark:text-emerald-400'
          }
        />
        <StatCell label="Alerts suppressed" value={d.suppressed_count ?? 0} sub="→ 1 ticket" />
        <StatCell label="Reopens" value={d.reopen_count ?? 0} sub="0 duplicates" />
      </div>

      {/* two-column body */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* left: correlation timeline, similar, lifecycle */}
        <div className="space-y-5">
          <Panel
            icon={GitMerge}
            title="Correlation timeline"
            right={<span className="text-[10px] text-muted-foreground">oldest first</span>}
          >
            <CorrelationTimeline events={d.events} />
          </Panel>

          {(d.similar || []).length ? (
            <Panel
              icon={History}
              title="Similar past incidents"
              right={<span className="text-[10px] text-muted-foreground">incident memory</span>}
            >
              <div className="space-y-2">
                {d.similar.map((sim) => (
                  <Link
                    key={sim.id}
                    to={`/signal/incidents/${sim.id}`}
                    className="flex gap-2 rounded-lg border border-border bg-background px-3 py-2 text-[12px] transition-colors hover:bg-accent/40"
                  >
                    <History className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                    <span>
                      <b className="text-foreground">
                        {Math.round((sim.score || 0) * 100)}% similar
                      </b>{' '}
                      — {sim.id}: {sim.title}
                      {sim.outcome ? (
                        <span className="block text-muted-foreground">{sim.outcome}</span>
                      ) : null}
                    </span>
                  </Link>
                ))}
              </div>
            </Panel>
          ) : null}

          <Panel icon={CircleDot} title="Lifecycle">
            {(d.lifecycle || []).length ? (
              <div className="space-y-2">
                {d.lifecycle.map((node, i) => (
                  <div key={i} className="flex gap-2 text-[12px] text-muted-foreground">
                    <CircleDot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>
                      <b className="text-foreground">
                        {node.from} → {node.to}
                      </b>{' '}
                      — {node.why}{' '}
                      <span className="font-mono text-[10px]">· {hhmmss(node.at)}</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">—</div>
            )}
          </Panel>
        </div>

        {/* right: RCA, agent loop, jira */}
        <div className="space-y-5">
          <RcaPanel incident={d} />

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <Panel
              icon={Bot}
              title="Agent loop"
              right={<span className="text-[10px] text-muted-foreground">recorded live</span>}
            >
              <AgentLoop steps={d.agent_loop} />
            </Panel>

            <Panel
              icon={Ticket}
              title="Jira ticket"
              right={
                d.jira ? (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {d.jira.key}
                    {d.jira.simulated ? ' · simulated' : ''}
                  </span>
                ) : null
              }
            >
              {d.jira ? (
                <pre className="max-h-[430px] overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-slate-950 px-3 py-3 font-mono text-[10.8px] leading-relaxed text-slate-200">
                  {d.jira.body || ''}
                  {d.jira.comments && d.jira.comments.length
                    ? `\n\n--- comments ---\n${d.jira.comments.join('\n')}`
                    : ''}
                </pre>
              ) : (
                <div className="text-xs text-muted-foreground">No ticket.</div>
              )}
            </Panel>
          </div>
        </div>
      </div>
    </section>
  );
}
