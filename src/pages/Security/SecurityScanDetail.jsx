import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bug,
  Code2,
  Download,
  Filter,
  FilterX,
  Flame,
  GitBranch,
  GitCommitHorizontal,
  Globe,
  KeyRound,
  Loader2,
  Package,
  Play,
  Radar,
  RefreshCcw,
  ServerCog,
  ShieldAlert,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';

import { Button } from '@/components/ui/button';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/paginate';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Chip, EmptyState, IconChip, LiveDot, StatusPill } from '@/components/pulse/atoms';
import { pulseApi, securityScanEventsUrl } from '@/services/pulseApiService';
import { useSSE } from '@/hooks/useSSE';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/pulse/format';
import { mergeTimelineEvents } from '@/lib/pulseTimeline';
import SecurityFixDrawer from '@/pages/Security/components/SecurityFixDrawer';
import SecurityScanTimeline from '@/pages/Security/components/SecurityScanTimeline';
import {
  LoadError,
  ScoreRing,
  SeverityDistribution,
  StatBlock,
  SEVERITY_BAR_CLASSES,
  totalSeverityCount,
} from '@/pages/Security/components/securityVisuals';
import {
  useCancelSecurityScan,
  useFixSecurityFindings,
  useSecurityFindings,
  useSecurityScan,
  useUpdateSecurityFinding,
} from '@/pages/Security/hooks/useSecurity';
import {
  BUG_TYPE_DEFINITIONS,
  classifySecurityFinding,
  cleanSecurityPath,
  formatSecurityLocation,
  getBugTypeRollups,
  getSecurityScore,
  SECURITY_SEVERITIES,
} from '@/pages/Security/securityMetrics';
import {
  ACTIVE_SCAN_STATUSES,
  eventsFromSseFrame,
  formatPhaseDuration,
  scanElapsedMs,
  securityHeroState,
} from '@/pages/Security/securityTimeline';

const SEVERITY_TONE = {
  critical:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300',
  high: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300',
  medium:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  low: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-300',
  info: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-300',
};

const FILTERS = [
  { value: 'new', label: 'New' },
  { value: 'all', label: 'All' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'fixed', label: 'Fixed' },
];

// Bug-type tags use a COOL palette (purple/blue/teal) deliberately distinct from the warm
// severity scale (red/orange/amber), so the two tag families never read as one another.
const BUG_TYPE_TAG_TONES = {
  secret_exposure:
    'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-700 dark:border-fuchsia-500/40 dark:bg-fuchsia-500/15 dark:text-fuchsia-300',
  dependency_vulnerability:
    'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-300',
  infrastructure_misconfiguration:
    'border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-500/40 dark:bg-cyan-500/15 dark:text-cyan-300',
  code_security:
    'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300',
  runtime_exposure:
    'border-teal-300 bg-teal-50 text-teal-700 dark:border-teal-500/40 dark:bg-teal-500/15 dark:text-teal-300',
  other:
    'border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-500/40 dark:bg-zinc-500/15 dark:text-zinc-300',
};

const bugTypeTone = (key) => BUG_TYPE_TAG_TONES[key] || BUG_TYPE_TAG_TONES.other;

// Solid dots for the bug-type dropdown, matching the cool tag palette.
const BUG_TYPE_DOT_CLASSES = {
  secret_exposure: 'bg-fuchsia-500',
  dependency_vulnerability: 'bg-violet-500',
  infrastructure_misconfiguration: 'bg-cyan-500',
  code_security: 'bg-indigo-500',
  runtime_exposure: 'bg-teal-500',
  other: 'bg-zinc-400',
};

const SEVERITY_FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  ...SECURITY_SEVERITIES.map((severity) => ({
    value: severity,
    label: severity[0].toUpperCase() + severity.slice(1),
    dotClass: SEVERITY_BAR_CLASSES[severity],
  })),
];

const BUG_TYPE_FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  ...BUG_TYPE_DEFINITIONS.map((type) => ({
    value: type.key,
    label: type.label,
    dotClass: BUG_TYPE_DOT_CLASSES[type.key],
  })),
];

// Compact labeled dropdown for the defects toolbar ("Severity: ● Critical ▾"). tone="primary"
// paints the trigger with the primary button color — used by the State switch, the table's main
// scope. Other filters highlight themselves (primary border + tint) whenever they're narrowing,
// so an active filter is never invisible. Options can carry a color dot.
function FilterSelect({ label, value, options, onChange, tone }) {
  const current = options.find((option) => option.value === value);
  const primary = tone === 'primary';
  const narrowing = !primary && value !== 'all';
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className={cn(
          'h-8 w-auto min-w-[132px] gap-1.5 px-2.5 transition',
          primary &&
            'border-primary bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 [&_svg]:text-primary-foreground',
          narrowing && 'border-primary/60 bg-primary/5'
        )}
        showChevron
      >
        <span className="flex items-center gap-1.5 text-xs">
          <span className={cn('text-muted-foreground', primary && 'text-primary-foreground/75')}>
            {label}
          </span>
          {current?.dotClass ? (
            <span className={cn('h-2 w-2 shrink-0 rounded-full', current.dotClass)} />
          ) : null}
          <span className="font-semibold">{current?.label ?? 'All'}</span>
        </span>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            <span className="flex items-center gap-2">
              {option.dotClass ? (
                <span className={cn('h-2 w-2 shrink-0 rounded-full', option.dotClass)} />
              ) : null}
              {option.label}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// Client-side page size for the defects table. The findings request already returns the whole
// filtered set in one call (limit 250) because the bug-type rollups, hotspots, and AI stats
// need every finding — so paging is purely presentational and stays on the client.
const DEFECTS_PAGE_SIZE = 10;

function DefectsPagination({ currentPage, totalPages, totalItems, onPageChange }) {
  if (totalPages <= 1) return null;
  const rangeStart = (currentPage - 1) * DEFECTS_PAGE_SIZE + 1;
  const rangeEnd = Math.min(totalItems, currentPage * DEFECTS_PAGE_SIZE);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5">
      <p className="text-[11px] tabular-nums text-muted-foreground">
        {rangeStart}–{rangeEnd} of {totalItems} defects
      </p>
      <Pagination className="mx-0 w-auto">
        <PaginationContent className="gap-0.5">
          <PaginationItem>
            <PaginationPrevious
              onClick={(event) => {
                event.preventDefault();
                onPageChange(Math.max(1, currentPage - 1));
              }}
              className={cn(
                'h-7 cursor-pointer text-xs',
                currentPage === 1 && 'pointer-events-none opacity-40'
              )}
              aria-disabled={currentPage === 1}
              text="Prev"
            />
          </PaginationItem>
          {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
            <PaginationItem key={page}>
              <PaginationLink
                isActive={page === currentPage}
                onClick={(event) => {
                  event.preventDefault();
                  onPageChange(page);
                }}
                className="h-7 w-7 cursor-pointer text-xs"
              >
                {page}
              </PaginationLink>
            </PaginationItem>
          ))}
          <PaginationItem>
            <PaginationNext
              onClick={(event) => {
                event.preventDefault();
                onPageChange(Math.min(totalPages, currentPage + 1));
              }}
              className={cn(
                'h-7 cursor-pointer text-xs',
                currentPage === totalPages && 'pointer-events-none opacity-40'
              )}
              aria-disabled={currentPage === totalPages}
              text="Next"
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}

function useLiveNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

function scanDownloadName(scan, suffix) {
  const repo = String(scan?.repo_full_name || 'security-scan').replace(/[^\w.-]+/g, '-');
  return `${repo}-${scan?.id || 'scan'}.${suffix}`;
}

function downloadJSON(payload, filename, type = 'application/json') {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function shortCommit(value) {
  const commit = String(value || '').trim();
  return commit ? commit.slice(0, 12) : '';
}

function SecuritySeverity({ value }) {
  const severity = String(value || 'info').toLowerCase();
  return (
    <span
      className={cn(
        'rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        SEVERITY_TONE[severity] || SEVERITY_TONE.info
      )}
    >
      {severity}
    </span>
  );
}

// Compact score card for the live rail: risk-colored accent bar, donut, and the risk tier —
// the ring and the accent both take the tier color so the card reads at a glance.
function ScoreRingCard({ counts }) {
  const score = getSecurityScore(counts);
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className={cn('h-1 w-full', score.barClass)} />
      <div className="flex items-center gap-4 p-4">
        <ScoreRing score={score} size="sm" />
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Security score
          </div>
          <div className={cn('mt-0.5 text-base font-semibold', score.valueClass)}>
            {score.label}
          </div>
          <p className="mt-1 line-clamp-3 text-xs leading-4 text-muted-foreground">
            {score.helper}
          </p>
        </div>
      </div>
    </div>
  );
}

// Posture hero for a finished scan — same visual grammar as the overview's fleet band: score
// ring, the numbers that matter for THIS run, and the severity distribution.
function ScanPostureBand({ scan, counts, aiStats }) {
  const score = getSecurityScore(counts);
  const openTotal = totalSeverityCount(counts);
  const criticalHigh = totalSeverityCount(counts, ['critical', 'high']);
  const newTotal = totalSeverityCount(scan.new_counts || {});
  const durationMs = scanElapsedMs(scan);
  const finishedAgo = relativeTime(scan.finished_at);

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="grid grid-cols-1 divide-y lg:grid-cols-[320px_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
        <div className="flex items-center gap-5 px-6 py-5">
          <ScoreRing score={score} />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Security score
            </div>
            <div className="mt-1 text-lg font-semibold">{score.label}</div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{score.helper}</p>
          </div>
        </div>
        <div className="px-6 py-5">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
            <StatBlock
              label="Open defects"
              value={openTotal}
              helper={`${criticalHigh} critical/high`}
              tone={openTotal ? 'text-red-600 dark:text-red-300' : 'text-emerald-600'}
            />
            <StatBlock
              label="New vs baseline"
              value={newTotal}
              helper={`${Math.max(0, openTotal - newTotal)} pre-existing`}
              tone={newTotal ? 'text-orange-600 dark:text-orange-300' : 'text-foreground'}
            />
            <StatBlock
              label="Duration"
              value={
                <span className="text-base leading-8">
                  {formatPhaseDuration(durationMs) || '—'}
                </span>
              }
              helper={finishedAgo ? `finished ${finishedAgo}` : 'not finished'}
            />
            <StatBlock
              label="AI review"
              value={aiStats.reviewed}
              helper={
                aiStats.likelyFp
                  ? `${aiStats.likelyFp} likely false ${aiStats.likelyFp === 1 ? 'positive' : 'positives'}`
                  : 'no likely false positives'
              }
            />
          </div>
          <div className="mt-5 border-t pt-4">
            <SeverityDistribution counts={counts} label="Findings by severity" />
          </div>
        </div>
      </div>
    </section>
  );
}

// AI-written recap of the run, promoted from a footnote at the page bottom to a first-class
// insight card next to the hotspots.
function AiSummaryCard({ summary }) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex items-center gap-2.5 border-b px-4 py-3">
        <IconChip
          icon={Sparkles}
          size="h-7 w-7"
          className="border border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-300"
        />
        <h2 className="text-sm font-semibold">AI summary</h2>
      </div>
      <p className="px-4 py-3.5 text-sm leading-6 text-muted-foreground">
        {summary || 'Summary will appear when the scan finishes.'}
      </p>
    </section>
  );
}

const FILTER_NOUN = {
  new: 'new findings',
  all: 'all findings',
  dismissed: 'dismissed findings',
  fixed: 'fixed findings',
};

const SEVERITY_ORDER = Object.fromEntries(
  SECURITY_SEVERITIES.map((severity, index) => [severity, index])
);

// Files with the most findings in the current defect view — where remediation effort lands
// first. Grouped by cleaned path (package name / repository level as fallbacks).
function HotspotsPanel({ findings, filter }) {
  const hotspots = useMemo(() => {
    const byLocation = new Map();
    for (const finding of findings) {
      const location =
        cleanSecurityPath(finding.file_path) ||
        String(finding.package_name || '').trim() ||
        'Repository level';
      const entry = byLocation.get(location) || { location, count: 0, worst: 'info' };
      entry.count += 1;
      const severity = String(finding.severity || 'info').toLowerCase();
      if ((SEVERITY_ORDER[severity] ?? 4) < (SEVERITY_ORDER[entry.worst] ?? 4)) {
        entry.worst = severity;
      }
      byLocation.set(location, entry);
    }
    return [...byLocation.values()]
      .sort(
        (a, b) =>
          b.count - a.count || (SEVERITY_ORDER[a.worst] ?? 4) - (SEVERITY_ORDER[b.worst] ?? 4)
      )
      .slice(0, 5);
  }, [findings]);
  const maxCount = hotspots[0]?.count || 1;

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex items-center gap-2.5 border-b px-4 py-3">
        <IconChip
          icon={Flame}
          size="h-7 w-7"
          className="border border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-300"
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Hotspots</h2>
          <p className="text-xs text-muted-foreground">
            files with the most {FILTER_NOUN[filter] || 'findings'}
          </p>
        </div>
      </div>
      {hotspots.length ? (
        <ul className="divide-y">
          {hotspots.map((spot) => (
            <li key={spot.location} className="flex items-center gap-3 px-4 py-2.5">
              <span
                title={`worst severity: ${spot.worst}`}
                className={cn(
                  'h-2 w-2 shrink-0 rounded-full',
                  SEVERITY_BAR_CLASSES[spot.worst] || SEVERITY_BAR_CLASSES.info
                )}
              />
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{spot.location}</span>
              <span className="hidden w-20 sm:block">
                <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className={cn(
                      'block h-full rounded-full',
                      SEVERITY_BAR_CLASSES[spot.worst] || SEVERITY_BAR_CLASSES.info
                    )}
                    style={{ width: `${Math.max(8, (spot.count / maxCount) * 100)}%` }}
                  />
                </span>
              </span>
              <span className="w-6 shrink-0 text-right text-xs font-semibold tabular-nums">
                {spot.count}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Flame} title="No findings in this view" className="py-8">
          Switch the defect filter to see where findings concentrate.
        </EmptyState>
      )}
    </section>
  );
}

function BugTypePill({ type }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        bugTypeTone(type.key)
      )}
    >
      {type.shortLabel}
    </span>
  );
}

// One recognizable icon per bug type; the chip is tinted with the type's own tone so the row
// of cards reads as a colorful legend of what kinds of risk this scan surfaced.
const BUG_TYPE_ICONS = {
  secret_exposure: KeyRound,
  dependency_vulnerability: Package,
  infrastructure_misconfiguration: ServerCog,
  code_security: Code2,
  runtime_exposure: Globe,
  other: Bug,
};

// Informational rollup of what kinds of risk the scan surfaced — deliberately NOT wired to the
// defects table (the table has its own bug-type dropdown), so browsing the cards never
// silently changes the list below.
function BugTypeBreakdown({ rollups }) {
  const total = rollups.reduce((sum, type) => sum + type.count, 0);
  // Severity bars grow from zero shortly after mount so the width transition animates. A
  // timeout (not requestAnimationFrame) so the bars still fill when the tab starts hidden —
  // rAF never fires in hidden documents and would leave the bars empty until a repaint.
  const [barsReady, setBarsReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setBarsReady(true), 50);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center gap-2.5 border-b px-4 py-3">
        <IconChip
          icon={Bug}
          size="h-7 w-7"
          className="border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Bug-wise breakdown</h2>
          <p className="text-xs text-muted-foreground">
            Defects are grouped by what needs to be fixed, not by scanner.
          </p>
        </div>
        <span className="rounded-full border bg-background px-2 py-0.5 text-xs font-semibold tabular-nums">
          {total} defects
        </span>
      </div>
      <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-5">
        {rollups.map((type, index) => {
          const TypeIcon = BUG_TYPE_ICONS[type.key] || Bug;
          return (
            <div
              key={type.key}
              // Staggered entrance (fade + rise), lift on hover, and a light sheen sweeping
              // across the icon tile — the same sheen the Flow cards use.
              className={cn(
                'group animate-in fade-in slide-in-from-bottom-2 fill-mode-both rounded-xl border bg-background p-3 text-left duration-500 transition hover:-translate-y-0.5 hover:shadow-md',
                type.count === 0 && 'opacity-60'
              )}
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="relative overflow-hidden rounded-lg">
                  <IconChip
                    icon={TypeIcon}
                    size="h-8 w-8"
                    className={cn('border', bugTypeTone(type.key))}
                  />
                  <span className="pointer-events-none absolute inset-0 -skew-x-12 bg-gradient-to-r from-transparent via-white/50 to-transparent opacity-0 group-hover:animate-flow-tile-sheen dark:via-white/20" />
                </span>
                <span className="text-2xl font-semibold tabular-nums">{type.count}</span>
              </div>
              <div className="mt-2 text-sm font-semibold">{type.label}</div>
              <p className="mt-0.5 line-clamp-2 text-xs leading-4 text-muted-foreground">
                {type.description}
              </p>
              <div className="mt-2.5 flex h-1.5 gap-px overflow-hidden rounded-full bg-muted">
                {type.count > 0
                  ? SECURITY_SEVERITIES.map((severity) => {
                      const count = type.severityCounts[severity];
                      if (!count) return null;
                      return (
                        <span
                          key={severity}
                          title={`${severity}: ${count}`}
                          className={cn(
                            'transition-[width] duration-700 ease-out',
                            SEVERITY_BAR_CLASSES[severity]
                          )}
                          style={{
                            width: barsReady
                              ? `${Math.max(4, (count / type.count) * 100)}%`
                              : '0%',
                            transitionDelay: `${150 + index * 70}ms`,
                          }}
                        />
                      );
                    })
                  : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function FindingDrawer({ finding, onClose, onTriage, onFix, busy }) {
  if (!finding) return null;
  const bugType = classifySecurityFinding(finding);
  const isSecret = bugType.key === 'secret_exposure';
  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-xl flex-col border-l bg-background shadow-xl">
      <div className="flex items-start gap-3 border-b px-5 py-4">
        <ShieldAlert className="mt-0.5 h-5 w-5 text-primary" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SecuritySeverity value={finding.severity} />
            <BugTypePill type={bugType} />
          </div>
          <h2 className="mt-2 text-lg font-semibold leading-6">{finding.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatSecurityLocation(finding, 'No file')}
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <XCircle className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </Button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {finding.description ? (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Description
            </h3>
            <p className="mt-2 text-sm leading-6">{finding.description}</p>
          </section>
        ) : null}
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Evidence
          </h3>
          {isSecret ? (
            <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
              Secret value redacted before persistence.
            </div>
          ) : finding.snippet ? (
            <pre className="mt-2 max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 text-xs">
              {finding.snippet}
            </pre>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No snippet available.</p>
          )}
        </section>
        <section className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border bg-card p-3">
            <div className="text-xs text-muted-foreground">CWE</div>
            <div className="mt-1 font-medium">{finding.cwe || 'Unmapped'}</div>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <div className="text-xs text-muted-foreground">CVE</div>
            <div className="mt-1 font-medium">{finding.cve || 'n/a'}</div>
          </div>
        </section>
        {finding.llm_rationale || finding.fix_suggestion ? (
          <section className="rounded-lg border bg-card p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              AI triage
            </h3>
            <p className="mt-2 text-sm leading-6">{finding.llm_rationale || 'No rationale yet.'}</p>
            {finding.fix_suggestion ? (
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {finding.fix_suggestion}
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2 border-t px-5 py-4">
        <Button onClick={() => onFix(finding)} disabled={busy} className="gap-1.5">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wrench className="h-4 w-4" />}
          Fix
        </Button>
        <Button
          variant="outline"
          onClick={() => onTriage(finding, 'accepted_risk')}
          disabled={busy}
        >
          Accept risk
        </Button>
        <Button variant="outline" onClick={() => onTriage(finding, 'dismissed')} disabled={busy}>
          Dismiss
        </Button>
        <Button variant="ghost" onClick={() => onTriage(finding, 'open')} disabled={busy}>
          Reopen
        </Button>
      </div>
    </aside>
  );
}

// Full-width live band under the header while a scan runs: animated radar tile, the current
// phase headline (from the event feed), the latest event line, and a ticking elapsed clock.

// Right rail while a scan runs: score plus severity counters that tick up as scanners report.
// Live findings rail: the SAME stacked severity distribution the finished posture band uses,
// so severity counts read identically whether the scan is running or done. The new-vs-baseline
// note appears as soon as the backend reports a delta.
function LiveFindingsRail({ scan, counts }) {
  const newTotal = totalSeverityCount(scan?.new_counts || {});
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex items-center gap-2.5 border-b px-4 py-3">
        <IconChip
          icon={ShieldAlert}
          size="h-7 w-7"
          className="border border-sky-400/40 bg-sky-500/10 text-sky-600 dark:text-sky-300"
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Findings so far</h2>
          <p className="text-xs text-muted-foreground">updates live as scanners report</p>
        </div>
      </div>
      <div className="p-4">
        <SeverityDistribution counts={counts} label="Findings by severity" />
        {newTotal > 0 ? (
          <p className="mt-3 rounded-md border border-orange-500/40 bg-orange-500/10 px-3 py-2 text-xs font-medium text-orange-700 dark:text-orange-300">
            {newTotal} new vs the previous baseline so far
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default function SecurityScanDetail() {
  const { scanId } = useParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('new');
  const [bugTypeFilter, setBugTypeFilter] = useState('all');
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [fixRun, setFixRun] = useState(null);
  const [eventsUrl, setEventsUrl] = useState('');
  const [liveEvents, setLiveEvents] = useState([]);

  const scanQuery = useSecurityScan(scanId, {
    // Tighten polling while the scan runs so status flips (running → completed) land fast.
    refetchInterval: (query) =>
      ACTIVE_SCAN_STATUSES.has(String(query.state.data?.status || '').toLowerCase())
        ? 5 * 1000
        : 30 * 1000,
  });
  const scan = scanQuery.data;
  const activeScan = ACTIVE_SCAN_STATUSES.has(String(scan?.status || '').toLowerCase());
  const now = useLiveNow(activeScan);

  const params = useMemo(() => {
    if (filter === 'new') return { baseline_status: 'new', limit: 250 };
    if (filter === 'dismissed') return { triage_state: 'dismissed', limit: 250 };
    if (filter === 'fixed') return { baseline_status: 'fixed', limit: 250 };
    return { limit: 250 };
  }, [filter]);
  const cancelScan = useCancelSecurityScan();
  const updateFinding = useUpdateSecurityFinding();
  const fixFindings = useFixSecurityFindings();
  const findingsQuery = useSecurityFindings(scan ? scanId : '', params, {
    staleTime: activeScan ? 2 * 1000 : 15 * 1000,
    refetchInterval: activeScan ? 5 * 1000 : 30 * 1000,
  });
  const findings = useMemo(
    () => (Array.isArray(findingsQuery.data) ? findingsQuery.data : []),
    [findingsQuery.data]
  );
  const bugTypeRollups = useMemo(() => getBugTypeRollups(findings), [findings]);
  const [severityFilter, setSeverityFilter] = useState('all');
  const [reviewFilter, setReviewFilter] = useState('all');
  const visibleFindings = useMemo(
    () =>
      findings.filter((finding) => {
        if (bugTypeFilter !== 'all' && classifySecurityFinding(finding).key !== bugTypeFilter) {
          return false;
        }
        if (
          severityFilter !== 'all' &&
          String(finding.severity || 'info').toLowerCase() !== severityFilter
        ) {
          return false;
        }
        if (reviewFilter !== 'all') {
          const verdict = String(finding.llm_verdict || '');
          if (reviewFilter === 'pending' ? verdict : verdict !== reviewFilter) return false;
        }
        return true;
      }),
    [findings, bugTypeFilter, severityFilter, reviewFilter]
  );
  // Review options come from the data (verdict vocabulary varies by backend model version).
  const reviewOptions = useMemo(() => {
    const verdicts = [...new Set(findings.map((finding) => finding.llm_verdict).filter(Boolean))];
    return [
      { value: 'all', label: 'All' },
      { value: 'pending', label: 'Pending' },
      ...verdicts.map((verdict) => ({ value: verdict, label: verdict.replace(/_/g, ' ') })),
    ];
  }, [findings]);
  const aiStats = useMemo(
    () => ({
      reviewed: findings.filter((finding) => finding.llm_verdict).length,
      likelyFp: findings.filter((finding) => finding.llm_verdict === 'likely_fp').length,
    }),
    [findings]
  );

  const filtersActive =
    filter !== 'new' || severityFilter !== 'all' || bugTypeFilter !== 'all' || reviewFilter !== 'all';
  const resetFilters = () => {
    setFilter('new');
    setSeverityFilter('all');
    setBugTypeFilter('all');
    setReviewFilter('all');
  };

  // Client-side paging over the loaded set; jump back to page 1 whenever either filter changes
  // (adjusted during render, React's recommended pattern). currentPage clamps rather than
  // writing state so a shrinking refetch can't strand the pager past the end.
  const [page, setPage] = useState(1);
  const filterKey = `${filter}|${bugTypeFilter}|${severityFilter}|${reviewFilter}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setPage(1);
  }
  const totalPages = Math.max(1, Math.ceil(visibleFindings.length / DEFECTS_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedFindings = useMemo(
    () =>
      visibleFindings.slice((currentPage - 1) * DEFECTS_PAGE_SIZE, currentPage * DEFECTS_PAGE_SIZE),
    [visibleFindings, currentPage]
  );
  // Reset accumulated live events when the scan's session changes — adjusted during render
  // (React's recommended pattern) instead of in an effect.
  const [prevSessionId, setPrevSessionId] = useState(scan?.session_id);
  if (scan?.session_id !== prevSessionId) {
    setPrevSessionId(scan?.session_id);
    setLiveEvents([]);
    setEventsUrl('');
  }

  useEffect(() => {
    let mounted = true;
    if (!scan?.session_id) {
      return undefined;
    }
    securityScanEventsUrl(scan.session_id).then((url) => {
      if (mounted) setEventsUrl(url);
    });
    return () => {
      mounted = false;
    };
  }, [scan?.session_id]);

  const sse = useSSE(eventsUrl, { transport: 'fetch' });

  // Persisted event history. The SSE stream is the live channel; this REST fetch is the
  // catch-up/fallback, so it only polls fast (5s) while the scan is active AND the stream is
  // down — with a healthy stream it just heartbeats at 30s as a safety net.
  const {
    data: sessionEventsData,
    isLoading: sessionEventsLoading,
    isError: sessionEventsError,
    refetch: refetchSessionEvents,
  } = useQuery({
    queryKey: ['pulse', 'security', 'scan-events', scan?.session_id],
    queryFn: () => pulseApi.sessionEvents(scan.session_id),
    enabled: Boolean(scan?.session_id),
    staleTime: 15 * 1000,
    refetchInterval: !activeScan ? false : sse.isConnected ? 30 * 1000 : 5 * 1000,
  });

  // Accumulate every SSE frame (a frame may batch several events) and union it with the
  // persisted history by event id — the timeline keeps the full run, not the latest window.
  // Processed during render via the previous-value pattern so the merge lands in the same pass.
  const [prevFrame, setPrevFrame] = useState(null);
  if (sse.data !== prevFrame) {
    setPrevFrame(sse.data);
    const incoming = eventsFromSseFrame(sse.data);
    if (incoming.length) {
      setLiveEvents((prev) => mergeTimelineEvents(prev, incoming));
    }
  }

  const progressEvents = useMemo(
    () => mergeTimelineEvents(sessionEventsData?.events || [], liveEvents),
    [sessionEventsData?.events, liveEvents]
  );
  const liveState = !scan?.session_id
    ? 'Session activity unavailable'
    : !activeScan
      ? 'Persisted session activity'
      : eventsUrl
        ? sse.isConnected
          ? 'Live stream connected'
          : sse.error
            ? 'Live stream reconnecting; showing persisted history'
            : 'Opening live stream'
        : 'Preparing live stream';

  const hero = useMemo(() => securityHeroState(progressEvents, scan || {}), [progressEvents, scan]);
  const elapsedMs = scan ? scanElapsedMs(scan, now) : null;

  const triage = async (finding, state) => {
    try {
      const next = await updateFinding.mutateAsync({
        id: finding.id,
        state,
        reason: state === 'open' ? '' : 'Updated from Security scan detail',
      });
      toast.success(`Finding ${state.replace('_', ' ')}`);
      setSelectedFinding(next);
    } catch (error) {
      toast.error(error.message || 'Failed to update finding');
    }
  };

  const fix = async (finding) => {
    try {
      const session = await fixFindings.mutateAsync({
        finding_ids: [finding.id],
        provision_pod: true,
      });
      toast.success('Fix session started');
      if (session?.id) {
        // Stay on the scan page: the drawer streams the fix run's timeline in place.
        setSelectedFinding(null);
        setFixRun({ sessionId: session.id, findings: [finding] });
      }
    } catch (error) {
      toast.error(error.message || 'Failed to start fix');
    }
  };

  const downloadSarif = () => {
    if (!scan?.sarif) return;
    downloadJSON(scan.sarif, scanDownloadName(scan, 'sarif.json'), 'application/sarif+json');
  };

  const downloadDefectDojo = async () => {
    try {
      const payload = await pulseApi.securityDefectDojoExport(scan.id);
      downloadJSON(payload, scanDownloadName(scan, 'defectdojo.json'));
    } catch (error) {
      toast.error(error.message || 'Failed to export DefectDojo report');
    }
  };

  if (scanQuery.isLoading) {
    // Mirrors the real layout: header block + actions, posture band, insight pair,
    // bug-type cards, and the defects table.
    return (
      <section className="space-y-5 px-4 py-6 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-8 w-24 rounded-md" />
            <Skeleton className="h-7 w-72 rounded-md" />
            <Skeleton className="h-6 w-96 rounded-md" />
          </div>
          <Skeleton className="h-9 w-80 rounded-md" />
        </div>
        <Skeleton className="h-44 rounded-xl" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
        <Skeleton className="h-52 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </section>
    );
  }

  if (scanQuery.isError) {
    return (
      <section className="px-4 py-10 lg:px-8">
        <Button variant="ghost" onClick={() => navigate('/security')} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <LoadError
          title="Couldn't load this scan"
          detail={scanQuery.error?.message}
          onRetry={() => scanQuery.refetch()}
          className="mt-6 py-10"
        />
      </section>
    );
  }

  if (!scan) {
    return (
      <section className="px-4 py-10 lg:px-8">
        <Button variant="ghost" onClick={() => navigate('/security')} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <div className="mt-6 rounded-lg border px-4 py-8 text-sm text-muted-foreground">
          Security scan not found.
        </div>
      </section>
    );
  }

  const counts = scan.severity_counts || {};
  const busy = updateFinding.isPending || fixFindings.isPending;

  const timelineBody =
    sessionEventsError && !progressEvents.length ? (
      <LoadError
        title="Couldn't load scan activity"
        detail="The session event history could not be fetched."
        onRetry={() => refetchSessionEvents()}
        className="m-4"
      />
    ) : sessionEventsLoading && !progressEvents.length ? (
      <div className="space-y-2 p-4">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-10 rounded-md" />
        ))}
      </div>
    ) : (
      <SecurityScanTimeline
        events={progressEvents}
        scan={scan}
        active={activeScan}
        liveState={liveState}
        // While live, the timeline header becomes the hero: SCAN ACTIVITY + live badge +
        // latest event + the run's single elapsed clock next to the Flow/Raw toggle.
        hero={activeScan ? { subline: hero.subline } : undefined}
        elapsedMs={activeScan ? elapsedMs : undefined}
      />
    );

  return (
    <section className="space-y-5 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/security')}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            Security
          </Button>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <h1 className="truncate text-2xl font-semibold text-foreground">
              {scan.repo_full_name}
            </h1>
            <StatusPill value={scan.status} />
            {activeScan ? <LiveDot size="h-2 w-2" /> : null}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Chip icon={Radar}>{scan.scan_mode || 'auto'} scan</Chip>
            <Chip icon={GitBranch}>{scan.ref || 'default ref'}</Chip>
            {shortCommit(scan.commit_sha) ? (
              <Chip icon={GitCommitHorizontal}>
                <span className="font-mono">{shortCommit(scan.commit_sha)}</span>
              </Chip>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => scanQuery.refetch()} className="gap-1.5">
            <RefreshCcw className="h-4 w-4" />
            Refresh
          </Button>
          <Button variant="outline" onClick={downloadSarif} className="gap-1.5">
            <Download className="h-4 w-4" />
            SARIF
          </Button>
          <Button variant="outline" onClick={downloadDefectDojo} className="gap-1.5">
            <Download className="h-4 w-4" />
            DefectDojo
          </Button>
          {activeScan ? (
            <Button
              variant="destructive"
              onClick={() => cancelScan.mutate(scan.id)}
              disabled={cancelScan.isPending}
            >
              Cancel
            </Button>
          ) : null}
        </div>
      </div>

      {activeScan ? (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
            {timelineBody}
          </section>
          <aside className="space-y-4">
            <ScoreRingCard counts={counts} />
            <LiveFindingsRail scan={scan} counts={counts} />
          </aside>
        </div>
      ) : (
        <>
          <ScanPostureBand scan={scan} counts={counts} aiStats={aiStats} />
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <AiSummaryCard summary={scan.summary} />
            <HotspotsPanel findings={findings} filter={filter} />
          </div>
        </>
      )}

      <BugTypeBreakdown rollups={bugTypeRollups} />

      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 border-b px-4 py-3">
          <IconChip
            icon={ShieldAlert}
            size="h-7 w-7"
            className="border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300"
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold">Defects</h2>
            <p className="text-xs text-muted-foreground">
              Findings appear here as soon as scanner output is normalized.
            </p>
          </div>
          <span className="text-xs tabular-nums text-muted-foreground">
            {visibleFindings.length} of {findings.length} shown
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/20 px-4 py-3">
          <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Filter className="h-3.5 w-3.5" />
            Filters
          </span>
          <FilterSelect
            label="State"
            value={filter}
            options={FILTERS}
            onChange={setFilter}
            tone="primary"
          />
          <FilterSelect
            label="Severity"
            value={severityFilter}
            options={SEVERITY_FILTER_OPTIONS}
            onChange={setSeverityFilter}
          />
          <FilterSelect
            label="Bug type"
            value={bugTypeFilter}
            options={BUG_TYPE_FILTER_OPTIONS}
            onChange={setBugTypeFilter}
          />
          <FilterSelect
            label="Review"
            value={reviewFilter}
            options={reviewOptions}
            onChange={setReviewFilter}
          />
          {filtersActive ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="h-8 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <FilterX className="h-3.5 w-3.5" />
              Reset
            </Button>
          ) : null}
          {findingsQuery.isFetching ? (
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Refreshing defects
            </span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-y bg-muted/30 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2">Severity</th>
                <th className="px-4 py-2">Bug type</th>
                <th className="px-4 py-2">Defect</th>
                <th className="px-4 py-2">State</th>
                <th className="px-4 py-2">Review</th>
                <th className="px-4 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {pagedFindings.length ? (
                pagedFindings.map((finding) => {
                  const bugType = classifySecurityFinding(finding);
                  return (
                    <tr
                      key={finding.id}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-muted/30',
                        finding.llm_verdict === 'likely_fp' && 'opacity-70'
                      )}
                      onClick={() => setSelectedFinding(finding)}
                    >
                      <td className="whitespace-nowrap px-4 py-3">
                        <SecuritySeverity value={finding.severity} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <BugTypePill type={bugType} />
                      </td>
                      <td className="min-w-[320px] px-4 py-3">
                        <div className="font-medium">{finding.title}</div>
                        <div className="mt-1 truncate text-xs text-muted-foreground">
                          {formatSecurityLocation(finding)}
                          {bugType.key === 'secret_exposure' ? ' · sensitive value redacted' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill value={finding.baseline_status || finding.triage_state} />
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {finding.llm_verdict || (activeScan ? 'pending' : 'needs_review')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          onClick={(event) => {
                            event.stopPropagation();
                            fix(finding);
                          }}
                        >
                          <Play className="h-3.5 w-3.5" />
                          Fix
                        </Button>
                      </td>
                    </tr>
                  );
                })
              ) : findingsQuery.isError ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6">
                    <LoadError
                      title="Couldn't load defects"
                      detail={findingsQuery.error?.message}
                      onRetry={() => findingsQuery.refetch()}
                      className="border-0 bg-transparent"
                    />
                  </td>
                </tr>
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    {findingsQuery.isLoading
                      ? 'Loading defects...'
                      : activeScan
                        ? 'Defects will appear here as soon as scanner output is normalized.'
                        : 'No defects for this filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <DefectsPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={visibleFindings.length}
          onPageChange={setPage}
        />
      </section>

      {!activeScan ? (
        <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
          {timelineBody}
        </section>
      ) : null}

      <FindingDrawer
        finding={selectedFinding}
        onClose={() => setSelectedFinding(null)}
        onTriage={triage}
        onFix={fix}
        busy={busy}
      />

      <SecurityFixDrawer
        open={Boolean(fixRun)}
        sessionId={fixRun?.sessionId}
        findings={fixRun?.findings || []}
        onClose={() => setFixRun(null)}
      />
    </section>
  );
}
