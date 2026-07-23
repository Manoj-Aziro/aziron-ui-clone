import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  FileSearch,
  FlaskConical,
  Layers,
  Microscope,
  Network,
  PackageOpen,
  ScrollText,
  SearchX,
  ShieldCheck,
  Target,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Streamdown } from 'streamdown';
import { toast } from 'sonner';

import PulseCrossRepoImpact from '@/components/pulse/PulseCrossRepoImpact';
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
import { cn } from '@/lib/utils';
import { isQueuedCommand, queuedCommandMessage } from '@/services/pulseCommandResult';
import { pulseApi } from '@/services/pulseApiService';

const STAGE_ICONS = {
  index: Database,
  context: Layers,
  investigate: Microscope,
  rootcause: Target,
  report: ScrollText,
};

const FILE_LINE_PATTERN =
  /([\w./-]+\.(?:go|js|jsx|ts|tsx|py|json|mod|toml|sql|ya?ml|md)):(\d+)(?:-(\d+))?/gi;

const confidenceLabel = (value) => {
  const text = String(value || '')
    .trim()
    .toLowerCase();
  if (text === 'med') return 'medium';
  return text || 'unknown';
};

const confidenceTone = (value) => {
  const text = confidenceLabel(value);
  if (text === 'high') return 'ok';
  if (text === 'medium') return 'warn';
  if (text === 'low') return 'err';
  return 'muted';
};

const repoShort = (repo = '') =>
  String(repo || '')
    .split('/')
    .filter(Boolean)
    .pop() || repo;

const citationLocation = (citation) => {
  if (!citation?.file_path) return 'location unavailable';
  const end = Number(citation.end_line) || Number(citation.start_line) || 0;
  const start = Number(citation.start_line) || 0;
  if (!start) return citation.file_path;
  return end && end > start
    ? `${citation.file_path}:${start}-${end}`
    : `${citation.file_path}:${start}`;
};

const githubPermalink = (citation) => {
  const repo = String(citation?.repo_full_name || '').trim();
  const commit = String(citation?.commit_sha || '').trim();
  const path = String(citation?.file_path || '').trim();
  const start = Number(citation?.start_line) || 0;
  if (!repo || !commit || !path || !start) return '';
  const end = Number(citation?.end_line) || start;
  const line = end > start ? `#L${start}-L${end}` : `#L${start}`;
  return `https://github.com/${repo}/blob/${commit}/${path}${line}`;
};

const symbolItemsFromEvidence = (evidenceItems = []) => {
  const items = [];
  evidenceItems.forEach((item) => {
    const symbols = item?.payload?.symbols?.items;
    if (Array.isArray(symbols)) {
      symbols.forEach((symbol) => items.push(symbol));
    }
  });
  return items;
};

const findSymbolForRef = (symbols, filePath, line) =>
  symbols.find(
    (symbol) =>
      symbol?.file_path === filePath &&
      Number(symbol?.start_line) <= line &&
      Number(symbol?.end_line) >= line
  ) || symbols.find((symbol) => symbol?.file_path === filePath);

const normalizeCitation = (raw, index, defaults = {}) => {
  const start = Number(raw?.start_line ?? raw?.line ?? raw?.startLine) || 0;
  const end = Number(raw?.end_line ?? raw?.endLine) || start;
  const confidence =
    Number(raw?.confidence) || (raw?.verified ? 0.86 : raw?.confidence_band ? 0.62 : 0.46);
  return {
    id: raw?.id || `c${index + 1}`,
    claim_id: raw?.claim_id || raw?.claimId || 'report',
    repo_full_name: raw?.repo_full_name || raw?.repo || defaults.repoFullName || '',
    commit_sha: raw?.commit_sha || raw?.commit || defaults.commitSHA || '',
    file_path: raw?.file_path || raw?.file || raw?.path || '',
    start_line: start,
    end_line: end,
    symbol_name: raw?.symbol_name || raw?.symbol || raw?.name || '',
    symbol_kind: raw?.symbol_kind || raw?.kind || '',
    signature: raw?.signature || '',
    snippet: raw?.snippet || '',
    role: raw?.role || 'propagation',
    retrieval_method: raw?.retrieval_method || raw?.method || 'report_reference',
    confidence,
    confidence_band:
      raw?.confidence_band || (confidence >= 0.8 ? 'high' : confidence >= 0.55 ? 'medium' : 'low'),
    verified: Boolean(raw?.verified),
  };
};

function buildFallbackCitations(output, evidenceItems, session, contextBundles) {
  const refs = output?.evidence_refs || {};
  const repoFullName =
    refs.repo_full_name ||
    output?.repo_full_name ||
    session?.repo_full_name ||
    contextBundles.find((b) => b?.metadata?.repo_full_name)?.metadata?.repo_full_name ||
    '';
  const commitSHA = refs.commit_sha || refs.head_sha || refs.base_sha || '';
  const symbols = symbolItemsFromEvidence(evidenceItems);
  const sources = [
    { claim: 'impact', role: 'symptom', text: output?.impact_summary },
    { claim: 'root_cause', role: 'root_cause', text: output?.root_cause },
    { claim: 'recommended_fix', role: 'root_cause', text: output?.recommended_fix },
    {
      claim: 'contributing_factors',
      role: 'propagation',
      text: Array.isArray(output?.contributing_factors)
        ? output.contributing_factors.join('\n')
        : '',
    },
    { claim: 'report', role: 'propagation', text: refs.report_markdown },
  ];
  const seen = new Set();
  const citations = [];
  sources.forEach((source) => {
    const text = String(source.text || '');
    FILE_LINE_PATTERN.lastIndex = 0;
    for (const match of text.matchAll(FILE_LINE_PATTERN)) {
      const filePath = String(match[1] || '').replace(/[.,;()[\]{}'"`]+$/g, '');
      const start = Number(match[2]) || 0;
      const end = Number(match[3]) || start;
      if (!filePath || !start) continue;
      const key = `${source.claim}:${filePath}:${start}:${end}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const symbol = findSymbolForRef(symbols, filePath, start);
      const verified =
        Boolean(symbol) && Number(symbol?.start_line) <= start && Number(symbol?.end_line) >= start;
      citations.push(
        normalizeCitation(
          {
            id: `r${citations.length + 1}`,
            claim_id: source.claim,
            repo_full_name: repoFullName,
            commit_sha: commitSHA,
            file_path: filePath,
            start_line: start,
            end_line: end,
            symbol_name: symbol?.name || '',
            symbol_kind: symbol?.kind || symbol?.symbol_kind || '',
            role: source.role,
            retrieval_method: 'report_reference',
            confidence: verified ? 0.86 : 0.46,
            confidence_band: verified ? 'high' : 'low',
            verified,
          },
          citations.length,
          { repoFullName, commitSHA }
        )
      );
      if (citations.length >= 24) break;
    }
  });
  return citations;
}

function citationsForOutput(output, evidenceItems, session, contextBundles) {
  const structured = output?.evidence_refs?.citations;
  const defaults = {
    repoFullName:
      output?.evidence_refs?.repo_full_name ||
      session?.repo_full_name ||
      contextBundles.find((b) => b?.metadata?.repo_full_name)?.metadata?.repo_full_name ||
      '',
    commitSHA: output?.evidence_refs?.commit_sha || '',
  };
  if (Array.isArray(structured) && structured.length) {
    return structured.map((citation, index) => normalizeCitation(citation, index, defaults));
  }
  return buildFallbackCitations(output, evidenceItems, session, contextBundles);
}

// First sentence of a narrative blob — the rail headline. Falls back to a clamp.
function headlineOf(text = '') {
  const t = String(text).trim();
  if (!t) return '';
  const m = t.match(/^(.{20,220}?[.!?])(\s|$)/s);
  return m ? m[1] : t.length > 220 ? `${t.slice(0, 217)}…` : t;
}

function RcaMetric({ value, label }) {
  return (
    <div className="rounded-lg border bg-background/60 px-3 py-2">
      <div className="text-lg font-extrabold leading-none text-foreground">{value}</div>
      <div className="mt-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
    </div>
  );
}

function RcaVerdictHero({ output, citations, evidenceItems, sessionActive }) {
  const refs = output?.evidence_refs || {};
  const causalChain = refs.causal_chain || {};
  const firstPoint =
    citations.find((c) => c.id === causalChain.first_point_of_failure) ||
    citations.find((c) => c.role === 'root_cause') ||
    citations[0] ||
    null;
  const verifiedCount = citations.filter((c) => c.verified).length;
  const verifiedRepos = new Set(
    citations
      .filter((c) => c.verified)
      .map((c) => c.repo_full_name)
      .filter(Boolean)
  );
  const repoCount = new Set(citations.map((c) => c.repo_full_name).filter(Boolean)).size;
  const rootCause = String(output?.root_cause || '').trim();

  return (
    <section className="overflow-hidden rounded-xl border bg-background shadow-sm">
      <div className="border-b bg-muted/20 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          RCA verdict
          {output?.confidence ? (
            <OutcomeChip tone={confidenceTone(output.confidence)}>
              confidence {confidenceLabel(output.confidence)}
            </OutcomeChip>
          ) : null}
          {verifiedRepos.size ? (
            <OutcomeChip tone="ok">
              verified across {verifiedRepos.size} service{verifiedRepos.size === 1 ? '' : 's'}
            </OutcomeChip>
          ) : null}
          {!verifiedCount && citations.length ? (
            <OutcomeChip tone="warn">report references need index verification</OutcomeChip>
          ) : null}
        </div>
      </div>
      <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0">
          {rootCause ? (
            <h2 className="m-0 text-lg font-extrabold leading-snug text-foreground">
              {headlineOf(rootCause)}
            </h2>
          ) : (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <FlaskConical className="h-4 w-4" />
              {sessionActive
                ? 'RCA is still collecting evidence.'
                : 'No root cause has been recorded.'}
            </div>
          )}
          {firstPoint ? (
            <div className="mt-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                <Target className="h-3.5 w-3.5" />
                first point of failure
                {firstPoint.verified ? <span>verified</span> : <span>report reference</span>}
              </div>
              <div
                className="mt-1 min-w-0 truncate font-mono text-[12px] font-semibold text-foreground"
                title={citationLocation(firstPoint)}
              >
                {repoShort(firstPoint.repo_full_name)} · {citationLocation(firstPoint)}
              </div>
            </div>
          ) : null}
          {output?.recommended_fix ? (
            <div className="mt-3 text-[12px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
              <span className="font-bold text-foreground">Recommended fix: </span>
              {output.recommended_fix}
            </div>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <RcaMetric value={citations.length.toLocaleString()} label="citations" />
          <RcaMetric value={verifiedCount.toLocaleString()} label="verified" />
          <RcaMetric value={repoCount.toLocaleString()} label="repos cited" />
          <RcaMetric value={evidenceItems.length.toLocaleString()} label="ledger items" />
        </div>
      </div>
    </section>
  );
}

function CitationCard({ citation }) {
  const permalink = githubPermalink(citation);
  const copyValue =
    permalink ||
    `${citation.repo_full_name ? `${citation.repo_full_name}:` : ''}${citationLocation(citation)}`;
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(copyValue);
      toast.success(permalink ? 'GitHub permalink copied' : 'Citation reference copied');
    } catch {
      toast.error('Unable to copy citation');
    }
  };

  return (
    <article className="rounded-xl border bg-background p-3 shadow-sm">
      <div className="flex flex-wrap items-start gap-2">
        <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-700 dark:text-sky-300">
          {repoShort(citation.repo_full_name) || 'repo'}
        </span>
        <span
          className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold text-foreground"
          title={citationLocation(citation)}
        >
          {citationLocation(citation)}
        </span>
        <OutcomeChip tone={confidenceTone(citation.confidence_band)}>
          {confidenceLabel(citation.confidence_band)}
        </OutcomeChip>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold',
            citation.verified
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
          )}
        >
          {citation.verified ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : (
            <XCircle className="h-3 w-3" />
          )}
          {citation.verified ? 'verified' : 'report ref'}
        </span>
        <button
          type="button"
          onClick={onCopy}
          className="grid h-7 w-7 place-items-center rounded-md border text-muted-foreground hover:bg-muted/50 hover:text-foreground"
          title={permalink ? 'Copy GitHub permalink' : 'Copy citation reference'}
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      </div>
      {(citation.symbol_name || citation.symbol_kind || citation.role) && (
        <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold text-muted-foreground">
          {citation.role ? <span>{citation.role}</span> : null}
          {citation.symbol_kind ? <span>· {citation.symbol_kind}</span> : null}
          {citation.symbol_name ? <span>· {citation.symbol_name}</span> : null}
          {citation.retrieval_method ? <span>· {citation.retrieval_method}</span> : null}
        </div>
      )}
      {citation.snippet ? (
        <pre className="mt-2 max-h-36 overflow-auto rounded-lg border bg-muted/30 p-2 text-[11px] leading-relaxed text-foreground">
          <code>{citation.snippet}</code>
        </pre>
      ) : (
        <div className="mt-2 rounded-lg border border-dashed px-3 py-2 text-[11px] text-muted-foreground">
          The current RCA payload cites this location but does not include a source snippet.
        </div>
      )}
    </article>
  );
}

function RcaCitationsPanel({ citations }) {
  if (!citations.length) {
    return (
      <section className="rounded-xl border bg-background p-4 shadow-sm">
        <EmptyState icon={SearchX} title="No structured citations">
          The RCA completed without file:line citations in the API payload.
        </EmptyState>
      </section>
    );
  }
  return (
    <section className="rounded-xl border bg-background p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FileSearch className="h-4 w-4 text-sky-500" />
        <div>
          <div className="text-sm font-bold">Citation evidence</div>
          <div className="text-[11px] text-muted-foreground">
            File and line references are read from `evidence_refs.citations[]`, falling back to the
            live report text for older RCA runs.
          </div>
        </div>
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        {citations.map((citation) => (
          <CitationCard
            key={`${citation.id}-${citation.file_path}-${citation.start_line}`}
            citation={citation}
          />
        ))}
      </div>
    </section>
  );
}

function RcaRuledOutPanel({ output }) {
  const ruledOut = Array.isArray(output?.evidence_refs?.ruled_out)
    ? output.evidence_refs.ruled_out
    : [];
  if (!ruledOut.length) return null;
  return (
    <section className="rounded-xl border bg-background p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2 text-sm font-bold">
        <AlertTriangle className="h-4 w-4 text-amber-500" />
        Ruled-out hypotheses
      </div>
      <div className="grid gap-2">
        {ruledOut.map((item, index) => (
          <div
            key={item.id || index}
            className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[12px]"
          >
            <div className="font-semibold">{item.claim_id || item.role || 'Hypothesis'}</div>
            <div className="mt-1 text-muted-foreground">
              {item.snippet || citationLocation(item)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function rcaImpactOutput(output, citations) {
  if (!output || output?.findings?.cross_repo) return output;
  if (!citations.length) return output;
  const filesByPath = new Map();
  citations.forEach((citation) => {
    const existing = filesByPath.get(citation.file_path);
    const summary = `${citation.role || 'citation'} · ${citationLocation(citation)}`;
    if (existing) {
      existing.overview = [existing.overview, summary].filter(Boolean).join(' · ');
      return;
    }
    filesByPath.set(citation.file_path, {
      filename: citation.file_path,
      overview: summary,
    });
  });
  return {
    ...output,
    session_type: 'rca',
    findings: {
      ...(output.findings || {}),
      files: Array.from(filesByPath.values()),
    },
  };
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
  const citations = useMemo(
    () => citationsForOutput(output, evidenceItems, session, contextBundles),
    [contextBundles, evidenceItems, output, session]
  );
  const impactOutput = useMemo(() => rcaImpactOutput(output, citations), [citations, output]);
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
      if (isQueuedCommand(fixSession)) {
        // Command control queues the fix; the flow run is created later by a worker. Without this
        // branch the dispatch succeeded but the UI gave no feedback at all.
        toast.success(queuedCommandMessage(fixSession, 'Fix'));
      } else if (fixSession?.flow_run_id) {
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
        citations.length ? (
          <OutcomeChip key="citations" tone={citations.some((c) => c.verified) ? 'ok' : 'warn'}>
            {citations.length} citation{citations.length === 1 ? '' : 's'}
          </OutcomeChip>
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
            {citations.length ? (
              <>
                <SecHeader>Cited files</SecHeader>
                {citations.slice(0, 10).map((citation) => (
                  <FileRow
                    key={`${citation.id}-${citation.file_path}-${citation.start_line}`}
                    path={citationLocation(citation)}
                    dotClassName={citation.verified ? 'bg-emerald-500' : 'bg-amber-500'}
                    meta={citation.verified ? 'verified' : 'report'}
                  />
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
      id: 'citations',
      label: 'Citations',
      content: citations.length ? (
        <div className="space-y-2">
          {citations.slice(0, 8).map((citation) => (
            <div key={`${citation.id}-rail`} className="rounded-lg border bg-muted/10 px-2.5 py-2">
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    citation.verified ? 'bg-emerald-500' : 'bg-amber-500'
                  )}
                />
                <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] font-bold">
                  {citationLocation(citation)}
                </span>
              </div>
              <div className="mt-1 text-[10px] text-muted-foreground">
                {repoShort(citation.repo_full_name)} · {citation.role} ·{' '}
                {citation.verified ? 'verified' : 'report reference'}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState icon={SearchX} title="No citations">
          File and line evidence appears here when the RCA payload includes it.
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
      id: 'audit',
      label: 'Audit',
      content: (
        <PulseRcaContextAudit
          events={events}
          contextBundles={contextBundles}
          evidenceItems={evidenceItems}
          output={output}
        />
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
          {output?.evidence_refs?.report_markdown ? (
            <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:mt-3 prose-headings:text-sm prose-p:my-2 prose-li:my-1">
              <Streamdown>{output.evidence_refs.report_markdown}</Streamdown>
            </div>
          ) : (
            <>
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
            </>
          )}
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
      {/* ── left · RCA v3 evidence surface + timeline ── */}
      <div className="min-w-0 space-y-4">
        <RcaVerdictHero
          output={output}
          citations={citations}
          evidenceItems={evidenceItems}
          sessionActive={sessionActive}
        />
        <section>
          <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            <Network className="h-3.5 w-3.5 text-violet-500" />
            Causal graph
            {output?.findings?.cross_repo ? (
              <OutcomeChip tone="ok">cross-repo data</OutcomeChip>
            ) : (
              <OutcomeChip tone="warn">single-repo fallback</OutcomeChip>
            )}
          </div>
          <PulseCrossRepoImpact
            output={impactOutput}
            sessionActive={sessionActive}
            events={events}
          />
        </section>
        <RcaCitationsPanel citations={citations} />
        <RcaRuledOutPanel output={output} />
        <PulseRcaContextAudit
          events={events}
          contextBundles={contextBundles}
          evidenceItems={evidenceItems}
          output={output}
        />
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
                  <PulseRcaContextAudit
                    events={events}
                    contextBundles={contextBundles}
                    evidenceItems={evidenceItems}
                    output={output}
                  />
                ),
              },
            ]}
          />
        </section>
      </div>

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
