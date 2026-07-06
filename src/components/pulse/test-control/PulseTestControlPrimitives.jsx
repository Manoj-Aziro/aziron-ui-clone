import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Play, TestTube2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { requestStartRun } from '@/components/pulse/test-control/pulseTestControlEvents';
import { cn } from '@/lib/utils';

function prLinkHref(data) {
  if (!data?.pr_number) return '';
  if (data.pr_url) return data.pr_url;
  const repo = data.repo_full_name || data.repo;
  return repo ? `https://github.com/${repo}/pull/${data.pr_number}` : '';
}

export function PrLink({ data, label }) {
  const href = prLinkHref(data);
  if (!data?.pr_number) return null;
  const text = label || `PR ${data.pr_number}`;
  if (!href) return <span>{text}</span>;

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="font-medium text-primary underline-offset-2 hover:underline"
    >
      {text}
    </a>
  );
}

export function InlineParts({ parts }) {
  const visible = parts.filter(Boolean);
  return (
    <>
      {visible.map((part, index) => (
        <Fragment key={index}>
          {index > 0 ? ' · ' : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}

export function LiveBadge({ run }) {
  if (!run) return null;
  return (
    <Badge variant="default" className="bg-emerald-600">
      live · run {String(run).slice(0, 8)}
    </Badge>
  );
}

export function RunBackLink({ run }) {
  if (!run) return null;
  return (
    <Link
      to={`/pulse/runs/${run}`}
      className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowRight className="h-3.5 w-3.5 rotate-180" />
      Run {String(run).slice(0, 8)}
    </Link>
  );
}

export function DisabledButton({ children, title = 'Pending backend integration' }) {
  return (
    <Button variant="outline" disabled title={title} className="cursor-not-allowed opacity-45">
      {children}
    </Button>
  );
}

export function Kpi({ icon: Icon, label, value, detail, tone }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        {label}
      </div>
      <div className={cn('mt-2 text-2xl font-bold tracking-tight', tone)}>{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}

export function Panel({ icon: Icon, title, children, action, className }) {
  return (
    <section className={cn('overflow-hidden rounded-xl border bg-card shadow-sm', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          {Icon ? <Icon className="h-4 w-4 text-muted-foreground" /> : null}
          <h2 className="text-base font-semibold">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function ProgressBar({ value, tone = 'bg-primary' }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-muted">
      <span className={cn('block h-full rounded-full', tone)} style={{ width: `${value}%` }} />
    </span>
  );
}

export function LensSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="h-3 w-24 animate-pulse rounded bg-muted" />
            <div className="mt-3 h-6 w-16 animate-pulse rounded bg-muted" />
            <div className="mt-2 h-3 w-20 animate-pulse rounded bg-muted/70" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="border-b px-4 py-3">
          <div className="h-4 w-40 animate-pulse rounded bg-muted" />
        </div>
        <div className="divide-y">
          {Array.from({ length: rows }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-3">
              <div className="h-3 flex-1 animate-pulse rounded bg-muted" />
              <div className="h-3 w-16 animate-pulse rounded bg-muted/70" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LensEmpty({ icon: Icon = TestTube2, title = 'No runs yet', hint }) {
  return (
    <Panel icon={Icon} title={title}>
      <div className="flex flex-col items-center gap-3 p-10 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-muted text-muted-foreground">
          <Icon className="h-6 w-6" />
        </span>
        <div className="text-sm text-muted-foreground">
          {hint || 'No runs yet — start a run or pick a recent run to populate this lens.'}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" onClick={requestStartRun}>
            <Play className="h-4 w-4" />
            Start a run
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/pulse/runs">Pick a recent run</Link>
          </Button>
        </div>
      </div>
    </Panel>
  );
}
