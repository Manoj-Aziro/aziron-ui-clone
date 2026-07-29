import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  AlertTriangle,
  ArrowRight,
  ArrowRightCircle,
  CheckCircle2,
  Check,
  ChevronDown,
  ExternalLink,
  FileDiff,
  FileSearch,
  FlaskConical,
  Gauge,
  GitPullRequest,
  ListChecks,
  Layers,
  Loader2,
  MessageSquareText,
  PackageOpen,
  Pin,
  RotateCcw,
  ScanSearch,
  ScrollText,
  SearchCheck,
  Send,
  Shield,
  ShieldCheck,
  Timer,
  Wrench,
} from 'lucide-react';
import { Streamdown } from 'streamdown';

import PulseCrossRepoImpact from '@/components/pulse/PulseCrossRepoImpact';
import PrReviewReadinessPanel from '@/components/pulse/PrReviewReadinessPanel';
import PulseRcaContextAudit from '@/components/pulse/PulseRcaContextAudit';
import PulseTimeline from '@/components/pulse/PulseTimeline';
import { EmptyState, IconChip, VerdictBadge } from '@/components/pulse/atoms';
import {
  FileRow,
  OutcomeChip,
  RailCard,
  RailKV,
  RailStepper,
  RailTabs,
  SecHeader,
  StatTile,
  formatCostUsd,
  formatTokens,
} from '@/components/pulse/RunRail';
import { findingTone } from '@/lib/pulse/format';
import { derivePrReviewStages } from '@/lib/pulse/runStages';
import { cn } from '@/lib/utils';

const STAGE_ICONS = {
  metadata: GitPullRequest,
  context: Layers,
  security: ShieldCheck,
  analyze: FileSearch,
  findings: AlertTriangle,
  post: Send,
};

// Live-hero pipeline legs. The Security leg is additive — it renders only when
// the session actually emitted security.* events (feature-flagged backend).
const LIVE_STAGES_BASE = [
  ['Metadata', 'metadata'],
  ['Context', 'context'],
  ['Analyze', 'analyze'],
  ['Findings', 'findings'],
  ['Post', 'post'],
];
const LIVE_STAGES_SECURITY = [
  ['Metadata', 'metadata'],
  ['Context', 'context'],
  ['Security', 'security'],
  ['Analyze', 'analyze'],
  ['Findings', 'findings'],
  ['Post', 'post'],
];

// PR-review findings carry a free-text severity (critical/error/warning/info/note).
// Order by real backend vocabulary; unknown severities sort last.
const SEVERITY_ORDER = {
  critical: 0,
  error: 1,
  major: 2,
  warning: 3,
  minor: 4,
  info: 5,
  note: 6,
};

// OutcomeChip tone for a backend severity word. error/critical → red, warning/major →
// amber, the rest muted. (Fixes the prior map that only knew critical/major/minor and
// rendered real error/warning chips as plain muted.)
function severityChipTone(sev) {
  const s = String(sev || '').toLowerCase();
  if (s === 'critical' || s === 'error') return 'err';
  if (s === 'major' || s === 'warning') return 'warn';
  return 'muted';
}

function isReviewPostingSkipped(output) {
  const refs = output?.evidence_refs || {};
  const reviewStatus = String(output?.review_status || '').toLowerCase();
  const postingMode = String(refs.github_posting_mode || '').toLowerCase();
  return (
    reviewStatus === 'dry_run' || refs.github_posting_disabled === true || postingMode === 'dry_run'
  );
}

// Status-tag for a changed file (added/modified/removed/renamed) — short label + tone class.
const FILE_STATUS_TAG = {
  added: {
    label: 'new',
    cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  modified: {
    label: 'mod',
    cls: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  removed: {
    label: 'del',
    cls: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  renamed: { label: 'ren', cls: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300' },
};

function fileStatusTag(status) {
  return FILE_STATUS_TAG[String(status || '').toLowerCase()] || FILE_STATUS_TAG.modified;
}

function headlineOf(text = '') {
  const t = String(text).trim();
  if (!t) return '';
  const m = t.match(/^(.{20,220}?[.!?])(\s|$)/s);
  return m ? m[1] : t.length > 220 ? `${t.slice(0, 217)}…` : t;
}

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const WRAPPED_PROSE_CLASS = 'break-words [overflow-wrap:anywhere]';
const SCROLLABLE_CARD_BODY_CLASS = 'min-h-0 overflow-y-auto overscroll-contain pr-1';
const FINDING_FEEDBACK_ACTIONS = [
  { action: 'always_flag', label: 'Always flag', icon: Pin },
  { action: 'require_evidence', label: 'Needs evidence', icon: SearchCheck },
];
const FINDING_FEEDBACK_ACTION_LABELS = Object.fromEntries(
  FINDING_FEEDBACK_ACTIONS.map(({ action, label }) => [action, label])
);

function feedbackActionLabel(action) {
  return FINDING_FEEDBACK_ACTION_LABELS[action] || String(action || 'Feedback');
}

function normalizeFeedbackEntry(action, value = {}) {
  const resolvedAction = value.action || action;
  return {
    status: value.status || 'recorded',
    action: resolvedAction,
    message: value.message || 'Feedback recorded',
    category: value.category,
    recorded_at: value.recorded_at,
    event_id: value.event_id,
    rule_id: value.rule_id,
    actor: value.actor || value.actor_id || value.user_id,
  };
}

function recordedHistoryFromState(action, value) {
  if (!value || typeof value !== 'object') return [];
  if (Array.isArray(value.history)) {
    return value.history
      .filter((entry) => entry && typeof entry === 'object')
      .map((entry) => normalizeFeedbackEntry(entry.action || action, entry))
      .filter((entry) => entry.status === 'recorded' || entry.event_id || entry.recorded_at);
  }
  if (value.status === 'recorded' || value.event_id || value.recorded_at) {
    return [normalizeFeedbackEntry(action, value)];
  }
  return [];
}

function normalizeCapturedFeedback(feedback) {
  if (!feedback || typeof feedback !== 'object') return {};
  return Object.entries(feedback).reduce((acc, [action, value]) => {
    if (!value || typeof value !== 'object') return acc;
    const latest = normalizeFeedbackEntry(action, value);
    const history = recordedHistoryFromState(latest.action, value);
    const effectiveLatest = history[history.length - 1] || latest;
    acc[effectiveLatest.action] = {
      ...latest,
      ...effectiveLatest,
      status: 'recorded',
      history: history.length ? history : [effectiveLatest],
      count: Number(value.count) > 0 ? Number(value.count) : Math.max(history.length, 1),
    };
    return acc;
  }, {});
}

function appendFeedbackState(current, entry) {
  const history = [...recordedHistoryFromState(entry.action, current), entry];
  return {
    ...entry,
    status: 'recorded',
    history,
    count: history.length,
  };
}

function feedbackEntriesFromState(feedbackState) {
  return Object.entries(feedbackState || {}).flatMap(([action, state]) => {
    const normalized = normalizeCapturedFeedback({ [action]: state });
    const item = normalized[state?.action || action];
    return item?.history || [];
  });
}

function formatFeedbackRecordedAt(value) {
  const match = String(value || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  return match ? `${match[1]} ${match[2]}` : '';
}

function shortFeedbackActor(actor) {
  const text = String(actor || '').trim();
  if (!text) return '';
  return text.length > 24 ? `${text.slice(0, 8)}...${text.slice(-4)}` : text;
}

function shortFeedbackSessionID(sessionID) {
  const text = String(sessionID || '').trim();
  if (!text) return '';
  return text.length > 12 ? `${text.slice(0, 8)}...${text.slice(-4)}` : text;
}

function feedbackOutcomeTone(value) {
  const text = String(value || '').toLowerCase();
  if (text === 'accept' || text === 'positive') return 'ok';
  if (text === 'reject' || text === 'modify' || text === 'negative') return 'warn';
  return 'muted';
}

function normalizeRecordedFeedbackEvents(events) {
  if (!Array.isArray(events)) return [];
  return events
    .filter((event) => event && typeof event === 'object')
    .filter((event) => String(event.feedback_kind || 'feedback').toLowerCase() !== 'non_feedback')
    .filter((event) => String(event.reply_text || '').trim())
    .sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0));
}

function feedbackStateFromFindings(findings) {
  return findings.reduce((acc, finding) => {
    if (!finding?.finding_id) return acc;
    const captured = normalizeCapturedFeedback(finding.feedback);
    if (Object.keys(captured).length) {
      acc[finding.finding_id] = captured;
    }
    return acc;
  }, {});
}

function mergeFeedbackState(previous, captured) {
  let changed = false;
  const next = { ...previous };
  for (const [findingID, byAction] of Object.entries(captured)) {
    const current = next[findingID] || {};
    const merged = { ...current };
    for (const [action, state] of Object.entries(byAction)) {
      if (current[action]?.status === 'recording') continue;
      if (JSON.stringify(current[action]) !== JSON.stringify(state)) {
        merged[action] = state;
        changed = true;
      }
    }
    next[findingID] = merged;
  }
  return changed ? next : previous;
}

// formatElapsed(ms) → "Xm Ys" / "Ys". Returns '' for non-positive/invalid input.
function formatElapsed(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const totalSecs = Math.round(ms / 1000);
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

// Elapsed from session timestamps. started_at is preferred; created_at is the honest
// fallback (the live #686 record has started_at === null). Omitted (returns '') unless
// both a parseable start and completed_at exist and completed_at >= start.
function sessionElapsed(session) {
  const startRaw = session?.started_at || session?.created_at;
  const endRaw = session?.completed_at;
  if (!startRaw || !endRaw) return '';
  const start = Date.parse(startRaw);
  const end = Date.parse(endRaw);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return '';
  return formatElapsed(end - start);
}

function formatClock(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '0:00';
  const totalSecs = Math.floor(ms / 1000);
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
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

function eventTypes(events = []) {
  return events.map((e) => e?.event_type || '').filter(Boolean);
}

function hasType(types, re) {
  return types.some((t) => re.test(t));
}

function lastEventMatching(events = [], re) {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (re.test(events[i]?.event_type || '')) return events[i];
  }
  return null;
}

function isFailedReview(session = {}, events = []) {
  const status = String(session?.status || '').toLowerCase();
  if (['failed', 'error', 'cancelled', 'blocked'].includes(status)) return true;
  return events.some((event) => {
    const eventType = String(event?.event_type || '').toLowerCase();
    const eventStatus = String(event?.status || '').toLowerCase();
    return eventStatus === 'error' || /(^|\.)(failed|error)$/.test(eventType);
  });
}

function latestFailureEvent(events = []) {
  return (
    lastEventMatching(events, /(^|\.)failed$/) ||
    [...events].reverse().find((event) => String(event?.status || '').toLowerCase() === 'error') ||
    null
  );
}

function numberFromEventDetails(event, label) {
  const details = Array.isArray(event?.metadata?.details) ? event.metadata.details : [];
  for (const detail of details) {
    const m = String(detail).match(new RegExp(`${label}:\\s*([\\d,]+)`, 'i'));
    if (m) return Number(m[1].replace(/,/g, ''));
  }
  return null;
}

function numberFromEventMessage(event, re) {
  const m = String(event?.message || '').match(re);
  return m ? Number(m[1].replace(/,/g, '')) : null;
}

function changedFilesFromEvents(events = []) {
  const files = lastEventMatching(events, /^github\.files_loaded$/);
  if (files?.metadata?.files_total) return Number(files.metadata.files_total);

  const pr = lastEventMatching(events, /^github\.pr_loaded$/);
  const details = Array.isArray(pr?.metadata?.details) ? pr.metadata.details : [];
  for (const detail of details) {
    const m = String(detail).match(/changed files:\s*(\d+)/i);
    if (m) return Number(m[1]);
  }
  return null;
}

function indexedSymbolsFromEvents(events = []) {
  const ready = lastEventMatching(events, /^code_index\.ready$/);
  if (!ready) return 0;
  return (
    numberFromEventDetails(ready, 'symbols') ||
    numberFromEventMessage(ready, /([\d,]+)\s+symbols/i) ||
    0
  );
}

function contextFilesFromEvents(events = []) {
  const context = lastEventMatching(events, /^context\.ready$/);
  if (context?.metadata?.files_total) return Number(context.metadata.files_total);
  return numberFromEventMessage(context, /([\d,]+)\s+files/i);
}

function eventFiles(events = []) {
  const filesEvent = lastEventMatching(events, /^github\.files_loaded$/);
  const files = Array.isArray(filesEvent?.metadata?.files) ? filesEvent.metadata.files : [];
  return files
    .map((file) =>
      file && typeof file === 'object'
        ? { filename: file.path || '', meta: file.meta || '' }
        : { filename: String(file || ''), meta: '' }
    )
    .filter((file) => file.filename);
}

function deriveLiveHeroState(events = [], session = {}, now = Date.now()) {
  const types = eventTypes(events);
  // Security leg present only when the backend emitted security.* events; later
  // stage numbers shift by one so the dial/pipeline stay truthful in both modes.
  const securityLeg = hasType(types, /^security\./);
  const bump = securityLeg ? 1 : 0;
  const stageCount = securityLeg ? 6 : 5;
  let title = 'PROVISIONING RUN';
  let publicStage = 1;
  let subline = 'claiming runner pod...';

  const changedFiles = changedFilesFromEvents(events);
  const symbols = indexedSymbolsFromEvents(events);
  const contextFiles = contextFilesFromEvents(events);

  if (hasType(types, /^github\.pr_loaded$/)) {
    title = 'LOADING PR METADATA';
    publicStage = 1;
    subline = session?.pr_number
      ? `PR #${session.pr_number}`
      : 'GitHub pull request metadata loaded';
    if (changedFiles) subline += ` · ${changedFiles} files`;
  }
  if (hasType(types, /^github\.files_loaded$/)) {
    title = 'FETCHING DIFF';
    publicStage = 1;
    subline = changedFiles ? `${changedFiles} files fetched from GitHub` : 'PR file diff fetched';
  }
  if (hasType(types, /^code_index\.started$/)) {
    title = 'INDEXING REPOSITORY';
    publicStage = 2;
    subline = symbols ? `${symbols} symbols indexed` : 'building native code context...';
  }
  if (hasType(types, /^code_index\.(ready|timeout|failed)$/)) {
    title = 'BUILDING CONTEXT';
    publicStage = 2;
    subline = symbols ? `${symbols} symbols indexed` : 'native code index finished';
  }
  if (hasType(types, /^(cross_repo_impact|context)\./)) {
    title = 'BUILDING CONTEXT';
    publicStage = 2;
    subline = contextFiles
      ? `BM25 + vector retrieval · kept ${contextFiles} files`
      : 'resolving code context and impact graph...';
  }
  if (hasType(types, /^security\.scan\.started$/)) {
    title = 'SECURITY SCAN';
    publicStage = 3;
    subline = 'incremental secret scan on the diff (parallel with context)...';
  }
  if (hasType(types, /^security\.scan\.clean$/)) {
    title = 'SECURITY SCAN';
    publicStage = 3;
    subline = 'no secrets found in the PR diff';
  }
  if (hasType(types, /^security\.scan\.secrets_redacted$/)) {
    title = 'SECURITY SCAN';
    publicStage = 3;
    subline = 'secrets detected — redacted before AI analysis';
  }
  if (hasType(types, /^sandbox\./)) {
    title = 'PREPARING ANALYSIS';
    publicStage = 3 + bump;
    subline = 'sandbox and verification evidence prepared';
  }
  if (hasType(types, /^llm\.(started|tool_loop\.started|user_instructions)$/)) {
    title = 'REASONING OVER DIFF';
    publicStage = 3 + bump;
    subline = changedFiles ? `analyzing diff · ${changedFiles} files in scope` : 'analyzing diff';
  }
  if (hasType(types, /^llm\.(completed|invalid_output|failed|missing)$/)) {
    title = 'ANALYSIS COMPLETE';
    publicStage = 4 + bump;
    subline = 'LLM review finished; preparing review output';
  }
  if (hasType(types, /^review\.comments_mapped$/)) {
    title = 'ANALYSIS COMPLETE';
    publicStage = 5 + bump;
    subline = 'findings mapped to the PR diff';
  }
  if (hasType(types, /^github\.review_/)) {
    title = 'POSTING REVIEW';
    publicStage = 5 + bump;
    subline = 'posting review to GitHub';
  }

  const startRaw = session?.started_at || session?.created_at;
  const start = startRaw ? Date.parse(startRaw) : NaN;
  const elapsed = Number.isNaN(start) ? '0:00' : formatClock(now - start);

  return {
    title,
    publicStage,
    stageCount,
    securityLeg,
    subline,
    elapsed,
    symbols,
    filesInScope: contextFiles || changedFiles || null,
  };
}

const baseName = (p) =>
  String(p || '')
    .split('/')
    .pop() || String(p || '');

// ── F02 · Expandable walkthrough / TL;DR ─────────────────────────────────────
function Walkthrough({ output, className, embedded = false }) {
  const [open, setOpen] = useState(false);
  if (!output) return null;

  const f = output.findings || {};
  // Collapsed by default: the TL;DR lead always shows the FULL summary (no headline
  // truncation); the Expand/Collapse toggle reveals the detail body (what_changed + cards).
  const summaryText = isNonEmptyString(output.summary)
    ? output.summary
    : isNonEmptyString(f.what_changed)
      ? f.what_changed
      : '';
  const whatChanged = isNonEmptyString(f.what_changed) ? f.what_changed : '';

  const evidenceFiles = Array.isArray(output.evidence_refs?.files)
    ? output.evidence_refs.files
    : [];
  const findingsFiles = Array.isArray(f.files) ? f.files : [];

  const card3 = [
    isNonEmptyString(f.missing_tests)
      ? {
          key: 'mt',
          icon: AlertTriangle,
          text: f.missing_tests,
          cls: 'text-amber-600 dark:text-amber-400',
        }
      : null,
    isNonEmptyString(f.follow_up)
      ? {
          key: 'fu',
          icon: ArrowRight,
          text: f.follow_up,
          cls: 'text-sky-600 dark:text-sky-400',
        }
      : null,
    isNonEmptyString(f.completeness)
      ? { key: 'cp', icon: Shield, text: f.completeness, cls: 'text-muted-foreground' }
      : null,
  ].filter(Boolean);

  const hasWalkthroughBody =
    (isNonEmptyString(whatChanged) && whatChanged !== summaryText) || card3.length > 0;

  return (
    <div
      className={cn(
        'rounded-xl border p-4',
        embedded
          ? 'border-slate-200/80 bg-white/70 shadow-sm dark:border-white/10 dark:bg-white/[0.035] dark:shadow-none'
          : 'bg-background shadow-sm',
        className
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          <ScrollText className="h-3.5 w-3.5" />
          Walkthrough · TL;DR
        </div>
        {hasWalkthroughBody ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:bg-muted/40"
          >
            {open ? 'Collapse' : 'Expand'}
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />
          </button>
        ) : null}
      </div>

      <p
        className={cn(
          'mt-2.5 whitespace-pre-line text-[13.5px] leading-relaxed text-foreground',
          WRAPPED_PROSE_CLASS
        )}
      >
        {summaryText || 'No walkthrough summary was produced for this review.'}
      </p>

      {open && hasWalkthroughBody ? (
        <div className="mt-3 space-y-3">
          {isNonEmptyString(whatChanged) && whatChanged !== summaryText ? (
            <div>
              <SecHeader>What changed</SecHeader>
              <p
                className={cn(
                  'm-0 whitespace-pre-line text-[12.5px] leading-relaxed text-foreground/85',
                  WRAPPED_PROSE_CLASS
                )}
              >
                {whatChanged}
              </p>
            </div>
          ) : null}

          <div className="grid items-start gap-2 sm:grid-cols-3">
            {/* Card 1 · Files touched */}
            <div className="flex max-h-[28rem] min-w-0 flex-col overflow-hidden rounded-lg border bg-muted/20 p-3">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Files touched
              </div>
              {evidenceFiles.length ? (
                <ul
                  className={cn(SCROLLABLE_CARD_BODY_CLASS, 'space-y-1.5 font-mono text-[11.5px]')}
                >
                  {evidenceFiles.map((file) => {
                    const tag = fileStatusTag(file.status);
                    const hasChurn =
                      typeof file.additions === 'number' || typeof file.deletions === 'number';
                    return (
                      <li key={file.filename} className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={cn(
                            'flex-none rounded border px-1.5 py-0 text-[9px] font-bold uppercase',
                            tag.cls
                          )}
                        >
                          {tag.label}
                        </span>
                        <span className="min-w-0 flex-1 truncate" title={file.filename}>
                          {baseName(file.filename)}
                        </span>
                        {hasChurn ? (
                          <span className="ml-auto flex-none text-[10px] text-muted-foreground">
                            +{file.additions ?? 0}/-{file.deletions ?? 0}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : findingsFiles.length ? (
                <ul
                  className={cn(SCROLLABLE_CARD_BODY_CLASS, 'space-y-1.5 font-mono text-[11.5px]')}
                >
                  {findingsFiles.map((file) => (
                    <li
                      key={file.filename}
                      className="truncate"
                      title={file.overview || file.filename}
                    >
                      {baseName(file.filename)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0 text-[11.5px] text-muted-foreground">
                  No changed-file list recorded.
                </p>
              )}
            </div>

            {/* Card 2 · Why it matters */}
            <div className="flex max-h-[28rem] min-w-0 flex-col overflow-hidden rounded-lg border bg-muted/20 p-3">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Why it matters
              </div>
              {isNonEmptyString(f.risks) ? (
                <p
                  className={cn(
                    SCROLLABLE_CARD_BODY_CLASS,
                    WRAPPED_PROSE_CLASS,
                    'm-0 whitespace-pre-line text-[12px] leading-relaxed text-muted-foreground'
                  )}
                >
                  {f.risks}
                </p>
              ) : (
                <p className="m-0 text-[11.5px] text-muted-foreground">No risks were flagged.</p>
              )}
            </div>

            {/* Card 3 · Risk call-out */}
            {card3.length ? (
              <div className="flex max-h-[28rem] min-w-0 flex-col overflow-hidden rounded-lg border bg-muted/20 p-3">
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  Risk call-out
                </div>
                <ul
                  className={cn(
                    SCROLLABLE_CARD_BODY_CLASS,
                    'space-y-1.5 text-[12px] leading-relaxed'
                  )}
                >
                  {card3.map(({ key, icon: Icon, text, cls }) => (
                    <li key={key} className="flex min-w-0 gap-1.5">
                      <Icon className={cn('mt-px h-3.5 w-3.5 shrink-0', cls)} />
                      <span className={cn('min-w-0 text-muted-foreground', WRAPPED_PROSE_CLASS)}>
                        {text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function verdictWord(verdict) {
  if (verdict === 'request_changes') return 'REQUEST CHANGES';
  if (verdict === 'approve') return 'APPROVE';
  if (verdict === 'comment') return 'COMMENT';
  return verdict ? verdict.replace(/_/g, ' ').toUpperCase() : 'REVIEW';
}

function PrReviewPageHeader({ session, output, onRetrigger, retriggering }) {
  const repo =
    output?.repo_full_name ||
    output?.evidence_refs?.repo_full_name ||
    session?.metadata?.repo_full_name ||
    '';
  const prNumber = output?.pr_number ?? session?.pr_number;
  const baseRef = output?.evidence_refs?.base_ref || '';
  const headRef = output?.evidence_refs?.head_ref || session?.branch_name || '';
  const files = Array.isArray(output?.evidence_refs?.files) ? output.evidence_refs.files : [];
  const additions = files.reduce((n, f) => n + (Number(f.additions) || 0), 0);
  const deletions = files.reduce((n, f) => n + (Number(f.deletions) || 0), 0);
  const changedCount =
    output?.evidence_refs?.changed_files ?? output?.changed_files ?? files.length;
  const verdict = output?.verdict || '';
  const statusLabel = output
    ? `${verdict ? verdict.replace(/_/g, ' ') : 'review'} · real`
    : session?.status || 'reviewing';

  return (
    <header className="mx-auto flex w-full max-w-[1880px] flex-wrap items-start justify-between gap-4 px-5 pb-2 pt-5 sm:px-7 lg:px-8">
      <div className="flex min-w-0 items-start gap-3">
        <a
          href="/pulse"
          className="mt-1 inline-grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground shadow-sm transition hover:text-foreground dark:border-white/10 dark:bg-white/[0.035]"
          title="Back to Pulse"
        >
          <ArrowLeft className="h-4 w-4" />
        </a>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[26px] font-black leading-tight tracking-normal text-foreground sm:text-[30px]">
              {session?.title || 'PR review'}
            </h1>
            {output ? (
              <span className="rounded-full border border-rose-500/20 bg-rose-500/10 px-3 py-1 text-[11px] font-black lowercase text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/15 dark:text-rose-200">
                {statusLabel}
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12px] text-muted-foreground">
            {repo ? <span>{repo}</span> : null}
            {prNumber ? (
              <>
                <span>·</span>
                <span>PR #{prNumber}</span>
              </>
            ) : null}
            {baseRef || headRef ? (
              <>
                <span>·</span>
                <span>
                  {baseRef || 'base'} ← {headRef || 'head'}
                </span>
              </>
            ) : null}
            {changedCount ? (
              <>
                <span>·</span>
                <span className="text-emerald-600 dark:text-emerald-300">+{additions}</span>
                <span className="text-rose-600 dark:text-rose-300">−{deletions}</span>
                <span>·</span>
                <span>
                  {changedCount} file{changedCount === 1 ? '' : 's'}
                </span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onRetrigger ? (
          <button
            type="button"
            onClick={onRetrigger}
            disabled={retriggering || session?.status === 'running'}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border bg-background px-3 text-[12px] font-bold text-foreground shadow-sm transition hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.035] dark:hover:bg-white/[0.07]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {retriggering ? 'Starting...' : 'Re-run review'}
          </button>
        ) : null}
        {session?.pr_url ? (
          <a
            href={session.pr_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border bg-background px-3 text-[12px] font-bold text-foreground shadow-sm transition hover:bg-muted/60 dark:border-white/10 dark:bg-white/[0.035] dark:hover:bg-white/[0.07]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open PR
          </a>
        ) : null}
      </div>
    </header>
  );
}

function SkeletonLine({ className }) {
  return <div className={cn('pulse-skeleton h-3 rounded-md', className)} />;
}

function LiveFileChip({ file }) {
  const meta = String(file?.meta || '');
  const isNew = /^\+\d+\s+−0$/.test(meta) || /^\+\d+\s+-0$/.test(meta);
  const tag = isNew
    ? {
        label: 'new',
        cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
      }
    : {
        label: 'mod',
        cls: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
      };
  return (
    <li className="flex min-w-0 items-center gap-1.5 text-[11.5px]">
      <span
        className={cn(
          'flex-none rounded border px-1.5 py-0 text-[9px] font-bold uppercase',
          tag.cls
        )}
      >
        {tag.label}
      </span>
      <span className="min-w-0 flex-1 truncate font-mono" title={file.filename}>
        {baseName(file.filename)}
      </span>
      {meta ? <span className="font-mono text-[10px] text-muted-foreground">{meta}</span> : null}
    </li>
  );
}

function ActivePrReviewHero({ session, events }) {
  const now = useLiveNow(true);
  const live = deriveLiveHeroState(events, session, now);
  const files = eventFiles(events);
  const model =
    session?.metadata?.llm_usage?.model || session?.metadata?.model || session?.model || 'Pulse';

  return (
    <section className="pulse-live-scan overflow-hidden rounded-[22px] border border-sky-500/20 bg-white/90 p-5 shadow-lg shadow-sky-500/10 dark:bg-[#090f17] dark:shadow-2xl dark:shadow-sky-950/25">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_250px]">
        <div className="min-w-0">
          <div className="flex items-start gap-3">
            <IconChip
              icon={ScanSearch}
              size="h-14 w-14"
              iconClassName="h-7 w-7 animate-spin [animation-duration:4s]"
              className="rounded-2xl border border-sky-500/20 bg-sky-500/10 text-sky-600 dark:border-sky-400/20 dark:bg-sky-400/15 dark:text-sky-300"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="m-0 text-[34px] font-black leading-none tracking-normal text-foreground sm:text-[44px]">
                  {live.title}
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-transparent bg-sky-500/10 px-3 py-1 text-[11px] font-black uppercase text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
                  Reviewing · live
                </span>
              </div>
              <div className="mt-3 max-w-[520px]">
                <div className="pulse-stage-underline" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                <span className="font-mono text-foreground">{model}</span>
                <span>·</span>
                <span>
                  <span className="font-mono text-foreground">{live.symbols}</span> symbols indexed
                </span>
                <span>·</span>
                <span>
                  <span className="font-mono text-foreground">{live.filesInScope ?? '—'}</span>{' '}
                  files in scope
                </span>
                <span>·</span>
                <span className="font-mono text-foreground">{live.elapsed}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verdict appears when analysis completes — no findings shown until confirmed.
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200/80 bg-white/70 p-4 dark:border-white/10 dark:bg-white/[0.035]">
            <div className="mb-2.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              <ScrollText className="h-3.5 w-3.5" />
              Walkthrough · building
            </div>
            <div className="mb-3 space-y-2">
              <SkeletonLine className="w-[88%]" />
              <SkeletonLine className="w-[64%]" />
            </div>
            <div className="grid items-start gap-2 sm:grid-cols-3">
              <div className="min-w-0 rounded-lg border bg-muted/20 p-3">
                <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  Files touched
                  {files.length ? <Check className="h-3 w-3 text-emerald-500" /> : null}
                </div>
                {files.length ? (
                  <ul className="space-y-1.5">
                    {files.slice(0, 6).map((file) => (
                      <LiveFileChip key={file.filename} file={file} />
                    ))}
                  </ul>
                ) : (
                  <div className="space-y-2">
                    <SkeletonLine className="w-full" />
                    <SkeletonLine className="w-[80%]" />
                    <SkeletonLine className="w-[62%]" />
                  </div>
                )}
              </div>
              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  Why it matters
                </div>
                <div className="space-y-2">
                  <SkeletonLine className="w-full" />
                  <SkeletonLine className="w-[82%]" />
                  <SkeletonLine className="w-[55%]" />
                </div>
              </div>
              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  Risk call-out
                </div>
                <div className="space-y-2">
                  <SkeletonLine className="w-full" />
                  <SkeletonLine className="w-[70%]" />
                  <SkeletonLine className="w-[88%]" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <LiveProgressDial live={live} />
      </div>
    </section>
  );
}

function FailedPrReviewHero({ session, events }) {
  const failure = latestFailureEvent(events);
  const message =
    failure?.message ||
    failure?.title ||
    session?.metadata?.error ||
    session?.metadata?.failure_reason ||
    'The PR review stopped before Pulse produced a final review body.';
  const elapsed = sessionElapsed(session);
  const failureCount = events.filter((event) => {
    const eventType = String(event?.event_type || '').toLowerCase();
    const eventStatus = String(event?.status || '').toLowerCase();
    return eventStatus === 'error' || /(^|\.)(failed|error)$/.test(eventType);
  }).length;

  return (
    <section className="overflow-hidden rounded-[22px] border border-rose-500/25 bg-white/90 p-5 shadow-lg shadow-rose-500/10 dark:bg-[#090f17] dark:shadow-2xl dark:shadow-rose-950/25">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div className="flex items-start gap-3">
            <IconChip
              icon={AlertTriangle}
              size="h-14 w-14"
              iconClassName="h-7 w-7"
              className="rounded-2xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:border-rose-400/25 dark:bg-rose-400/15 dark:text-rose-200"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="m-0 text-[34px] font-black leading-none tracking-normal text-foreground sm:text-[44px]">
                  REVIEW FAILED
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/20 bg-rose-500/10 px-3 py-1 text-[11px] font-black uppercase text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/15 dark:text-rose-200">
                  Failed
                </span>
              </div>
              <div className="mt-3 max-w-[520px]">
                <div className="h-1 rounded-full bg-rose-500/70" />
              </div>
              <p
                className={cn(
                  'mt-3 max-w-4xl whitespace-pre-line text-sm leading-relaxed text-muted-foreground',
                  WRAPPED_PROSE_CLASS
                )}
              >
                {message}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold text-muted-foreground">
                <span className="rounded-full border bg-background px-2.5 py-1">
                  run {String(session?.id || '').slice(0, 8) || 'unknown'}
                </span>
                {elapsed ? (
                  <span className="rounded-full border bg-background px-2.5 py-1">
                    elapsed {elapsed}
                  </span>
                ) : null}
                <span className="rounded-full border border-rose-500/20 bg-rose-500/10 px-2.5 py-1 text-rose-700 dark:text-rose-200">
                  {failureCount || 1} failure event{failureCount === 1 ? '' : 's'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4">
          <div className="text-[11px] font-black uppercase tracking-wide text-rose-700 dark:text-rose-200">
            Status
          </div>
          <div className="mt-3 text-3xl font-black text-rose-700 dark:text-rose-200">failed</div>
          <div className="mt-2 text-xs leading-relaxed text-muted-foreground">
            No findings are shown because Pulse did not produce a confirmed review output.
          </div>
        </div>
      </div>
    </section>
  );
}

function FailedAnalysisStrip({ session, events }) {
  const failure = latestFailureEvent(events);
  const label = failure?.title || failure?.event_type || 'Review failed';
  const detail =
    failure?.message ||
    session?.metadata?.error ||
    session?.metadata?.failure_reason ||
    'Rerun the review after the failing backend or runner dependency is healthy.';

  return (
    <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4 text-sm shadow-sm dark:bg-rose-400/10">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-black uppercase tracking-wide text-rose-700 dark:text-rose-200">
        <AlertTriangle className="h-4 w-4" />
        Review failed
      </div>
      <div className="font-semibold text-foreground">{label}</div>
      <p
        className={cn(
          'mt-1 max-w-4xl whitespace-pre-line text-sm leading-relaxed text-muted-foreground',
          WRAPPED_PROSE_CLASS
        )}
      >
        {detail}
      </p>
    </div>
  );
}

function LiveProgressDial({ live }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const stageCount = live.stageCount || 5;
  const stage = Math.max(1, Math.min(stageCount, live.publicStage || 1));
  const dashOffset = circumference * (1 - stage / stageCount);

  return (
    <aside className="rounded-xl border border-slate-200/80 bg-muted/20 p-3 dark:border-white/10 dark:bg-white/[0.035]">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        Live progress
      </div>
      <div className="relative mb-3 grid place-items-center">
        <svg viewBox="0 0 120 120" className="h-[132px] w-[132px]" aria-hidden="true">
          <circle
            cx="60"
            cy="60"
            r={radius}
            strokeWidth="6"
            fill="none"
            className="stroke-border"
          />
          <circle
            cx="60"
            cy="60"
            r={radius}
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
            className="stroke-sky-500 transition-all duration-500"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 60 60)"
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="font-mono text-[18px] font-black text-foreground">{live.elapsed}</div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              stage {stage} / {stageCount}
            </div>
          </div>
        </div>
      </div>
      <div className="space-y-2">
        {[
          ['Cross-repo impact', 'drvImpact'],
          ['Test coverage', 'drvTests'],
          ['Security', 'drvSec'],
        ].map(([label, key]) => (
          <div key={key} className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">{label}</span>
            <SkeletonLine className="h-[18px] w-[54px] rounded-full" />
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 border-t pt-3 text-center dark:border-white/10">
        {['error', 'warning', 'inline'].map((label) => (
          <div key={label}>
            <div className="font-mono text-xl font-black text-muted-foreground/60">—</div>
            <div className="mt-0.5 text-[10px] leading-tight text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>
    </aside>
  );
}

function LiveAnalysisStrip({ session, events }) {
  const now = useLiveNow(true);
  const live = deriveLiveHeroState(events, session, now);
  const stageCount = live.stageCount || 5;
  const liveStages = live.securityLeg ? LIVE_STAGES_SECURITY : LIVE_STAGES_BASE;
  const stage = Math.max(1, Math.min(stageCount, live.publicStage || 1));
  const percent = `${(stage / stageCount) * 100}%`;
  const model =
    session?.metadata?.llm_usage?.model || session?.metadata?.model || session?.model || 'Pulse';

  return (
    <section className="pulse-live-scan overflow-hidden rounded-xl border bg-background shadow-sm dark:border-white/10 dark:bg-white/[0.035] dark:shadow-none">
      <div className="grid lg:grid-cols-[1fr_360px]">
        <div className="p-4 lg:pr-5">
          <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            <ScanSearch className="h-3.5 w-3.5 text-sky-500" />
            Analysis in progress
            <span className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-transparent bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
              streaming
            </span>
          </div>
          <p className="m-0 max-w-[760px] text-[13.5px] leading-relaxed text-muted-foreground">
            Pulse is reading the diff and its cross-repo consumers with{' '}
            <span className="font-mono text-foreground">{model}</span>. The review summary and
            verdict are written only after analysis completes — this strip reflects genuine pipeline
            progress, not a prediction.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <OutcomeChip tone="info">
              <ScanSearch className="h-3 w-3" />
              {model}
            </OutcomeChip>
            <OutcomeChip tone="muted">verdict pending</OutcomeChip>
            <OutcomeChip tone="muted">
              <Timer className="h-3 w-3" />
              {live.elapsed} elapsed
            </OutcomeChip>
          </div>
        </div>
        <div className="border-t bg-muted/20 p-4 dark:border-white/10 lg:border-l lg:border-t-0 lg:w-[360px]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Pipeline
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-transparent bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              stage {stage} / {stageCount}
            </span>
          </div>
          <div className="mb-3 flex items-center justify-between">
            {liveStages.map(([label, key], i) => {
              const Icon = STAGE_ICONS[key] || CheckCircle2;
              const done = i + 1 < stage;
              const active = i + 1 === stage;
              return (
                <div key={label} className="relative flex flex-1 flex-col items-center gap-1.5">
                  <div
                    className={cn(
                      'grid h-7 w-7 place-items-center rounded-full border',
                      done
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                        : active
                          ? 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300'
                          : 'border-border bg-background text-muted-foreground'
                    )}
                  >
                    {active ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Icon className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <span
                    className={cn(
                      'text-[10px] font-semibold',
                      active ? 'text-sky-600 dark:text-sky-300' : 'text-muted-foreground'
                    )}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-violet-500 transition-[width] duration-500"
              style={{ width: percent }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function LiveFindingsPane({ session, events }) {
  const now = useLiveNow(true);
  const live = deriveLiveHeroState(events, session, now);
  const total = live.filesInScope || changedFilesFromEvents(events) || 0;
  const analyzed =
    live.publicStage >= 3 ? total : live.publicStage >= 2 ? Math.max(1, Math.floor(total / 2)) : 0;
  const percent = total ? `${Math.min(100, Math.round((analyzed / total) * 100))}%` : '0%';

  return (
    <div>
      <div className="mb-3">
        <div className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold">
          <ScanSearch className="h-3.5 w-3.5 text-sky-500" />
          Analyzing diff — confirmed findings land here
        </div>
        <div className="rounded-lg border bg-muted/20 p-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-muted-foreground">
              Files analyzed <span className="font-mono text-foreground">{analyzed}</span>
              {total ? <> / {total}</> : null}
            </span>
            <span className="font-mono text-muted-foreground">0 confirmed</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-sky-500 transition-[width] duration-500"
              style={{ width: percent }}
            />
          </div>
          <div className="mt-1.5 flex items-center gap-1 truncate text-[10.5px] text-muted-foreground">
            <FileSearch className="h-3 w-3 shrink-0" />
            <span>{live.subline}</span>
          </div>
        </div>
      </div>
      <div className="space-y-2.5">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-lg border bg-muted/20 p-3">
            <div className="mb-2 flex items-center gap-2">
              <SkeletonLine className="h-[18px] w-[54px] rounded-full" />
              <span className="ml-auto inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                <ScanSearch className="h-3 w-3" />
                scanning
              </span>
            </div>
            <div className="mb-2 space-y-1.5">
              <SkeletonLine className="w-full" />
              <SkeletonLine className="w-[78%]" />
            </div>
            <SkeletonLine className="h-2.5 w-[55%]" />
          </div>
        ))}
      </div>
    </div>
  );
}

function LiveFilesPane({ events }) {
  const files = eventFiles(events);
  if (!files.length) {
    return (
      <div className="space-y-2">
        {[0, 1, 2, 3].map((i) => (
          <SkeletonLine key={i} className={cn('h-8', i % 2 ? 'w-[88%]' : 'w-full')} />
        ))}
      </div>
    );
  }
  return (
    <ul className="space-y-2">
      {files.slice(0, 12).map((file) => (
        <li key={file.filename} className="rounded-lg border bg-muted/20 px-2.5 py-2">
          <LiveFileChip file={file} />
        </li>
      ))}
    </ul>
  );
}

function LiveTokensPane({ session }) {
  const now = useLiveNow(true);
  const live = deriveLiveHeroState([], session, now);
  const model =
    session?.metadata?.llm_usage?.model || session?.metadata?.model || session?.model || 'Pulse';
  return (
    <div>
      <div className="mb-3 flex items-center justify-between rounded-lg border bg-muted/20 p-3">
        <div className="flex items-center gap-2">
          <ScanSearch className="h-4 w-4 text-violet-500" />
          <span className="font-mono text-[12.5px] font-bold">{model}</span>
        </div>
        <OutcomeChip tone="muted">LLM usage</OutcomeChip>
      </div>
      <div className="space-y-2 text-[12.5px]">
        <RailKV label="elapsed">
          <span className="font-mono">{live.elapsed}</span>
        </RailKV>
        {['Input tokens', 'Output tokens', 'Cached', 'Est. cost'].map((label) => (
          <RailKV key={label} label={label}>
            <SkeletonLine className="h-3 w-20" />
          </RailKV>
        ))}
      </div>
    </div>
  );
}

function LiveReviewPane() {
  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold">
        <FileDiff className="h-3.5 w-3.5 text-sky-500" />
        Drafting review — written after analysis
      </div>
      <div className="mb-3 space-y-2">
        <SkeletonLine className="w-full" />
        <SkeletonLine className="w-[92%]" />
        <SkeletonLine className="w-[60%]" />
      </div>
      <div className="flex items-center gap-2 rounded-lg border bg-muted/20 p-3">
        <Shield className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="text-[12.5px] text-muted-foreground">
          Verdict is withheld until the agent finishes reasoning — Pulse never asserts a verdict
          mid-run.
        </span>
      </div>
    </div>
  );
}

function HeroDriversPanel({ output, verdict, severityCounts, findings }) {
  const mapping = output?.findings?.comment_mapping || {};
  const inlineCount = mapping.inline_comments_count ?? findings.length;
  const suggestedCount = Number(mapping.suggested_changes_count) || 0;
  const errorCount = (severityCounts.error || 0) + (severityCounts.critical || 0);
  const warningCount = (severityCounts.warning || 0) + (severityCounts.major || 0);
  const confidenceWord = output?.confidence || '';
  const confidenceScore = Number(output?.findings?.confidence_score);
  const hasConfidenceScore = Number.isFinite(confidenceScore) && confidenceScore > 0;
  const drivers = [
    findings.length
      ? {
          key: 'findings',
          icon: AlertTriangle,
          label: 'Open findings',
          value: verdict === 'request_changes' ? 'blocking' : `${findings.length} open`,
          tone: verdict === 'request_changes' ? 'err' : 'warn',
        }
      : null,
    isNonEmptyString(output?.findings?.missing_tests)
      ? {
          key: 'tests',
          icon: FlaskConical,
          label: 'Test coverage',
          value: 'missing',
          tone: 'warn',
        }
      : null,
    output?.posted_at
      ? {
          key: 'posted',
          icon: ShieldCheck,
          label: 'Posted to GitHub',
          value: 'done',
          tone: 'ok',
        }
      : null,
  ].filter(Boolean);

  const statTone = {
    err: 'text-rose-600 dark:text-rose-300',
    warn: 'text-amber-600 dark:text-amber-300',
    info: 'text-sky-600 dark:text-sky-300',
    ok: 'text-emerald-600 dark:text-emerald-300',
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm dark:border-white/10 dark:bg-[#0d141d] dark:shadow-none">
      <div className="text-[11px] font-black uppercase tracking-[0.13em] text-muted-foreground">
        Verdict drivers
      </div>
      {confidenceWord || hasConfidenceScore ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {confidenceWord ? (
            <span className="rounded-md border border-border px-2 py-0.5 text-[10px] font-bold capitalize text-muted-foreground dark:border-white/10">
              {confidenceWord}
            </span>
          ) : null}
          {hasConfidenceScore ? (
            <span
              className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300"
              title={output?.findings?.confidence_reasoning || undefined}
            >
              {confidenceScore}/5
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="mt-3 space-y-2.5">
        {drivers.map(({ key, icon: Icon, label, value, tone }) => (
          <div key={key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Icon className="h-4 w-4" />
              {label}
            </span>
            <OutcomeChip tone={tone}>{value}</OutcomeChip>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2 border-t pt-4 dark:border-white/10">
        {[
          ['err', errorCount, 'error'],
          ['warn', warningCount, 'warning'],
          ['info', inlineCount, 'inline'],
          ['ok', suggestedCount, 'suggested'],
        ].map(([tone, value, label]) => (
          <div key={label} className="rounded-xl border px-2 py-2 text-center dark:border-white/10">
            <div className={cn('text-xl font-black leading-none', statTone[tone])}>{value}</div>
            <div className="mt-1 text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
              {label}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function PrReviewHero({ output, usage, session, severityCounts, findings }) {
  if (!output) return null;
  const verdict = output.verdict || '';
  const elapsed = sessionElapsed(session);
  const changedFiles = output.changed_files;
  const tone =
    verdict === 'approve'
      ? 'text-emerald-600 dark:text-emerald-300'
      : verdict === 'comment'
        ? 'text-sky-600 dark:text-sky-300'
        : 'text-rose-600 dark:text-rose-300';

  const clauses = [];
  if (elapsed) clauses.push(elapsed);
  if (typeof changedFiles === 'number' && changedFiles > 0) {
    clauses.push(`${changedFiles} file${changedFiles === 1 ? '' : 's'} changed`);
  }

  return (
    <section className="overflow-hidden rounded-[22px] border border-slate-200 bg-white/90 p-4 shadow-lg shadow-slate-200/50 dark:border-rose-400/20 dark:bg-[#090f17] dark:shadow-2xl dark:shadow-rose-950/25">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_350px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-4 px-1 pt-1">
            <IconChip
              icon={GitPullRequest}
              size="h-14 w-14"
              iconClassName="h-7 w-7"
              className="rounded-2xl border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:border-rose-400/20 dark:bg-rose-400/15 dark:text-rose-200"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <span className={cn('text-[34px] font-black leading-none sm:text-[44px]', tone)}>
                  {verdictWord(verdict)}
                </span>
                <VerdictBadge verdict={verdict} />
              </div>
              {usage?.model || clauses.length ? (
                <div className="mt-1.5 text-[13px] text-muted-foreground">
                  Reviewed by{' '}
                  {usage?.model ? (
                    <span className="font-mono font-bold text-foreground">{usage.model}</span>
                  ) : (
                    <span className="font-mono font-bold text-foreground">Pulse</span>
                  )}
                  {clauses.map((c) => (
                    <span key={c}>
                      <span className="mx-1.5 text-muted-foreground/50">·</span>
                      <span className="font-mono text-foreground">{c}</span>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
          <Walkthrough output={output} embedded />
        </div>

        <HeroDriversPanel
          output={output}
          verdict={verdict}
          severityCounts={severityCounts}
          findings={findings}
        />
      </div>
    </section>
  );
}

// ── Security leg (additive) ──────────────────────────────────────────────────
// Renders the incremental scan report stored under output.findings.security.
// Everything shown here is already redacted by the backend — secret values never
// reach the browser (or the LLM).

function securitySeverityTone(severity) {
  const sev = String(severity || '').toLowerCase();
  if (sev === 'high') return findingTone('error');
  if (sev === 'medium') return findingTone('warning');
  if (sev === 'low') return findingTone('info');
  return findingTone(sev);
}

function SecurityTrustBadge({ report, className }) {
  if (!report) return null;
  const secrets = Number(report.secrets_redacted || report.secrets_found || 0);
  if (secrets > 0 && report.redacted_before_llm) {
    return (
      <div
        className={cn(
          'flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2',
          className
        )}
      >
        <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-emerald-600 dark:text-emerald-400" />
        <div className="min-w-0 text-[11.5px] leading-snug">
          <div className="font-bold text-emerald-700 dark:text-emerald-300">
            {secrets} secret{secrets === 1 ? '' : 's'} detected & redacted before AI analysis
          </div>
          <div className="text-emerald-700/80 dark:text-emerald-300/80">
            No sensitive value left your environment — the LLM only saw masked placeholders.
          </div>
        </div>
      </div>
    );
  }
  if (String(report.status || '') === 'completed') {
    return (
      <div
        className={cn(
          'flex items-center gap-2 rounded-lg border px-3 py-2 text-[11.5px] text-muted-foreground dark:border-white/10',
          className
        )}
      >
        <Shield className="h-3.5 w-3.5 flex-none text-emerald-600 dark:text-emerald-400" />
        Secret scan clean — the diff was verified before AI analysis.
      </div>
    );
  }
  return null;
}

function SecurityTabContent({ report, showLiveShell }) {
  if (!report) {
    return showLiveShell ? (
      <EmptyState icon={Shield} title="Security scan running">
        The incremental secret scan runs in parallel with context building; its report lands here at
        the join.
      </EmptyState>
    ) : (
      <EmptyState icon={Shield} title="No security scan">
        This review ran without the security leg.
      </EmptyState>
    );
  }
  const counts = report.severity_counts || {};
  const scanners = report.scanners || {};
  const rows = Array.isArray(report.findings) ? report.findings : [];
  return (
    <div className="space-y-3">
      <SecurityTrustBadge report={report} />
      <div className="grid grid-cols-3 gap-2">
        <StatTile value={String(report.findings_total ?? rows.length)} label="findings" />
        <StatTile value={String(report.secrets_redacted ?? 0)} label="secrets redacted" />
        <StatTile
          value={String((counts.critical || 0) + (counts.high || 0))}
          label="critical + high"
        />
      </div>
      <div>
        <RailKV label="status">
          <span className="font-mono text-[10.5px]">{report.status || '—'}</span>
        </RailKV>
        <RailKV label="scan mode">
          <span className="font-mono text-[10.5px]">{report.scan_mode || 'incremental'}</span>
        </RailKV>
        {Object.entries(scanners).map(([name, meta]) => (
          <RailKV key={name} label={name}>
            <span className="font-mono text-[10.5px]">
              {String(meta?.status || '—')}
              {meta?.findings != null ? ` · ${meta.findings} finding(s)` : ''}
              {meta?.reason ? ` · ${meta.reason}` : ''}
            </span>
          </RailKV>
        ))}
      </div>
      {rows.length ? (
        <div>
          {rows.map((f, i) => (
            <div
              key={`${f.fingerprint || f.rule_id || 'finding'}-${i}`}
              className="flex items-start gap-2 border-b py-2 last:border-b-0"
            >
              <span
                className={cn(
                  'mt-0.5 flex-none rounded-md border px-1.5 py-0.5 text-[9px] font-bold uppercase',
                  securitySeverityTone(f.severity)
                )}
              >
                {f.severity || 'info'}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-semibold leading-snug text-foreground">
                  {f.title || f.rule_id || 'Security finding'}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-sky-600 dark:text-sky-400">
                  {f.file_path || 'General'}
                  {f.start_line ? `:${f.start_line}` : ''}
                  {f.source ? ` · ${f.source}` : ''}
                </div>
                {f.description ? (
                  <div className="mt-0.5 text-[10.5px] text-muted-foreground">{f.description}</div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState icon={ShieldCheck} title="No security findings">
          The incremental scan found no issues in the changed files.
        </EmptyState>
      )}
    </div>
  );
}

function ReviewProgressPanel({ stages, doneCount, runningStage, sessionActive, output, session }) {
  const postingSkipped = isReviewPostingSkipped(output);
  const publishedReviewUrl = output?.evidence_refs?.github_review_url || '';
  const prUrl = output?.pr_url || session?.pr_url || '';
  const reviewUrl = postingSkipped ? prUrl : publishedReviewUrl || prUrl;
  const prNumber = output?.pr_number ?? session?.pr_number;
  const displayStages = postingSkipped
    ? stages.map((stage) => (stage.key === 'post' ? { ...stage, label: 'Stored' } : stage))
    : stages;

  return (
    <section className="rounded-xl border bg-background shadow-sm dark:border-white/10 dark:bg-white/[0.035] dark:shadow-none">
      <RailStepper
        label="Review progress"
        meta={
          sessionActive
            ? `${doneCount} / ${displayStages.length} · ${runningStage ? runningStage.label.toLowerCase() : 'working'}`
            : `${doneCount} / ${displayStages.length} done`
        }
        steps={displayStages}
      />
      {output?.findings?.security ? (
        <div className="border-t px-4 pt-3 dark:border-white/10">
          <SecurityTrustBadge report={output.findings.security} className="mb-3" />
        </div>
      ) : null}
      <div className="border-t p-4 dark:border-white/10">
        {reviewUrl ? (
          <a
            href={reviewUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-black text-primary-foreground shadow-sm transition hover:bg-primary/90"
          >
            <GitPullRequest className="h-4 w-4" />
            {postingSkipped
              ? `Open PR${prNumber ? ` #${prNumber}` : ''}`
              : `Open review on PR${prNumber ? ` #${prNumber}` : ''}`}
          </a>
        ) : (
          <div className="rounded-lg border border-dashed px-3 py-3 text-center text-xs text-muted-foreground dark:border-white/10">
            {postingSkipped
              ? 'GitHub posting was skipped; the generated review is stored in Pulse.'
              : 'Review link appears after posting completes.'}
          </div>
        )}
      </div>
    </section>
  );
}

// ── F04 · Posted-review outcome bar ──────────────────────────────────────────
function PrReviewOutcomeBar({
  output,
  session,
  severityCounts,
  findings,
  className,
  showCta = true,
}) {
  const [open, setOpen] = useState(false);
  if (!output) return null;

  const verdict = output.verdict || '';
  const postingSkipped = isReviewPostingSkipped(output);
  const posted = Boolean(output.posted_at) && !postingSkipped;
  const f = output.findings || {};
  const reviewUrl =
    (postingSkipped ? '' : output.evidence_refs?.github_review_url) ||
    output.pr_url ||
    session?.pr_url ||
    '';
  const prNumber = output.pr_number ?? session?.pr_number;
  const reviewState = output.evidence_refs?.github_review_state;
  const decisionReasoning = f.decision_reasoning;
  const fallbackHeadline = `Review ${
    verdict ? `verdict: ${verdict.replace('_', ' ')}` : 'completed'
  } — ${findings.length} finding${findings.length === 1 ? '' : 's'}.`;
  const postedSummary = isNonEmptyString(decisionReasoning)
    ? decisionReasoning
    : posted
      ? `Review posted to GitHub with verdict ${verdict ? verdict.replace('_', ' ') : 'complete'}.`
      : fallbackHeadline;

  return (
    <div
      className={cn(
        'rounded-xl border bg-background p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.035] dark:shadow-none',
        className
      )}
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            <MessageSquareText className="h-3.5 w-3.5" />
            {postingSkipped ? 'Dry-run review · TL;DR' : 'Posted review · TL;DR'}
            {posted ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-emerald-700 dark:text-emerald-300"
                title={new Date(output.posted_at).toLocaleString()}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                posted to GitHub
              </span>
            ) : null}
            {postingSkipped ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-sky-700 dark:text-sky-300">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                GitHub post skipped
              </span>
            ) : null}
            {reviewState ? (
              <span className="font-mono text-[10px] normal-case tracking-normal text-muted-foreground/80">
                {reviewState}
              </span>
            ) : null}
          </div>

          <p className="m-0 max-w-[760px] text-[13px] leading-relaxed text-foreground">
            {postedSummary}
          </p>

          {open && isNonEmptyString(output.summary) && output.summary !== postedSummary ? (
            <div className="mt-2.5 max-w-[760px] whitespace-pre-line rounded-lg border bg-muted/20 p-3 text-[12px] leading-relaxed text-muted-foreground">
              {output.summary}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {verdict ? (
              <OutcomeChip tone={verdict === 'approve' ? 'ok' : 'warn'}>
                verdict · {verdict.replace('_', ' ')}
              </OutcomeChip>
            ) : null}
            {Object.entries(severityCounts).map(([sev, n]) => (
              <OutcomeChip key={sev} tone={severityChipTone(sev)}>
                {n} {sev}
              </OutcomeChip>
            ))}
            {posted ? (
              <OutcomeChip tone="ok">
                <Check className="h-3 w-3" /> posted
              </OutcomeChip>
            ) : null}
            {isNonEmptyString(output.summary) && output.summary !== postedSummary ? (
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold text-muted-foreground hover:bg-muted/40"
              >
                {open ? 'Less' : 'More'}
                <ChevronDown className={cn('h-3 w-3 transition-transform', open && 'rotate-180')} />
              </button>
            ) : null}
          </div>
        </div>

        {showCta && reviewUrl ? (
          <div className="flex items-start lg:w-[220px]">
            <a
              href={reviewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-primary px-3 text-[12.5px] font-bold text-primary-foreground hover:bg-primary/90"
            >
              <GitPullRequest className="h-4 w-4" />
              {posted ? `Open review on PR${prNumber ? ` #${prNumber}` : ''}` : 'Open PR'}
            </a>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ── F11 · Inline GitHub findings ─────────────────────────────────────────────
function InlineFindingCard({
  finding,
  onGenerateFix,
  fixingFindingID,
  onSubmitFeedback,
  feedbackState = {},
}) {
  const f = finding;
  const canFix =
    f.finding_id && (f.fix_mode === 'fix_session' || f.fix_mode === 'suggestion') && onGenerateFix;
  const hasSuggestion = f.fix_mode === 'suggestion' && isNonEmptyString(f.suggested_change);
  const canSubmitFeedback = f.finding_id && onSubmitFeedback;
  const feedbackEntries = feedbackEntriesFromState(feedbackState);
  const visibleFeedbackEntries = feedbackEntries.slice(-4);

  return (
    <div className="overflow-hidden rounded-xl border bg-background shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/20 px-4 py-2.5">
        <span
          className={cn(
            'rounded-md border px-1.5 py-0.5 text-[9px] font-bold uppercase',
            findingTone(f.severity)
          )}
        >
          {f.severity || 'warning'}
        </span>
        <span className="font-mono text-[11px] text-sky-600 dark:text-sky-400">
          {f.path || 'General'}
          {f.line ? `:${f.line}` : ''}
        </span>
        {f.side ? (
          <span className="rounded border border-border px-1 py-0 text-[9px] font-bold uppercase text-muted-foreground">
            {f.side}
          </span>
        ) : null}
        {f.confidence ? (
          <span className="text-[10px] text-muted-foreground">· {f.confidence} confidence</span>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {canSubmitFeedback
            ? FINDING_FEEDBACK_ACTIONS.map(({ action, label, icon: Icon }) => {
                const state = feedbackState[action];
                const recorded =
                  state?.status === 'recorded' ||
                  recordedHistoryFromState(action, state).length > 0;
                const recording = state?.status === 'recording';
                return (
                  <button
                    key={action}
                    type="button"
                    onClick={() => onSubmitFeedback(f, action)}
                    disabled={recording}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold text-muted-foreground hover:bg-muted/40 disabled:opacity-60',
                      recorded &&
                        'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    )}
                    title={recorded ? `Add another ${label} feedback` : label}
                  >
                    {recorded ? <Check className="h-3 w-3" /> : <Icon className="h-3 w-3" />}
                    {recording ? 'Recording...' : recorded ? 'Add again' : label}
                  </button>
                );
              })
            : null}
          {canFix ? (
            <button
              type="button"
              onClick={() => onGenerateFix(f)}
              disabled={fixingFindingID === f.finding_id}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold text-muted-foreground hover:bg-muted/40 disabled:opacity-50"
            >
              <Wrench className="h-3 w-3" />
              {fixingFindingID === f.finding_id ? 'Starting...' : 'Generate fix'}
            </button>
          ) : null}
        </div>
      </div>

      <div className="px-4 py-3">
        {feedbackEntries.length ? (
          <div className="mb-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
            <div className="flex items-center gap-1">
              <Check className="h-3 w-3" />
              Captured feedback · {feedbackEntries.length}{' '}
              {feedbackEntries.length === 1 ? 'entry' : 'entries'}
            </div>
            <div className="mt-1 space-y-0.5 font-medium text-emerald-800 dark:text-emerald-200">
              {visibleFeedbackEntries.map((entry, index) => {
                const actor = shortFeedbackActor(entry.actor);
                const recordedAt = formatFeedbackRecordedAt(entry.recorded_at);
                return (
                  <div
                    key={`${entry.event_id || entry.recorded_at || entry.action}-${index}`}
                    className="flex flex-wrap items-center gap-x-1 gap-y-0"
                  >
                    <span>{feedbackActionLabel(entry.action)}</span>
                    {actor ? <span>· {actor}</span> : null}
                    {recordedAt ? <span>· {recordedAt}</span> : null}
                    {entry.message ? <span>- {entry.message}</span> : null}
                  </div>
                );
              })}
              {feedbackEntries.length > visibleFeedbackEntries.length ? (
                <div>
                  +{feedbackEntries.length - visibleFeedbackEntries.length} earlier{' '}
                  {feedbackEntries.length - visibleFeedbackEntries.length === 1
                    ? 'entry'
                    : 'entries'}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        <p className="m-0 whitespace-pre-wrap text-[12.5px] leading-relaxed text-foreground/90">
          {f.body || 'Finding'}
        </p>

        {hasSuggestion ? (
          <div className="mt-2.5 overflow-hidden rounded-lg border border-emerald-500/30 bg-emerald-500/5">
            <div className="border-b border-emerald-500/20 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Suggested change
            </div>
            <pre className="overflow-x-auto px-3 py-2 font-mono text-[11px] leading-relaxed text-foreground">
              <code>{f.suggested_change}</code>
            </pre>
          </div>
        ) : null}

        {f.fix_mode === 'fix_session' && isNonEmptyString(f.fix_prompt) ? (
          <div className="mt-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11.5px] leading-relaxed text-amber-800 dark:text-amber-200">
            {f.fix_prompt}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function InlineFindingsSection({
  findings,
  severityCounts,
  output,
  onGenerateFix,
  fixingFindingID,
  onSubmitFeedback,
  feedbackByFinding = {},
}) {
  if (!findings.length) return null;

  const mapping = output?.findings?.comment_mapping || {};
  const suggested = Number(mapping.suggested_changes_count) || 0;
  const suggestionMapping = mapping.suggestion_mapping || {};
  const skipped = Number(suggestionMapping.skipped) || 0;
  const skippedReasons = Object.keys(suggestionMapping.skipped_reasons || {});

  return (
    <div className="rounded-xl border bg-background p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-[15px] font-bold">Inline findings</span>
        <span className="text-xs text-muted-foreground">— as they appear on the GitHub diff</span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {Object.entries(severityCounts).map(([sev, n]) => (
            <OutcomeChip key={sev} tone={severityChipTone(sev)}>
              {n} {sev}
            </OutcomeChip>
          ))}
          {suggested >= 1 ? (
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold text-muted-foreground hover:bg-muted/40"
            >
              <Check className="h-3 w-3" /> Commit all
            </button>
          ) : null}
        </div>
      </div>

      {skipped > 0 && suggested === 0 ? (
        <div className="mb-3 text-[11.5px] text-muted-foreground">
          No one-click suggestions — {skipped} finding{skipped === 1 ? '' : 's'} require a fix
          session{skippedReasons.length ? ` (${skippedReasons.join(', ')})` : ''}.
        </div>
      ) : null}

      <div className="space-y-3">
        {findings.map((f, i) => (
          <InlineFindingCard
            key={f.finding_id || `${f.path}-${f.line}-${i}`}
            finding={f}
            onGenerateFix={onGenerateFix}
            fixingFindingID={fixingFindingID}
            onSubmitFeedback={onSubmitFeedback}
            feedbackState={feedbackByFinding[f.finding_id] || {}}
          />
        ))}
      </div>
    </div>
  );
}

// ── F08 · Files tab — bespoke changed-file row ───────────────────────────────
function FileDiffRow({ file, overview, findingCount }) {
  const tag = fileStatusTag(file.status);
  const deletions = Number(file.deletions) || 0;
  return (
    <div className="min-w-0 overflow-hidden border-b py-1.5 last:border-b-0">
      <div className="flex min-w-0 items-start gap-2 text-[11px]">
        <span
          className={cn(
            'mt-0.5 flex-none rounded border px-1.5 py-0 text-[9px] font-bold uppercase',
            tag.cls
          )}
        >
          {tag.label}
        </span>
        <span
          className="min-w-0 flex-1 break-all font-mono text-[10.5px] leading-5 text-sky-600 dark:text-sky-400"
          title={file.filename}
        >
          {file.filename}
        </span>
        {typeof file.additions === 'number' ? (
          <span className="flex-none font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
            +{file.additions}
          </span>
        ) : null}
        {deletions > 0 ? (
          <span className="flex-none font-mono text-[10px] text-rose-600 dark:text-rose-400">
            −{deletions}
          </span>
        ) : null}
        {findingCount > 0 ? (
          <span
            className="flex-none rounded-full bg-rose-500/10 px-1.5 py-0 text-[9px] font-bold text-rose-600 dark:text-rose-400"
            title={`${findingCount} finding(s)`}
          >
            {findingCount}
          </span>
        ) : null}
      </div>
      {overview ? (
        <div
          className={cn(
            'mt-0.5 min-w-0 pl-7 text-[10.5px] leading-relaxed text-muted-foreground',
            WRAPPED_PROSE_CLASS
          )}
        >
          {overview}
        </div>
      ) : null}
    </div>
  );
}

function FilesTabContent({ output }) {
  const [showAllContext, setShowAllContext] = useState(false);

  const evidenceFiles = Array.isArray(output?.evidence_refs?.files)
    ? output.evidence_refs.files
    : [];
  const findingsFiles = Array.isArray(output?.findings?.files) ? output.findings.files : [];
  const overviewByName = new Map(findingsFiles.map((x) => [x.filename, x.overview]));

  const findingCountByPath = useMemo(() => {
    const comments = output?.findings?.comments;
    const map = new Map();
    if (Array.isArray(comments)) {
      comments.forEach((c) => {
        if (c?.path) map.set(c.path, (map.get(c.path) || 0) + 1);
      });
    }
    return map;
  }, [output]);

  const contextFiles = Array.isArray(output?.evidence_refs?.context_files)
    ? output.evidence_refs.context_files
    : [];
  const changedNames = new Set(evidenceFiles.map((f) => f.filename));
  const extraContext = contextFiles.filter((p) => !changedNames.has(p));

  const hasChanged = evidenceFiles.length > 0;
  const hasFindingsFiles = findingsFiles.length > 0;

  if (!hasChanged && !hasFindingsFiles) {
    return (
      <EmptyState icon={PackageOpen} title="No changed files recorded">
        Changed files appear here once the diff is fetched.
      </EmptyState>
    );
  }

  return (
    <div className="min-w-0">
      <SecHeader>
        Changed files · {hasChanged ? evidenceFiles.length : findingsFiles.length}
      </SecHeader>
      {hasChanged ? (
        evidenceFiles.map((file) => (
          <FileDiffRow
            key={file.filename}
            file={file}
            overview={overviewByName.get(file.filename)}
            findingCount={findingCountByPath.get(file.filename) || 0}
          />
        ))
      ) : (
        <div>
          <div className="mb-1 text-[10.5px] text-muted-foreground">
            diff line counts unavailable
          </div>
          {findingsFiles.map((file) => (
            <FileDiffRow
              key={file.filename}
              file={{ filename: file.filename }}
              overview={file.overview}
              findingCount={findingCountByPath.get(file.filename) || 0}
            />
          ))}
        </div>
      )}

      {extraContext.length ? (
        <div className="mt-3">
          <SecHeader>Retrieval context · {extraContext.length} files</SecHeader>
          <p className="m-0 mb-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
            Files Pulse read to ground the review — not part of the diff.
          </p>
          {(showAllContext ? extraContext : extraContext.slice(0, 12)).map((p) => (
            <FileRow key={p} path={p} dotClassName="bg-violet-500" />
          ))}
          {extraContext.length > 12 ? (
            <button
              type="button"
              onClick={() => setShowAllContext((v) => !v)}
              className="mt-1.5 text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              {showAllContext ? 'Show less' : `Show all ${extraContext.length}`}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ── F12 · Review narrative blocks ────────────────────────────────────────────
function NarrativeBlock({ icon: Icon, label, text, tone }) {
  return (
    <div>
      <div className="mb-1.5 mt-3 flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.13em] text-muted-foreground first:mt-0">
        {Icon ? (
          <Icon
            className={cn('h-3 w-3', tone === 'warn' ? 'text-amber-600 dark:text-amber-400' : '')}
          />
        ) : null}
        {label}
      </div>
      <p
        className={cn(
          'm-0 whitespace-pre-line text-[11.5px] leading-relaxed text-foreground/85',
          WRAPPED_PROSE_CLASS
        )}
      >
        {text}
      </p>
    </div>
  );
}

function RecordedFeedbackSection({ events = [] }) {
  const feedbackEvents = normalizeRecordedFeedbackEvents(events);
  if (!feedbackEvents.length) return null;
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border bg-background shadow-sm dark:border-white/10 dark:bg-[#0b1118] dark:shadow-2xl dark:shadow-black/25">
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-4 dark:border-white/10">
        <MessageSquareText className="h-4 w-4 text-muted-foreground" />
        <div className="min-w-0">
          <h2 className="m-0 text-lg font-black leading-tight">Recorded feedback</h2>
          <p className="m-0 text-[11px] text-muted-foreground">
            {feedbackEvents.length} {feedbackEvents.length === 1 ? 'reply' : 'replies'}
          </p>
        </div>
      </div>
      <div className="divide-y dark:divide-white/10">
        {feedbackEvents.map((event) => {
          const recordedAt = formatFeedbackRecordedAt(event.created_at);
          const actor = shortFeedbackActor(event.actor);
          const sourceSession = shortFeedbackSessionID(event.source_session_id);
          const sourcePR =
            Number(event.source_pr_number) > 0 ? `PR #${event.source_pr_number}` : '';
          const commentID =
            Number(event.in_reply_to_comment_id) > 0
              ? `comment ${event.in_reply_to_comment_id}`
              : '';
          const meta = [
            event.finding_id,
            sourcePR,
            sourceSession ? `session ${sourceSession}` : '',
            commentID,
            recordedAt,
          ].filter(Boolean);
          return (
            <article key={event.id} className="min-w-0 px-4 py-3">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <OutcomeChip tone={feedbackOutcomeTone(event.classification)}>
                  {event.classification || event.action || 'feedback'}
                </OutcomeChip>
                {event.sentiment ? (
                  <OutcomeChip tone={feedbackOutcomeTone(event.sentiment)}>
                    {event.sentiment}
                  </OutcomeChip>
                ) : null}
                {event.action ? (
                  <OutcomeChip>{feedbackActionLabel(event.action)}</OutcomeChip>
                ) : null}
                {actor ? (
                  <span className="text-[10px] font-semibold text-muted-foreground">
                    by {actor}
                  </span>
                ) : null}
              </div>
              <p
                className={cn(
                  'm-0 whitespace-pre-line text-[12.5px] leading-relaxed text-foreground/90',
                  WRAPPED_PROSE_CLASS
                )}
              >
                {event.reply_text}
              </p>
              {meta.length ? (
                <div
                  className={cn(
                    'mt-2 font-mono text-[10px] leading-relaxed text-muted-foreground',
                    WRAPPED_PROSE_CLASS
                  )}
                >
                  {meta.join(' · ')}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

// PR-review run page body, per prototypes/aziron-pulse-pr-review-v2. Honest single-repo
// surface — NO fabricated cross-repo blast radius. Every value binds to a real field on
// the GET /pr-review `output` or session.metadata.llm_usage.
export default function PulsePrReviewRunDetail({
  session,
  sessionId,
  events,
  output,
  contextBundles = [],
  feedbackEvents = [],
  sessionActive,
  onGenerateFix,
  fixingFindingID,
  onSubmitFeedback,
  onRetrigger,
  retriggering,
}) {
  const [feedbackByFinding, setFeedbackByFinding] = useState({});
  const stages = useMemo(
    () =>
      derivePrReviewStages(events, session, output).map((s) => ({
        ...s,
        icon: STAGE_ICONS[s.key],
      })),
    [events, session, output]
  );
  const doneCount = stages.filter((s) => s.state === 'done' || s.state === 'warn').length;
  const runningStage = stages.find((s) => s.state === 'running');

  const findings = useMemo(() => {
    const comments = output?.findings?.comments;
    const list = Array.isArray(comments) ? [...comments] : [];
    list.sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9));
    return list;
  }, [output]);

  useEffect(() => {
    const captured = feedbackStateFromFindings(findings);
    if (!Object.keys(captured).length) return;
    setFeedbackByFinding((prev) => mergeFeedbackState(prev, captured));
  }, [findings]);

  const severityCounts = useMemo(() => {
    const counts = {};
    findings.forEach((f) => {
      const key = f.severity || 'info';
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [findings]);

  const usage = session?.metadata?.llm_usage || null;
  const verdict = output?.verdict || '';
  const reviewFailed = !output && isFailedReview(session, events);
  const showLiveShell = sessionActive && !output;

  const reviewNarrative = useMemo(() => {
    const f = output?.findings || {};
    return [
      { key: 'what_changed', icon: FileDiff, label: 'What changed', text: f.what_changed },
      { key: 'correctness', icon: CheckCircle2, label: 'Correctness', text: f.correctness },
      { key: 'completeness', icon: ListChecks, label: 'Completeness', text: f.completeness },
      { key: 'risks', icon: AlertTriangle, label: 'Risks', text: f.risks, tone: 'warn' },
      { key: 'missing_tests', icon: FlaskConical, label: 'Missing tests', text: f.missing_tests },
      {
        key: 'decision_reasoning',
        icon: GitPullRequest,
        label: 'Why this verdict',
        text: f.decision_reasoning,
      },
      {
        key: 'confidence_reasoning',
        icon: Gauge,
        label: Number.isFinite(Number(f.confidence_score))
          ? `Confidence rationale · ${Number(f.confidence_score)}/5`
          : 'Confidence rationale',
        text: f.confidence_reasoning,
      },
      { key: 'follow_up', icon: ArrowRightCircle, label: 'Follow-up', text: f.follow_up },
    ].filter((b) => isNonEmptyString(b.text));
  }, [output]);

  const sandboxObservations = useMemo(() => {
    const obs = output?.findings?.sandbox_observations;
    return Array.isArray(obs) ? obs.filter(isNonEmptyString) : [];
  }, [output]);

  const sequenceDiagram = (output?.findings?.sequence_diagram || '').trim();
  const hasSequence = sequenceDiagram.length > 0;
  const submitFindingFeedback = useCallback(
    async (finding, action) => {
      if (!finding?.finding_id || !onSubmitFeedback) return;
      const findingID = finding.finding_id;
      setFeedbackByFinding((prev) => ({
        ...prev,
        [findingID]: {
          ...(prev[findingID] || {}),
          [action]: { ...(prev[findingID]?.[action] || {}), status: 'recording' },
        },
      }));
      try {
        const ack = await onSubmitFeedback(finding, action);
        const entry = normalizeFeedbackEntry(action, {
          status: 'recorded',
          action: ack?.action || action,
          message: ack?.message || 'Feedback recorded',
          category: ack?.category || finding.category,
          recorded_at: ack?.recorded_at,
          event_id: ack?.event_id,
          rule_id: ack?.rule_id,
          actor: ack?.actor,
        });
        setFeedbackByFinding((prev) => ({
          ...prev,
          [findingID]: {
            ...(prev[findingID] || {}),
            [action]: appendFeedbackState(prev[findingID]?.[action], entry),
          },
        }));
      } catch (error) {
        setFeedbackByFinding((prev) => ({
          ...prev,
          [findingID]: {
            ...(prev[findingID] || {}),
            [action]: {
              ...(prev[findingID]?.[action] || {}),
              status: 'error',
              message: error?.message || 'Feedback failed',
            },
          },
        }));
      }
    },
    [onSubmitFeedback]
  );

  const tabs = [
    {
      id: 'findings',
      label: 'Findings',
      content: findings.length ? (
        <div>
          {findings.map((f, i) => {
            const canFix =
              f.finding_id && (f.fix_mode === 'fix_session' || f.fix_mode === 'suggestion');
            return (
              <div
                key={f.finding_id || `${f.path}-${f.line}-${i}`}
                className="flex items-start gap-2 border-b py-2 last:border-b-0"
              >
                <span
                  className={cn(
                    'mt-0.5 flex-none rounded-md border px-1.5 py-0.5 text-[9px] font-bold uppercase',
                    findingTone(f.severity)
                  )}
                >
                  {f.severity || 'info'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-semibold leading-snug text-foreground">
                    {headlineOf(f.body) || 'Finding'}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-sky-600 dark:text-sky-400">
                    {f.path || 'General'}
                    {f.line ? `:${f.line}` : ''}
                  </div>
                </div>
                {canFix && onGenerateFix ? (
                  <button
                    type="button"
                    onClick={() => onGenerateFix(f)}
                    disabled={fixingFindingID === f.finding_id}
                    className="flex-none rounded-md border px-1.5 py-1 text-[10px] font-bold text-muted-foreground hover:bg-muted/40 disabled:opacity-50"
                    title="Generate fix"
                  >
                    <Wrench className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : showLiveShell ? (
        <LiveFindingsPane session={session} events={events} />
      ) : reviewFailed ? (
        <EmptyState icon={AlertTriangle} title="Review failed">
          Pulse stopped before producing confirmed findings. See the timeline for the failing event.
        </EmptyState>
      ) : !sessionActive && output ? (
        <EmptyState icon={FileSearch} title="No findings">
          The review completed without actionable findings
          {output.verdict === 'approve' ? ' — approved clean.' : '.'}
        </EmptyState>
      ) : (
        <EmptyState icon={FileSearch} title="No findings yet">
          Confirmed findings land here as the diff is analyzed.
        </EmptyState>
      ),
    },
    {
      id: 'files',
      label: 'Files',
      content: output ? (
        <FilesTabContent output={output} />
      ) : showLiveShell ? (
        <LiveFilesPane events={events} />
      ) : (
        <EmptyState icon={PackageOpen} title="No files recorded yet">
          Changed files appear here once the diff is fetched.
        </EmptyState>
      ),
    },
    // Security tab is additive: only rendered when this session actually ran the
    // security leg (a report exists, or security.* events streamed live).
    ...(output?.findings?.security ||
    (events || []).some((e) => /^security\./.test(e?.event_type || ''))
      ? [
          {
            id: 'security',
            label: 'Security',
            content: (
              <SecurityTabContent
                report={output?.findings?.security}
                showLiveShell={showLiveShell}
              />
            ),
          },
        ]
      : []),
    {
      id: 'tokens',
      label: 'Tokens',
      content: usage ? (
        <div>
          {usage.model ? (
            <div className="mb-2 font-mono text-[11px] font-bold text-foreground">
              {usage.model}
            </div>
          ) : null}
          <div className="grid grid-cols-3 gap-2">
            <StatTile value={formatTokens(usage.input_tokens)} label="tokens in" />
            <StatTile value={formatTokens(usage.output_tokens)} label="tokens out" />
            <StatTile value={formatCostUsd(usage.cost_usd)} label="est. spend" />
          </div>
          <div className="mt-2">
            <RailKV label="model">
              <span className="font-mono text-[10.5px]">{usage.model || '—'}</span>
            </RailKV>
            <RailKV label="provider">{usage.provider || '—'}</RailKV>
            <RailKV label="requests">{usage.requests || 1}</RailKV>
            <RailKV label="cache read">{formatTokens(usage.cache_read_tokens)}</RailKV>
            <RailKV label="cache write">{formatTokens(usage.cache_write_tokens)}</RailKV>
          </div>
        </div>
      ) : showLiveShell ? (
        <LiveTokensPane session={session} />
      ) : (
        <EmptyState icon={FlaskConical} title="No usage recorded yet">
          Token usage lands here after the first LLM call completes.
        </EmptyState>
      ),
    },
    {
      id: 'review',
      label: 'Review',
      content: output ? (
        <div className={cn('min-w-0 space-y-1 text-xs leading-relaxed', WRAPPED_PROSE_CLASS)}>
          <div className="flex items-center gap-2">
            <SecHeader className="m-0">Verdict</SecHeader>
            <VerdictBadge verdict={verdict} />
          </div>
          {output.summary ? (
            <>
              <SecHeader>Summary</SecHeader>
              <p className={cn('m-0 text-foreground/85', WRAPPED_PROSE_CLASS)}>{output.summary}</p>
            </>
          ) : null}
          <div className="mt-2">
            <RailKV label="review status">{output.review_status || 'draft'}</RailKV>
            {output.posted_at ? (
              <RailKV label="posted">{new Date(output.posted_at).toLocaleString()}</RailKV>
            ) : null}
            <RailKV label="inline comments">
              {output?.findings?.comment_mapping?.inline_comments_count ?? findings.length}
            </RailKV>
            <RailKV label="suggested changes">
              {output?.findings?.comment_mapping?.suggested_changes_count ?? 0}
            </RailKV>
          </div>
          {reviewNarrative.length ? (
            <div className="mt-2">
              <SecHeader>Review narrative</SecHeader>
              {reviewNarrative.map((b) => (
                <NarrativeBlock
                  key={b.key}
                  icon={b.icon}
                  label={b.label}
                  text={b.text}
                  tone={b.tone}
                />
              ))}
            </div>
          ) : null}
          {sandboxObservations.length ? (
            <div className="mt-2">
              <SecHeader>Sandbox observations</SecHeader>
              <ul
                className={cn(
                  'm-0 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-muted-foreground',
                  WRAPPED_PROSE_CLASS
                )}
              >
                {sandboxObservations.map((obs, i) => (
                  <li key={i}>{obs}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {isNonEmptyString(output?.findings?.note) ? (
            <p
              className={cn(
                'mt-3 border-t pt-2 text-[10.5px] italic leading-relaxed text-muted-foreground/80',
                WRAPPED_PROSE_CLASS
              )}
            >
              {output.findings.note}
            </p>
          ) : null}
        </div>
      ) : showLiveShell ? (
        <LiveReviewPane />
      ) : (
        <EmptyState icon={FileDiff} title="No review yet">
          The review body renders here once it&apos;s composed.
        </EmptyState>
      ),
    },
    ...(hasSequence
      ? [
          {
            id: 'sequence',
            label: 'Sequence',
            content: (
              <div className="min-w-0">
                <SecHeader>Sequence diagram</SecHeader>
                <div className="pulse-sequence-diagram min-w-0 overflow-hidden rounded-xl border border-border bg-white p-2 dark:border-white/10 dark:bg-[#071019]">
                  <Streamdown className="prose prose-sm max-w-none text-xs leading-5 text-muted-foreground dark:prose-invert prose-pre:my-1.5">
                    {sequenceDiagram.startsWith('```')
                      ? sequenceDiagram
                      : '```mermaid\n' + sequenceDiagram + '\n```'}
                  </Streamdown>
                </div>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-full bg-background text-foreground dark:bg-[#05070d]">
      <PrReviewPageHeader
        session={session}
        output={output}
        onRetrigger={onRetrigger}
        retriggering={retriggering}
      />

      <div className="mx-auto w-full max-w-[1880px] space-y-5 px-5 pb-8 sm:px-7 lg:px-8">
        {showLiveShell ? (
          <ActivePrReviewHero session={session} events={events} />
        ) : output ? (
          <PrReviewHero
            output={output}
            usage={usage}
            session={session}
            severityCounts={severityCounts}
            findings={findings}
          />
        ) : reviewFailed ? (
          <FailedPrReviewHero session={session} events={events} />
        ) : null}

        {showLiveShell ? (
          <LiveAnalysisStrip session={session} events={events} />
        ) : (
          <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_430px]">
            {output ? (
              <PrReviewOutcomeBar
                output={output}
                session={session}
                severityCounts={severityCounts}
                findings={findings}
                showCta={false}
              />
            ) : reviewFailed ? (
              <FailedAnalysisStrip session={session} events={events} />
            ) : (
              <div className="rounded-xl border bg-background p-4 text-sm text-muted-foreground shadow-sm dark:border-white/10 dark:bg-white/[0.035] dark:shadow-none">
                Reviewing... findings appear here as they are confirmed.
              </div>
            )}
            <ReviewProgressPanel
              stages={stages}
              doneCount={doneCount}
              runningStage={runningStage}
              sessionActive={sessionActive}
              output={output}
              session={session}
            />
          </div>
        )}

        {output ? <PrReviewReadinessPanel output={output} /> : null}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_430px]">
          {/* ── left · timeline ── */}
          <section
            className={cn(
              'flex flex-col overflow-hidden rounded-2xl border bg-background p-4 shadow-sm dark:border-white/10 dark:bg-[#0b1118] dark:shadow-2xl dark:shadow-black/25',
              sessionActive
                ? 'max-h-[78vh] min-h-[440px]'
                : 'max-h-[640px] min-h-[360px] lg:max-h-[620px]'
            )}
          >
            <PulseTimeline
              events={events}
              sessionId={sessionId}
              session={session}
              active={sessionActive}
              sessionStatus={session.status}
              steerEnabled={false}
              extraViews={[
                {
                  value: 'audit',
                  label: 'Context audit',
                  render: () => (
                    <PulseRcaContextAudit
                      events={events}
                      contextBundles={contextBundles}
                      variant="pr_review"
                      output={output}
                    />
                  ),
                },
              ]}
            />
          </section>

          {/* ── right · review detail rail ── */}
          <RailCard
            className={cn(
              'max-lg:order-first',
              !sessionActive && 'lg:static lg:h-auto lg:max-h-none'
            )}
            panelClassName={cn(
              'rounded-2xl dark:border-white/10 dark:bg-[#0b1118] dark:shadow-2xl dark:shadow-black/25',
              !sessionActive && 'lg:max-h-[620px]'
            )}
          >
            <div className="flex items-center gap-3 border-b px-4 py-4 dark:border-white/10">
              <MessageSquareText className="h-4 w-4 text-muted-foreground" />
              <div>
                <div className="text-lg font-black leading-tight">Review detail</div>
                {sessionActive && !output ? (
                  <div className="text-[11px] text-muted-foreground">In progress</div>
                ) : reviewFailed ? (
                  <div className="text-[11px] text-rose-600 dark:text-rose-300">Failed</div>
                ) : null}
              </div>
            </div>
            <RailTabs tabs={tabs} />
          </RailCard>
        </div>

        {/* ── cross-repo blast radius (full width; visible while running) ── */}
        <PulseCrossRepoImpact output={output} sessionActive={sessionActive} events={events} />

        <RecordedFeedbackSection events={feedbackEvents} />

        {/* ── inline GitHub findings (bottom, gated on output) ── */}
        {output ? (
          <InlineFindingsSection
            findings={findings}
            severityCounts={severityCounts}
            output={output}
            onGenerateFix={onGenerateFix}
            fixingFindingID={fixingFindingID}
            onSubmitFeedback={submitFindingFeedback}
            feedbackByFinding={feedbackByFinding}
          />
        ) : null}
      </div>
    </div>
  );
}
