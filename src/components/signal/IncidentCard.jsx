import { Link } from 'react-router-dom';
import { Ticket } from 'lucide-react';

import { cn } from '@/lib/utils';
import { ago } from '@/lib/signal/format';
import { SeverityBadge, StateBadge, SourceChip } from '@/components/signal/atoms';
import { CodeVerdictBadge } from '@/components/signal/codeReceipts';

const HUMAN_SOURCES = new Set(['api', 'jira', 'manual', 'slack', 'teams', 'ui', 'user']);
const SYSTEM_SOURCES = new Set([
  'alertmanager',
  'canvas',
  'cloudtrail',
  'cloudwatch',
  'datadog',
  'eks',
  'eventbridge',
  'eventexplorer',
  'fluentbit',
  'go-mcp',
  'gomcp',
  'grafana',
  'jenkins',
  'kubernetes',
  'loki',
  'prometheus',
  'pulse',
  'tempo',
]);

const PROVENANCE = {
  synthetic: {
    label: 'Synthetic test',
    detail: 'not live incident data',
    className: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  },
  manual: {
    label: 'Manual declaration',
    detail: 'human-reported; telemetry not verified',
    className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  system: {
    label: 'Telemetry / system',
    detail: 'detected from an operational source',
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  mixed: {
    label: 'Manual + telemetry',
    detail: 'human declaration with system signals',
    className: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  },
  unknown: {
    label: 'Provenance unknown',
    detail: 'origin could not be verified',
    className: 'border-border bg-muted text-muted-foreground',
  },
  legacy: {
    label: 'Legacy record',
    detail: 'provenance unverified; inspect event identity',
    className: 'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300',
  },
};

function sourceKey(source) {
  const value =
    typeof source === 'string' ? source : source?.key || source?.source || source?.name || '';
  return String(value).trim().toLowerCase();
}

function isLegacyUnverifiedIncident(incident) {
  const events = Array.isArray(incident.events) ? incident.events : [];
  return (
    incident.jira?.simulated === true &&
    events.length > 0 &&
    events.every((event) => !event?.fingerprint && !event?.external_id)
  );
}

function incidentProvenance(incident, sources) {
  if (String(incident.data_origin || '').toLowerCase() === 'synthetic') {
    return PROVENANCE.synthetic;
  }
  if (isLegacyUnverifiedIncident(incident)) return PROVENANCE.legacy;

  const sourceKeys = sources.map(sourceKey).filter(Boolean);
  const hasDeclaredOrigin = Boolean(incident.origin);
  const hasHumanSource = sourceKeys.some((source) => HUMAN_SOURCES.has(source));
  const hasSystemSource = sourceKeys.some((source) => SYSTEM_SOURCES.has(source));
  const isManual = hasDeclaredOrigin || hasHumanSource;

  if (isManual && hasSystemSource) return PROVENANCE.mixed;
  if (isManual) return PROVENANCE.manual;
  if (hasSystemSource) return PROVENANCE.system;
  return PROVENANCE.unknown;
}

// IncidentCard — one incident on the board. Mirrors the prototype's `.icard`:
// severity + state + id header, title + service, the involved-source chips, an
// events/suppressed/age meta row, and a Jira + RCA-confidence footer. The whole
// card links to the incident detail route.
export default function IncidentCard({ incident }) {
  const rca = incident.rca;
  const sources = Array.isArray(incident.sources) ? incident.sources : [];
  const provenance = incidentProvenance(incident, sources);
  return (
    <Link
      to={`/signal/incidents/${incident.id}`}
      className="block rounded-xl border border-border bg-card p-3 shadow-sm transition-colors hover:border-ring/50 hover:bg-accent/40"
    >
      <div className="flex items-center gap-2">
        <SeverityBadge severity={incident.severity} />
        <StateBadge state={incident.state} reopenCount={incident.reopen_count} />
        <span className="ml-auto font-mono text-[10px] text-muted-foreground">{incident.id}</span>
      </div>

      <div className="mt-2 line-clamp-2 text-sm font-semibold text-foreground">
        {incident.title}
      </div>
      <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{incident.service}</div>

      <div
        aria-label={`Incident provenance: ${provenance.label}`}
        className={cn(
          'mt-2 rounded-md border px-2 py-1.5 text-[10px] leading-tight',
          provenance.className
        )}
      >
        <span className="font-bold uppercase tracking-wide">{provenance.label}</span>
        <span className="ml-1.5 opacity-90">· {provenance.detail}</span>
      </div>

      {sources.length ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {sources.map((source) => (
            <SourceChip key={sourceKey(source)} source={sourceKey(source)} />
          ))}
        </div>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] text-muted-foreground">
        <span>
          <b className="text-foreground">{incident.event_count ?? 0}</b> events
        </span>
        <span>·</span>
        <span>
          <b className="text-foreground">{incident.suppressed_count ?? 0}</b> suppressed
        </span>
        <span>·</span>
        <span>{ago(incident.opened_at)}</span>
      </div>

      {incident.jira || rca ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {incident.jira ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              <Ticket className="h-3 w-3" />
              {incident.jira.key}
              {incident.jira.simulated ? ' · sim' : ''}
            </span>
          ) : null}
          {rca ? (
            <span
              className={cn(
                'text-[10px] font-bold',
                rca.pending
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              )}
            >
              RCA {rca.confidence ?? 0}%{rca.pending ? ' · pending' : ''}
            </span>
          ) : null}
          {/* Renders only when the list payload carries the Atlas verdict —
              absent field → no badge, never an "unknown" placeholder. */}
          <CodeVerdictBadge compact verdict={rca?.code_verdict} />
        </div>
      ) : null}
    </Link>
  );
}
