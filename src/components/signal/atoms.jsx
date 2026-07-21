import { cn } from '@/lib/utils';
import { sevToP } from '@/lib/signal/format';

// ─────────────────────────────────────────────────────────────────────────────
// Signal shared atoms — the ONE shared atoms file for the Signal module. Every
// other Signal page/component imports SeverityBadge / StateBadge / SourceChip
// from here (do not recreate them elsewhere). Reimplemented from the working
// prototype's `.sev` / `.st` / `.src` chips (aziron-signal/web/index.html), using
// the same Tailwind color-scale badge convention as Pulse's atoms so both dark
// and light themes render correctly.
// ─────────────────────────────────────────────────────────────────────────────

// Per-severity tones. Incidents carry P1–P4; raw event severities
// (critical/error/warning/info) are normalized to a P-code via sevToP.
const SEVERITY_TONE = {
  P1: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  P2: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
  P3: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  P4: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
};

// Incident lifecycle states → tones. Matches the prototype's `.st.*` colors.
const STATE_TONE = {
  FORMING:
    'bg-violet-100 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
  OPEN: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  QUIET:
    'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  RESOLVED:
    'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
};

// Source registry (brand color + display name), mirroring the prototype's SRC map.
// The brand colors are not part of the theme palette, so the dot uses an inline
// style — the chip frame uses semantic tokens.
export const SIGNAL_SOURCES = {
  cloudwatch: { name: 'CloudWatch', color: '#FF9900' },
  cloudtrail: { name: 'CloudTrail', color: '#B45309' },
  prometheus: { name: 'Prometheus', color: '#E6522C' },
  grafana: { name: 'Grafana', color: '#F46800' },
  fluentbit: { name: 'FluentBit', color: '#49BDA5' },
  eks: { name: 'EKS', color: '#326CE5' },
  eventbridge: { name: 'EventBridge', color: '#FF4F8B' },
  jenkins: { name: 'Jenkins', color: '#D33833' },
  eventexplorer: { name: 'Event Explorer', color: '#3B5BDB' },
  slack: { name: 'Slack', color: '#611F69' },
  teams: { name: 'Teams', color: '#5B5FC7' },
  jira: { name: 'Jira', color: '#0052CC' },
  api: { name: 'API', color: '#475569' },
  ui: { name: 'UI', color: '#475569' },
};

export function sourceMeta(key) {
  return SIGNAL_SOURCES[key] || { name: key || 'unknown', color: '#94A3B8' };
}

// Atlas receipt chip — violet marks a claim sourced from the Atlas code graph
// (advisory, never a decision input). One definition; SignalIncidentDetail and
// IncidentStory previously carried duplicate copies of this class string.
export const atlasChipClass =
  'inline-flex items-center gap-1 rounded border border-violet-400/50 px-1.5 py-0.5 font-mono text-[9px] tracking-wide text-violet-600 dark:text-violet-300';

export function AtlasChip({ children, title, className }) {
  return (
    <span title={title} className={cn(atlasChipClass, className)}>
      {children}
    </span>
  );
}

// Severity badge (P1–P4). Accepts either a P-code or a raw severity word.
export function SeverityBadge({ severity, className }) {
  const p = /^P[1-4]$/i.test(String(severity || ''))
    ? String(severity).toUpperCase()
    : sevToP(severity);
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        SEVERITY_TONE[p] || SEVERITY_TONE.P4,
        className
      )}
    >
      {p}
    </span>
  );
}

// Incident state badge (FORMING / OPEN / QUIET / RESOLVED).
export function StateBadge({ state, reopenCount = 0, className }) {
  const value = String(state || '').toUpperCase();
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        STATE_TONE[value] || STATE_TONE.OPEN,
        className
      )}
    >
      {value || '—'}
      {reopenCount ? ` · ×${reopenCount + 1}` : ''}
    </span>
  );
}

// Source chip — a colored brand dot + the source display name.
export function SourceChip({ source, className }) {
  const meta = sourceMeta(source);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground',
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />
      {meta.name}
    </span>
  );
}

export default {
  SeverityBadge,
  StateBadge,
  SourceChip,
  AtlasChip,
  atlasChipClass,
  sourceMeta,
  SIGNAL_SOURCES,
};
