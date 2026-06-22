import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightCircle,
  CheckCircle2,
  Check,
  ChevronDown,
  FileDiff,
  FileSearch,
  FlaskConical,
  Gauge,
  Gavel,
  GitPullRequest,
  ListChecks,
  Layers,
  MessageSquareText,
  PackageOpen,
  ScrollText,
  Send,
  Shield,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { Streamdown } from 'streamdown';

import PulseCrossRepoImpact from '@/components/pulse/PulseCrossRepoImpact';
import PulseRcaContextAudit from '@/components/pulse/PulseRcaContextAudit';
import PulseTimeline from '@/components/pulse/PulseTimeline';
import { EmptyState, IconChip, VerdictBadge } from '@/components/pulse/atoms';
import {
  EvidenceBlock,
  FileRow,
  OutcomeChip,
  RailCard,
  RailKV,
  RailStepper,
  RailSummary,
  RailTabs,
  SecHeader,
  StatTile,
  formatCostUsd,
  formatTokens,
} from '@/components/pulse/RunRail';
import { findingTone, verdictLabel, verdictTone } from '@/lib/pulse/format';
import { derivePrReviewStages } from '@/lib/pulse/runStages';
import { cn } from '@/lib/utils';

const STAGE_ICONS = {
  metadata: GitPullRequest,
  context: Layers,
  analyze: FileSearch,
  findings: AlertTriangle,
  post: Send,
};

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

const baseName = (p) =>
  String(p || '')
    .split('/')
    .pop() || String(p || '');

// ── F01 · Verdict hero ───────────────────────────────────────────────────────
// Big verdict wordmark + reviewer/elapsed/changed-files sub-line. Every clause is
// gated on its real backing field; an unknown verdict degrades to a neutral REVIEW.
function VerdictHero({ output, usage, session }) {
  if (!output) return null;
  const verdict = output.verdict || '';
  const tone = verdictTone[verdict];
  const wordmark = verdict
    ? verdict === 'request_changes'
      ? 'REQUEST CHANGES'
      : verdictLabel[verdict] || verdict.replace('_', ' ').toUpperCase()
    : 'REVIEW';

  const clauses = [];
  if (usage?.model) clauses.push(`Reviewed by ${usage.model}`);
  const elapsed = sessionElapsed(session);
  if (elapsed) clauses.push(elapsed);
  if (typeof output.changed_files === 'number' && output.changed_files > 0) {
    clauses.push(`${output.changed_files} file${output.changed_files === 1 ? '' : 's'} changed`);
  }

  return (
    <div className="rounded-2xl border bg-background p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-4">
        <IconChip
          icon={GitPullRequest}
          size="h-12 w-12"
          iconClassName="h-6 w-6"
          className={cn('rounded-2xl border', tone || 'border-border text-muted-foreground')}
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={cn(
                'text-[26px] font-black leading-none tracking-tight sm:text-[30px]',
                tone
                  ? verdict === 'approve'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : verdict === 'comment'
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-amber-600 dark:text-amber-400'
                  : 'text-muted-foreground'
              )}
            >
              {wordmark}
            </span>
            <VerdictBadge verdict={verdict} />
          </div>
          {clauses.length ? (
            <div className="mt-1.5 text-[12.5px] text-muted-foreground">
              {clauses.map((c, i) => (
                <span key={c}>
                  {i > 0 ? <span className="mx-1 text-muted-foreground/50">·</span> : null}
                  {i === 0 && usage?.model ? (
                    <>
                      Reviewed by <span className="font-mono text-foreground">{usage.model}</span>
                    </>
                  ) : (
                    <span className="font-mono text-foreground">{c}</span>
                  )}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ── F02 · Expandable walkthrough / TL;DR ─────────────────────────────────────
function Walkthrough({ output }) {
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
    <div className="rounded-xl border bg-background p-4 shadow-sm">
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

      <p className="mt-2.5 whitespace-pre-line text-[13.5px] leading-relaxed text-foreground">
        {summaryText || 'No walkthrough summary was produced for this review.'}
      </p>

      {open && hasWalkthroughBody ? (
        <div className="mt-3 space-y-3">
          {isNonEmptyString(whatChanged) && whatChanged !== summaryText ? (
            <div>
              <SecHeader>What changed</SecHeader>
              <p className="m-0 whitespace-pre-line text-[12.5px] leading-relaxed text-foreground/85">
                {whatChanged}
              </p>
            </div>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-3">
            {/* Card 1 · Files touched */}
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Files touched
              </div>
              {evidenceFiles.length ? (
                <ul className="space-y-1.5 font-mono text-[11.5px]">
                  {evidenceFiles.map((file) => {
                    const tag = fileStatusTag(file.status);
                    const hasChurn =
                      typeof file.additions === 'number' || typeof file.deletions === 'number';
                    return (
                      <li key={file.filename} className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            'flex-none rounded border px-1.5 py-0 text-[9px] font-bold uppercase',
                            tag.cls
                          )}
                        >
                          {tag.label}
                        </span>
                        <span className="truncate" title={file.filename}>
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
                <ul className="space-y-1.5 font-mono text-[11.5px]">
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
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Why it matters
              </div>
              {isNonEmptyString(f.risks) ? (
                <p className="m-0 text-[12px] leading-relaxed text-muted-foreground">{f.risks}</p>
              ) : (
                <p className="m-0 text-[11.5px] text-muted-foreground">No risks were flagged.</p>
              )}
            </div>

            {/* Card 3 · Risk call-out */}
            {card3.length ? (
              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  Risk call-out
                </div>
                <ul className="space-y-1.5 text-[12px]">
                  {card3.map(({ key, icon: Icon, text, cls }) => (
                    <li key={key} className="flex gap-1.5">
                      <Icon className={cn('mt-px h-3.5 w-3.5 shrink-0', cls)} />
                      <span className="text-muted-foreground">{text}</span>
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

// ── F04 · Posted-review outcome bar ──────────────────────────────────────────
function PrReviewOutcomeBar({ output, session, severityCounts, findings }) {
  const [open, setOpen] = useState(false);
  if (!output) return null;

  const verdict = output.verdict || '';
  const posted = Boolean(output.posted_at);
  const f = output.findings || {};
  const reviewUrl =
    output.evidence_refs?.github_review_url || output.pr_url || session?.pr_url || '';
  const prNumber = output.pr_number ?? session?.pr_number;
  const reviewState = output.evidence_refs?.github_review_state;
  const decisionReasoning = f.decision_reasoning;

  const fallbackHeadline = `Review ${
    verdict ? `verdict: ${verdict.replace('_', ' ')}` : 'completed'
  } — ${findings.length} finding${findings.length === 1 ? '' : 's'}.`;

  return (
    <div className="rounded-xl border bg-background p-4 shadow-sm">
      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            <MessageSquareText className="h-3.5 w-3.5" />
            Posted review · TL;DR
            {posted ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-emerald-700 dark:text-emerald-300"
                title={new Date(output.posted_at).toLocaleString()}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                posted to GitHub
              </span>
            ) : null}
            {reviewState ? (
              <span className="font-mono text-[10px] normal-case tracking-normal text-muted-foreground/80">
                {reviewState}
              </span>
            ) : null}
          </div>

          <p className="m-0 max-w-[760px] text-[13px] leading-relaxed text-foreground">
            {output.summary || fallbackHeadline}
          </p>

          {open && isNonEmptyString(decisionReasoning) ? (
            <div className="mt-2.5 max-w-[760px] whitespace-pre-line rounded-lg border bg-muted/20 p-3 text-[12px] leading-relaxed text-muted-foreground">
              {decisionReasoning}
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
            {isNonEmptyString(decisionReasoning) ? (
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

        {reviewUrl ? (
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

// ── F14 · Honest "why this verdict" callout ──────────────────────────────────
function VerdictRationale({ output, verdict, severityCounts }) {
  if (!output) return null;
  const f = output.findings || {};
  const rationale = isNonEmptyString(f.decision_reasoning)
    ? f.decision_reasoning
    : output.summary || '';
  if (!isNonEmptyString(rationale)) return null;

  const heading =
    verdict === 'approve'
      ? 'Why Pulse approves'
      : verdict === 'request_changes'
        ? 'Why Pulse requests changes'
        : 'Why Pulse flagged this';

  const errorCount = severityCounts.error || severityCounts.critical || 0;
  const warnCount = severityCounts.warning || severityCounts.major || 0;
  const confidenceScore = Number(f.confidence_score);

  const accent =
    verdict === 'approve'
      ? 'border-l-emerald-500'
      : verdict === 'comment'
        ? 'border-l-sky-500'
        : 'border-l-amber-500';

  return (
    <div className={cn('rounded-xl border border-l-4 bg-background p-4 shadow-sm', accent)}>
      <div className="mb-2 flex items-center gap-2">
        <Gavel className="h-4 w-4 text-muted-foreground" />
        <span className="text-[14px] font-bold">{heading}</span>
        <VerdictBadge verdict={verdict} />
      </div>
      <p className="m-0 whitespace-pre-wrap text-[13px] leading-relaxed text-foreground/90">
        {rationale}
      </p>

      {isNonEmptyString(f.risks) || isNonEmptyString(f.missing_tests) ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {isNonEmptyString(f.risks) ? (
            <div>
              <SecHeader>Risk</SecHeader>
              <EvidenceBlock>{f.risks}</EvidenceBlock>
            </div>
          ) : null}
          {isNonEmptyString(f.missing_tests) ? (
            <div>
              <SecHeader>Missing tests</SecHeader>
              <EvidenceBlock>{f.missing_tests}</EvidenceBlock>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {errorCount > 0 ? <OutcomeChip tone="err">{errorCount} blocking</OutcomeChip> : null}
        {warnCount > 0 ? <OutcomeChip tone="warn">{warnCount} warning</OutcomeChip> : null}
        {Number.isFinite(confidenceScore) && confidenceScore > 0 ? (
          <span
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[10px] font-bold text-muted-foreground"
            title={f.confidence_reasoning || undefined}
          >
            confidence {confidenceScore}/5
          </span>
        ) : null}
      </div>
    </div>
  );
}

// ── F11 · Inline GitHub findings ─────────────────────────────────────────────
function InlineFindingCard({ finding, onGenerateFix, fixingFindingID }) {
  const f = finding;
  const canFix =
    f.finding_id && (f.fix_mode === 'fix_session' || f.fix_mode === 'suggestion') && onGenerateFix;
  const hasSuggestion = f.fix_mode === 'suggestion' && isNonEmptyString(f.suggested_change);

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
        {canFix ? (
          <button
            type="button"
            onClick={() => onGenerateFix(f)}
            disabled={fixingFindingID === f.finding_id}
            className="ml-auto inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold text-muted-foreground hover:bg-muted/40 disabled:opacity-50"
          >
            <Wrench className="h-3 w-3" />
            {fixingFindingID === f.finding_id ? 'Starting…' : 'Generate fix'}
          </button>
        ) : null}
      </div>

      <div className="px-4 py-3">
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
          />
        ))}
      </div>
    </div>
  );
}

// ── F03 · Confidence ledger ──────────────────────────────────────────────────
function ConfidenceLedger({ output, verdict, severityCounts, findings }) {
  const [open, setOpen] = useState(false);
  if (!output) return null;

  const f = output.findings || {};
  const score = Number(f.confidence_score);
  const hasScore = Number.isFinite(score) && score > 0;
  const confidenceWord = output.confidence || '';
  const scoreTone = !hasScore
    ? 'border-border text-muted-foreground'
    : score >= 4
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : score === 3
        ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300';

  const inlineCount = output.findings?.comment_mapping?.inline_comments_count ?? findings.length;
  const suggestedCount = Number(output.findings?.comment_mapping?.suggested_changes_count) || 0;

  const drivers = [];
  if (isNonEmptyString(f.missing_tests)) {
    drivers.push({
      key: 'tests',
      icon: FlaskConical,
      label: 'Test coverage',
      verdict: 'missing',
      tone: 'warn',
    });
  }
  if (findings.length > 0) {
    drivers.push({
      key: 'findings',
      icon: AlertTriangle,
      label: 'Open findings',
      verdict: `${findings.length} to resolve`,
      tone: verdict === 'request_changes' ? 'err' : 'warn',
    });
  }
  if (output.posted_at) {
    drivers.push({
      key: 'posted',
      icon: ShieldCheck,
      label: 'Posted to GitHub',
      verdict: 'done',
      tone: 'ok',
    });
  }

  return (
    <div>
      <SecHeader>Verdict drivers</SecHeader>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {confidenceWord ? (
          <span className="rounded-md border border-border px-2 py-0.5 text-[10px] font-bold capitalize text-muted-foreground">
            {confidenceWord}
          </span>
        ) : null}
        {hasScore ? (
          <span className={cn('rounded-md border px-2 py-0.5 text-[10px] font-bold', scoreTone)}>
            {score}/5
          </span>
        ) : null}
        {isNonEmptyString(f.confidence_reasoning) ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
            title={f.confidence_reasoning}
          >
            why?
            <ChevronDown className={cn('h-3 w-3 transition-transform', open && 'rotate-180')} />
          </button>
        ) : null}
      </div>
      {open && isNonEmptyString(f.confidence_reasoning) ? (
        <EvidenceBlock>{f.confidence_reasoning}</EvidenceBlock>
      ) : null}

      {/* severity / inline count grid */}
      <div className="mt-1 grid grid-cols-3 gap-2">
        {Object.entries(severityCounts).map(([sev, n]) => (
          <div key={sev} className="rounded-lg border px-2.5 py-2 text-center">
            <div
              className={cn(
                'text-base font-black',
                severityChipTone(sev) === 'err'
                  ? 'text-rose-600 dark:text-rose-400'
                  : severityChipTone(sev) === 'warn'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-muted-foreground'
              )}
            >
              {n}
            </div>
            <div className="text-[9.5px] font-bold uppercase tracking-wide text-muted-foreground">
              {sev}
            </div>
          </div>
        ))}
        <div className="rounded-lg border px-2.5 py-2 text-center">
          <div className="text-base font-black text-sky-600 dark:text-sky-400">{inlineCount}</div>
          <div className="text-[9.5px] font-bold uppercase tracking-wide text-muted-foreground">
            inline
          </div>
        </div>
        {suggestedCount > 0 ? (
          <div className="rounded-lg border px-2.5 py-2 text-center">
            <div className="text-base font-black text-emerald-600 dark:text-emerald-400">
              {suggestedCount}
            </div>
            <div className="text-[9.5px] font-bold uppercase tracking-wide text-muted-foreground">
              suggested
            </div>
          </div>
        ) : null}
      </div>

      {/* derived driver rows */}
      {drivers.length ? (
        <div className="mt-2 space-y-1.5">
          {drivers.map(({ key, icon: Icon, label, verdict: dv, tone }) => (
            <div key={key} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                <Icon className="h-3.5 w-3.5" />
                {label}
              </span>
              <OutcomeChip tone={tone}>{dv}</OutcomeChip>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ── F08 · Files tab — bespoke changed-file row ───────────────────────────────
function FileDiffRow({ file, overview, findingCount }) {
  const tag = fileStatusTag(file.status);
  const deletions = Number(file.deletions) || 0;
  return (
    <div className="border-b py-1.5 last:border-b-0">
      <div className="flex items-center gap-2 text-[11px]">
        <span
          className={cn(
            'flex-none rounded border px-1.5 py-0 text-[9px] font-bold uppercase',
            tag.cls
          )}
        >
          {tag.label}
        </span>
        <span
          className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-sky-600 dark:text-sky-400"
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
        <div className="mt-0.5 pl-7 text-[10.5px] leading-relaxed text-muted-foreground">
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
    <div>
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
      <p className="m-0 whitespace-pre-line text-[11.5px] leading-relaxed text-foreground/85">
        {text}
      </p>
    </div>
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
  sessionActive,
  onGenerateFix,
  fixingFindingID,
}) {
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

  const severityCounts = useMemo(() => {
    const counts = {};
    findings.forEach((f) => {
      const key = f.severity || 'info';
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [findings]);

  const usage = session?.metadata?.llm_usage || null;
  const posted = Boolean(output?.posted_at);
  const verdict = output?.verdict || '';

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

  const summaryChips = output
    ? [
        verdict ? (
          <OutcomeChip key="verdict" tone={verdict === 'approve' ? 'ok' : 'warn'}>
            verdict · {verdict.replace('_', ' ')}
          </OutcomeChip>
        ) : null,
        ...Object.entries(severityCounts).map(([sev, n]) => (
          <OutcomeChip key={sev} tone={severityChipTone(sev)}>
            {n} {sev}
          </OutcomeChip>
        )),
        posted ? (
          <OutcomeChip key="posted" tone="ok">
            <Check className="h-3 w-3" /> posted
          </OutcomeChip>
        ) : null,
      ].filter(Boolean)
    : sessionActive
      ? [
          <OutcomeChip key="state">
            ◌ {runningStage ? runningStage.label.toLowerCase() : 'starting'}
          </OutcomeChip>,
          <OutcomeChip key="step">
            step {Math.min(doneCount + 1, stages.length)} / {stages.length}
          </OutcomeChip>,
        ]
      : [];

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
      ) : (
        <EmptyState icon={PackageOpen} title="No files recorded yet">
          Changed files appear here once the diff is fetched.
        </EmptyState>
      ),
    },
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
        <div className="space-y-1 text-xs leading-relaxed">
          <div className="flex items-center gap-2">
            <SecHeader className="m-0">Verdict</SecHeader>
            <VerdictBadge verdict={verdict} />
          </div>
          {output.summary ? (
            <>
              <SecHeader>Summary</SecHeader>
              <p className="m-0 text-foreground/85">{output.summary}</p>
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
              <ul className="m-0 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-muted-foreground">
                {sandboxObservations.map((obs, i) => (
                  <li key={i}>{obs}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {isNonEmptyString(output?.findings?.note) ? (
            <p className="mt-3 border-t pt-2 text-[10.5px] italic leading-relaxed text-muted-foreground/80">
              {output.findings.note}
            </p>
          ) : null}
        </div>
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
              <div>
                <SecHeader>Sequence diagram</SecHeader>
                <Streamdown className="prose prose-sm max-w-none text-xs leading-5 text-muted-foreground dark:prose-invert prose-pre:my-1.5">
                  {sequenceDiagram.startsWith('```')
                    ? sequenceDiagram
                    : '```mermaid\n' + sequenceDiagram + '\n```'}
                </Streamdown>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      {output ? (
        <>
          <VerdictHero output={output} usage={usage} session={session} />
          <Walkthrough output={output} />
          <PrReviewOutcomeBar
            output={output}
            session={session}
            severityCounts={severityCounts}
            findings={findings}
          />
          <VerdictRationale output={output} verdict={verdict} severityCounts={severityCounts} />
        </>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* ── left · timeline ── */}
        <section className="flex max-h-[78vh] min-h-[280px] flex-col rounded-xl border bg-background p-4 shadow-sm">
          <PulseTimeline
            events={events}
            sessionId={sessionId}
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

        {/* ── right · sticky rail (folds above the timeline on narrow) ── */}
        <RailCard className="max-lg:order-first">
          <RailSummary
            working={sessionActive && !output}
            workingNote="Reviewing… findings appear here as they're confirmed."
            headline={
              output?.summary
                ? headlineOf(output.summary)
                : output
                  ? `Review ${verdict ? `verdict: ${verdict.replace('_', ' ')}` : 'completed'} — ${findings.length} finding${findings.length === 1 ? '' : 's'}.`
                  : session?.error_message
                    ? headlineOf(session.error_message)
                    : undefined
            }
            chips={summaryChips}
            detail={output?.summary ? <p className="m-0">{output.summary}</p> : null}
          />
          {output ? (
            <div className="border-t px-4 py-3">
              <ConfidenceLedger
                output={output}
                verdict={verdict}
                severityCounts={severityCounts}
                findings={findings}
              />
            </div>
          ) : null}
          <RailStepper
            label="Review progress"
            meta={
              sessionActive
                ? `${doneCount} / ${stages.length} · ${runningStage ? runningStage.label.toLowerCase() : 'working'}`
                : `${doneCount} / ${stages.length} done`
            }
            steps={stages}
          />
          <RailTabs tabs={tabs} />
        </RailCard>
      </div>

      {/* ── cross-repo blast radius (full width; visible while running) ── */}
      <PulseCrossRepoImpact output={output} sessionActive={sessionActive} />

      {/* ── inline GitHub findings (bottom, gated on output) ── */}
      {output ? (
        <InlineFindingsSection
          findings={findings}
          severityCounts={severityCounts}
          output={output}
          onGenerateFix={onGenerateFix}
          fixingFindingID={fixingFindingID}
        />
      ) : null}
    </div>
  );
}
