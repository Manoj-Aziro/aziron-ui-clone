import {
  Box,
  Container,
  FileText,
  Flame,
  Footprints,
  Gauge,
  Hammer,
  Monitor,
  MousePointerClick,
  Radar,
  Route,
  Slack,
  Terminal,
  Ticket,
  Users,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { ago } from '@/lib/signal/format';

// SourceHealth renders configured sources, including sources that have never
// delivered data. Explicit backend states win; legacy snapshots are classified
// from last-seen + expected cadence and are never blindly labelled receiving.

const SOURCE_META = {
  cloudwatch: { name: 'CloudWatch', icon: Gauge },
  cloudtrail: { name: 'CloudTrail', icon: Footprints },
  prometheus: { name: 'Prometheus', icon: Flame },
  grafana: { name: 'Grafana', icon: Monitor },
  fluentbit: { name: 'FluentBit', icon: FileText },
  eks: { name: 'EKS', icon: Container },
  eventbridge: { name: 'EventBridge', icon: Route },
  jenkins: { name: 'Jenkins', icon: Hammer },
  eventexplorer: { name: 'Event Explorer', icon: Radar },
  slack: { name: 'Slack', icon: Slack },
  teams: { name: 'Teams', icon: Users },
  jira: { name: 'Jira', icon: Ticket },
  api: { name: 'API', icon: Terminal },
  ui: { name: 'UI', icon: MousePointerClick },
};

function sourceMeta(key) {
  return SOURCE_META[key] || { name: key, icon: Box };
}

const STATUS_META = {
  receiving: { label: 'receiving', className: 'text-success' },
  idle: { label: 'idle', className: 'text-amber-600 dark:text-amber-400' },
  stale: { label: 'stale', className: 'text-destructive' },
  rejecting: { label: 'rejecting', className: 'text-destructive' },
  degraded: { label: 'degraded', className: 'text-amber-600 dark:text-amber-400' },
  never_seen: { label: 'never seen', className: 'text-muted-foreground' },
  unconfigured: { label: 'unconfigured', className: 'text-muted-foreground' },
  disabled: { label: 'disabled', className: 'text-muted-foreground' },
};

function normalizedStatus(value) {
  if (value?.enabled === false) return 'disabled';
  if (value?.configured === false) return 'unconfigured';
  const explicit = String(value?.status || value?.state || '')
    .trim()
    .toLowerCase()
    .replaceAll('-', '_');
  if (explicit === 'healthy') return 'receiving';
  if (STATUS_META[explicit]) return explicit;

  const lastSeen =
    value?.last_accepted || value?.last_success_at || value?.last_accepted_at || value?.last_seen;
  if (!lastSeen) return 'never_seen';
  const seenAt = new Date(lastSeen).getTime();
  if (!Number.isFinite(seenAt)) return 'degraded';
  const cadenceSeconds = Number(
    value?.expected_cadence_sec ||
      value?.expected_cadence_seconds ||
      value?.cadence_seconds ||
      value?.stale_after_seconds ||
      300
  );
  const ageSeconds = Math.max(0, (Date.now() - seenAt) / 1000);
  if (ageSeconds <= cadenceSeconds) return 'receiving';
  if (ageSeconds <= cadenceSeconds * 3) return 'idle';
  return 'stale';
}

function sourceEntries(sources) {
  if (Array.isArray(sources)) {
    return sources.map((source) => [source.key || source.source || source.name, source]);
  }
  return Object.entries(sources || {});
}

export default function SourceHealth({ sources }) {
  const entries = sourceEntries(sources).filter(([key]) => Boolean(key));

  if (!entries.length) {
    return (
      <div className="px-4 py-6 text-sm text-muted-foreground">
        No telemetry sources are registered for this environment.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {entries.map(([key, value]) => {
        const meta = sourceMeta(key);
        const Icon = meta.icon;
        const status = normalizedStatus(value);
        const statusMeta = STATUS_META[status];
        const lastSeen =
          value.last_accepted || value.last_success_at || value.last_accepted_at || value.last_seen;
        const count = value.accepted ?? value.accepted_count ?? value.count ?? value.events ?? 0;
        const rejected =
          value.rejected ?? value.rejected_count ?? value.reject_count ?? value.rejections ?? 0;
        return (
          <li key={key} className="flex items-center gap-3 px-4 py-3">
            <span
              className={cn(
                'grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground'
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium text-foreground">{meta.name}</div>
              <div className="font-mono text-[10.5px] text-muted-foreground">
                {count} accepted
                {rejected ? ` · ${rejected} rejected` : ''}
                {lastSeen ? ` · last ${ago(lastSeen)}` : ' · no successful delivery'}
              </div>
            </div>
            <span className={cn('text-[10.5px] font-semibold', statusMeta.className)}>
              {statusMeta.label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
