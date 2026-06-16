import { useMemo } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FileDiff,
  FileSearch,
  FlaskConical,
  GitPullRequest,
  Layers,
  PackageOpen,
  Send,
  Wrench,
} from 'lucide-react';

import PulseRcaContextAudit from '@/components/pulse/PulseRcaContextAudit';
import PulseTimeline from '@/components/pulse/PulseTimeline';
import { EmptyState, VerdictBadge } from '@/components/pulse/atoms';
import {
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
import { findingTone } from '@/lib/pulse/format';
import { derivePrReviewStages } from '@/lib/pulse/runStages';
import { cn } from '@/lib/utils';

const STAGE_ICONS = {
  metadata: GitPullRequest,
  context: Layers,
  analyze: FileSearch,
  findings: AlertTriangle,
  post: Send,
};

const SEVERITY_ORDER = { critical: 0, major: 1, minor: 2, info: 3 };

function headlineOf(text = '') {
  const t = String(text).trim();
  if (!t) return '';
  const m = t.match(/^(.{20,220}?[.!?])(\s|$)/s);
  return m ? m[1] : t.length > 220 ? `${t.slice(0, 217)}…` : t;
}

// PR-review run page body, per prototypes/aziron-pulse-pr-review-run.html: timeline
// left, ONE sticky rail right (verdict summary strip → review progress stepper →
// Findings / Files / Tokens / Review tabs). Header/chips stay in PulseSessionDetail.
export default function PulsePrReviewRunDetail({
  session,
  sessionId,
  events,
  output,
  contextBundles = [],
  pipeline,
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

  const reviewFiles = useMemo(() => {
    const fromBundles = contextBundles.flatMap((b) => b.file_paths || []);
    const fromPipeline = pipeline?.filesRead || [];
    return [...new Set([...fromBundles, ...fromPipeline])].slice(0, 18);
  }, [contextBundles, pipeline]);

  const summaryChips = output
    ? [
        verdict ? (
          <OutcomeChip key="verdict" tone={verdict === 'approve' ? 'ok' : 'warn'}>
            verdict · {verdict.replace('_', ' ')}
          </OutcomeChip>
        ) : null,
        ...Object.entries(severityCounts).map(([sev, n]) => (
          <OutcomeChip
            key={sev}
            tone={sev === 'critical' ? 'err' : sev === 'major' ? 'warn' : 'muted'}
          >
            {n} {sev}
          </OutcomeChip>
        )),
        posted ? (
          <OutcomeChip key="posted" tone="ok">
            ✓ posted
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
      content: reviewFiles.length ? (
        <div>
          <SecHeader>Files in review context</SecHeader>
          {reviewFiles.map((f) => (
            <FileRow key={f} path={f} dotClassName="bg-emerald-500" />
          ))}
        </div>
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
        </div>
      ) : (
        <EmptyState icon={FileDiff} title="No review yet">
          The review body renders here once it's composed.
        </EmptyState>
      ),
    },
  ];

  return (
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
        {session?.pr_url ? (
          <div className="px-4 pb-3">
            <a
              href={session.pr_url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-lg border border-primary/50 bg-primary/5 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/10"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {posted
                ? `Open review on PR${session.pr_number ? ` #${session.pr_number}` : ''}`
                : 'Open PR'}
            </a>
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
  );
}
