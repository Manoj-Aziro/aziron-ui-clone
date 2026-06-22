import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Database,
  ExternalLink,
  FileSearch,
  FlaskConical,
  Layers,
  Microscope,
  PackageOpen,
  ScrollText,
  SearchX,
  Target,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';

import PulseRcaContextAudit from '@/components/pulse/PulseRcaContextAudit';
import PulseTimeline from '@/components/pulse/PulseTimeline';
import { EmptyState } from '@/components/pulse/atoms';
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
import { deriveRcaStages } from '@/lib/pulse/runStages';
import { pulseApi } from '@/services/pulseApiService';

const STAGE_ICONS = {
  index: Database,
  context: Layers,
  investigate: Microscope,
  rootcause: Target,
  report: ScrollText,
};

// First sentence of a narrative blob — the rail headline. Falls back to a clamp.
function headlineOf(text = '') {
  const t = String(text).trim();
  if (!t) return '';
  const m = t.match(/^(.{20,220}?[.!?])(\s|$)/s);
  return m ? m[1] : t.length > 220 ? `${t.slice(0, 217)}…` : t;
}

// RCA run page body, per prototypes/aziron-pulse-rca-run.html: timeline on the left,
// ONE sticky rail on the right (root-cause summary strip → RCA progress stepper →
// Evidence / Context / Tokens / Report tabs). The page header/chips stay in
// PulseSessionDetail — this renders everything below them.
export default function PulseRcaRunDetail({
  session,
  sessionId,
  events,
  output,
  contextBundles = [],
  evidenceItems = [],
  pipeline,
  sessionActive,
}) {
  const navigate = useNavigate();
  const [dispatchingFix, setDispatchingFix] = useState(false);

  const stages = useMemo(
    () => deriveRcaStages(events, session, output).map((s) => ({ ...s, icon: STAGE_ICONS[s.key] })),
    [events, session, output]
  );
  const doneCount = stages.filter((s) => s.state === 'done' || s.state === 'warn').length;
  const runningStage = stages.find((s) => s.state === 'running');

  const usage = session?.metadata?.llm_usage || null;
  const incidentUrl =
    output?.evidence_refs?.incident_url ||
    session?.metadata?.incident_url ||
    session?.metadata?.issue_url ||
    '';
  const evidenceFiles = useMemo(() => {
    const refs = output?.evidence_refs || {};
    const files = refs.context_files || refs.indexed_files || [];
    return Array.isArray(files) ? files.filter((f) => typeof f === 'string').slice(0, 12) : [];
  }, [output]);
  const contributing = Array.isArray(output?.contributing_factors)
    ? output.contributing_factors.filter(Boolean)
    : [];

  const dispatchFix = useCallback(async () => {
    if (!session?.id) return;
    setDispatchingFix(true);
    try {
      const fixSession = await pulseApi.startFix({
        source_session_id: session.id,
        issue_url: incidentUrl || undefined,
        repo_url: session.repo_url || undefined,
        title: session.title ? `Fix: ${session.title}` : undefined,
        provision_pod: true,
        auto_approve: true,
      });
      // The backend dispatches the multi-mode fix FLOW (rca→architect→coder→qa→reviewer),
      // seeded with this RCA's conclusions — land on the flow-run view, not a session page.
      if (fixSession?.flow_run_id) {
        toast.success('Fix flow dispatched from this RCA');
        navigate(`/pulse/flows/${fixSession.flow_definition_id}/runs/${fixSession.flow_run_id}`);
      } else if (fixSession?.id) {
        toast.success('Fix dispatched from this RCA');
        navigate(`/pulse/sessions/${fixSession.id}`);
      }
    } catch (error) {
      toast.error(error.message || 'Failed to dispatch fix');
    } finally {
      setDispatchingFix(false);
    }
  }, [incidentUrl, navigate, session]);

  const summaryChips = output?.root_cause
    ? [
        <OutcomeChip key="found" tone="ok">
          ◉ root cause found
        </OutcomeChip>,
        output.confidence ? (
          <OutcomeChip key="conf">confidence {output.confidence}</OutcomeChip>
        ) : null,
        evidenceItems.length || evidenceFiles.length ? (
          <OutcomeChip key="refs">
            {evidenceItems.length + evidenceFiles.length} evidence refs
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
      : session?.error_message
        ? [
            <OutcomeChip key="failed" tone="err">
              ✕ {session.status}
            </OutcomeChip>,
          ]
        : [];

  const tabs = [
    {
      id: 'evidence',
      label: 'Evidence',
      content:
        output?.root_cause || evidenceItems.length ? (
          <div>
            {output?.root_cause ? (
              <>
                <SecHeader>Root cause</SecHeader>
                <EvidenceBlock>{output.root_cause}</EvidenceBlock>
              </>
            ) : null}
            {evidenceFiles.length ? (
              <>
                <SecHeader>References</SecHeader>
                {evidenceFiles.map((f) => (
                  <FileRow key={f} path={f} />
                ))}
              </>
            ) : null}
            {contributing.length ? (
              <>
                <SecHeader>Contributing factors</SecHeader>
                {contributing.map((c, i) => (
                  <EvidenceBlock key={i}>{c}</EvidenceBlock>
                ))}
              </>
            ) : null}
            {evidenceItems.length ? (
              <>
                <SecHeader>Collected evidence</SecHeader>
                {evidenceItems.map((item) => (
                  <div key={item.id} className="py-1">
                    <div className="text-[11.5px] font-semibold text-foreground">{item.title}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {item.evidence_type} · {item.source}
                      {item.confidence ? ` · ${item.confidence}` : ''}
                    </div>
                    {item.summary ? (
                      <div className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                        {item.summary}
                      </div>
                    ) : null}
                  </div>
                ))}
              </>
            ) : null}
          </div>
        ) : (
          <EmptyState icon={SearchX} title="No root cause yet">
            Evidence is collected as the agent investigates.
          </EmptyState>
        ),
    },
    {
      id: 'context',
      label: 'Context',
      content:
        contextBundles.length || pipeline?.filesRead?.length ? (
          <div>
            {incidentUrl ? (
              <>
                <SecHeader>Incident</SecHeader>
                <EvidenceBlock>
                  <a
                    href={incidentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-600 hover:underline dark:text-sky-400"
                  >
                    {incidentUrl}
                  </a>
                </EvidenceBlock>
              </>
            ) : null}
            {contextBundles.map((bundle) => (
              <div key={bundle.id}>
                <SecHeader>
                  {bundle.bundle_type} · ~{formatTokens(bundle.token_estimate)} tokens
                </SecHeader>
                {(bundle.file_paths || []).slice(0, 14).map((f) => (
                  <FileRow key={f} path={f} dotClassName="bg-sky-500" meta="read" />
                ))}
              </div>
            ))}
            {!contextBundles.length && pipeline?.filesRead?.length ? (
              <>
                <SecHeader>Files the agent read</SecHeader>
                {pipeline.filesRead.slice(0, 14).map((f) => (
                  <FileRow key={f} path={f} dotClassName="bg-sky-500" meta="read" />
                ))}
              </>
            ) : null}
          </div>
        ) : (
          <EmptyState icon={PackageOpen} title="No context bundle yet">
            Retrieved files and snippets appear here once the agent reads code.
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
      id: 'report',
      label: 'Report',
      content: output?.root_cause ? (
        <div className="space-y-1 text-xs leading-relaxed">
          {output.impact_summary ? (
            <>
              <SecHeader>Impact</SecHeader>
              <p className="m-0 text-foreground/85">{output.impact_summary}</p>
            </>
          ) : null}
          <SecHeader>Root cause</SecHeader>
          <p className="m-0 text-foreground/85">{output.root_cause}</p>
          {output.recommended_fix ? (
            <>
              <SecHeader>Suggested fix</SecHeader>
              <p className="m-0 text-foreground/85">{output.recommended_fix}</p>
            </>
          ) : null}
          <SecHeader>Approval</SecHeader>
          <p className="m-0 capitalize text-foreground/85">{output.approval_status || 'pending'}</p>
        </div>
      ) : (
        <EmptyState icon={FileSearch} title="No report yet">
          The full RCA report renders here when the run completes.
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
          session={session}
          active={sessionActive}
          sessionStatus={session.status}
          steerEnabled={false}
          extraViews={[
            {
              value: 'audit',
              label: 'Context audit',
              render: () => (
                <PulseRcaContextAudit events={events} contextBundles={contextBundles} />
              ),
            },
          ]}
        />
      </section>

      {/* ── right · sticky rail: summary → stepper → tabs (folds above the timeline on narrow) ── */}
      <RailCard className="max-lg:order-first">
        <RailSummary
          working={sessionActive && !output?.root_cause}
          workingNote="Investigating… the root cause lands here when the run completes."
          headline={
            output?.root_cause
              ? headlineOf(output.root_cause)
              : session?.error_message
                ? headlineOf(session.error_message)
                : undefined
          }
          chips={summaryChips}
          detail={
            output?.root_cause ? (
              <>
                <p className="m-0">
                  <b>Root cause</b> — {output.root_cause}
                </p>
                {output.recommended_fix ? (
                  <p className="m-0">
                    <b>Suggested fix</b> — {output.recommended_fix}
                  </p>
                ) : null}
              </>
            ) : null
          }
        />
        {output?.root_cause && !sessionActive ? (
          <div className="flex gap-2 px-4 pb-3">
            <button
              type="button"
              onClick={dispatchFix}
              disabled={dispatchingFix}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-primary/50 bg-primary/5 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/10 disabled:opacity-60"
            >
              <Wrench className="h-3.5 w-3.5" />
              {dispatchingFix ? 'Dispatching…' : 'Dispatch fix from this RCA'}
            </button>
            {incidentUrl ? (
              <a
                href={incidentUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold text-muted-foreground hover:bg-muted/40"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Incident
              </a>
            ) : null}
          </div>
        ) : null}
        <RailStepper
          label="RCA progress"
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
