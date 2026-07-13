import { useMemo } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Coins,
  Database,
  FileDiff,
  GitFork,
  Layers,
  Network,
} from 'lucide-react';

import { EmptyState } from '@/components/pulse/atoms';
import { formatTokens } from '@/components/pulse/RunRail';
import { cn } from '@/lib/utils';

// Context-engine audit for an RCA run: where the code-index time went, which
// signals fed the context bundle, the dependency signals mapped in, and what
// span packing saved vs naive whole-file packing. All data comes from the
// code_index.* events (metadata.timings / index_mode) and the rca context
// bundle (metadata + dependencies) — nothing here is recomputed client-side.

const PHASES = [
  { key: 'git_s', label: 'git sync + checkout', bar: 'bg-amber-500' },
  { key: 'reuse_s', label: 'snapshot reuse', bar: 'bg-emerald-500' },
  { key: 'scan_s', label: 'scan · tree-sitter parse', bar: 'bg-sky-500' },
  { key: 'save_s', label: 'snapshot save (pg)', bar: 'bg-indigo-500' },
  { key: 'lexical_s', label: 'lexical index (bleve)', bar: 'bg-emerald-600' },
];

const fmtSecs = (s) => (s >= 10 ? `${Math.round(s)}s` : `${Math.round(s * 10) / 10}s`);

function AuditCard({ icon: Icon, title, subtitle, chips, children }) {
  return (
    <div className="mb-3.5 rounded-xl border bg-background p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0">
          <div className="text-[13px] font-bold leading-tight">{title}</div>
          {subtitle ? <div className="text-[11px] text-muted-foreground">{subtitle}</div> : null}
        </div>
        {chips?.length ? (
          <div className="ml-auto flex flex-wrap justify-end gap-1.5">{chips}</div>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function Tag({ tone = 'muted', children }) {
  const tones = {
    ok: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    sky: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
    vio: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
    warn: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    muted: 'border-border text-muted-foreground',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-bold',
        tones[tone] || tones.muted
      )}
    >
      {children}
    </span>
  );
}

function Stat({ value, label }) {
  return (
    <div className="rounded-lg border px-2.5 py-2">
      <div className="text-[15px] font-extrabold leading-tight">{value}</div>
      <div className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
    </div>
  );
}

function KV({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 text-[11.5px] text-muted-foreground">
      <span className="min-w-0 truncate">{label}</span>
      <span className="shrink-0 font-semibold text-foreground">{children}</span>
    </div>
  );
}

function SignalRow({ icon, title, desc, out }) {
  return (
    <div className="flex items-start gap-2.5 py-1.5">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg border bg-background text-[11px]">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[12px] font-bold leading-tight">{title}</div>
        {desc ? <div className="text-[10.5px] text-muted-foreground">{desc}</div> : null}
      </div>
      <span className="shrink-0 pt-0.5 font-mono text-[10.5px] font-semibold text-sky-600 dark:text-sky-400">
        {out}
      </span>
    </div>
  );
}

function PathList({ paths, limit = 10 }) {
  const visible = paths.slice(0, limit);
  const hidden = Math.max(0, paths.length - visible.length);
  return (
    <div className="space-y-1.5">
      {visible.map((path) => (
        <div
          key={path}
          className="truncate rounded-md border bg-muted/20 px-2 py-1 font-mono text-[10.5px] text-sky-600 dark:text-sky-400"
          title={path}
        >
          {path}
        </div>
      ))}
      {hidden > 0 ? (
        <div className="text-[10.5px] font-semibold text-muted-foreground">
          +{hidden} more context file{hidden === 1 ? '' : 's'}
        </div>
      ) : null}
    </div>
  );
}

function evidenceRepo(item, fallbackRepo = '') {
  const payload = item?.payload || {};
  return (
    payload.repo ||
    payload.repo_full_name ||
    payload.repository ||
    item?.repo_full_name ||
    fallbackRepo ||
    'repository unavailable'
  );
}

function evidenceResultSummary(item) {
  const payload = item?.payload || {};
  const parts = [];
  if (payload.query) parts.push(`query ${payload.query}`);
  if (payload.result_count != null) parts.push(`${payload.result_count} result(s)`);
  if (payload.conclusion) parts.push(payload.conclusion);
  if (Array.isArray(payload.files_touched) && payload.files_touched.length) {
    parts.push(`${payload.files_touched.length} file(s) touched`);
  }
  return parts.join(' · ') || item?.summary || '';
}

function GroundingLedger({ evidenceItems = [], output = null, contextBundles = [] }) {
  const fallbackRepo =
    output?.evidence_refs?.repo_full_name ||
    output?.findings?.cross_repo?.repo_full_name ||
    contextBundles.find((b) => b?.metadata?.repo_full_name)?.metadata?.repo_full_name ||
    '';
  const groups = new Map();
  evidenceItems.forEach((item) => {
    const repo = evidenceRepo(item, fallbackRepo);
    const list = groups.get(repo) || [];
    list.push(item);
    groups.set(repo, list);
  });
  const blindSpots = Array.isArray(output?.findings?.cross_repo?.unlinked_dependencies)
    ? output.findings.cross_repo.unlinked_dependencies
    : [];
  if (!groups.size && !blindSpots.length) return null;

  return (
    <AuditCard
      icon={Database}
      title="Grounding ledger"
      subtitle="retrievals, verified citations, and blind spots persisted by the RCA run"
      chips={[
        groups.size ? (
          <Tag key="repos" tone="sky">
            {groups.size} repo{groups.size === 1 ? '' : 's'}
          </Tag>
        ) : null,
        blindSpots.length ? (
          <Tag key="blind" tone="warn">
            {blindSpots.length} blind spot{blindSpots.length === 1 ? '' : 's'}
          </Tag>
        ) : null,
      ].filter(Boolean)}
    >
      <div className="space-y-3">
        {Array.from(groups.entries()).map(([repo, rows]) => (
          <div key={repo} className="rounded-lg border bg-muted/10">
            <div className="flex items-center gap-2 border-b px-3 py-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              <span className="min-w-0 truncate font-mono text-[11px] font-bold">{repo}</span>
              <span className="ml-auto text-[10px] font-semibold text-muted-foreground">
                {rows.length} item{rows.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="divide-y">
              {rows.map((item) => (
                <div key={item.id} className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag tone={item.evidence_type === 'blind_spot' ? 'warn' : 'muted'}>
                      {item.evidence_type || 'evidence'}
                    </Tag>
                    {item.confidence ? <Tag tone="sky">{item.confidence}</Tag> : null}
                    <span className="text-[11.5px] font-bold">{item.title || item.source}</span>
                  </div>
                  {evidenceResultSummary(item) ? (
                    <div className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
                      {evidenceResultSummary(item)}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ))}
        {blindSpots.map((spot, i) => (
          <div
            key={`${spot?.service || 'blind'}-${i}`}
            className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-800 dark:text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" />
            <div>
              <div className="font-bold">{spot?.service || spot?.repo || 'Unindexed service'}</div>
              <div className="text-amber-800/80 dark:text-amber-200/80">
                {spot?.reason || 'Pulse could not inspect this dependency for the RCA.'}
              </div>
            </div>
          </div>
        ))}
      </div>
    </AuditCard>
  );
}

function PrReviewContextAudit({ output, indexEvent, indexTimedOut }) {
  const evidence = output?.evidence_refs || output?.findings?.evidence_refs || {};
  const changedFiles = Array.isArray(evidence.files) ? evidence.files : [];
  const contextFiles = Array.isArray(evidence.context_files) ? evidence.context_files : [];
  const changedNames = new Set(changedFiles.map((f) => f.filename));
  const extraContextFiles = contextFiles.filter((path) => !changedNames.has(path));
  const changedCount = evidence.changed_files ?? output?.changed_files ?? changedFiles.length;
  const contextTokenEstimate = Number(evidence.context_tokens) || 0;
  const indexedFiles = Number(evidence.indexed_files) || 0;
  const indexedSymbols = Number(evidence.indexed_symbols) || 0;
  const dependencyEdges = Number(evidence.dependency_edges) || 0;
  const reviewMapping = evidence.review_comment_mapping || output?.findings?.comment_mapping || {};
  const inlineComments =
    Number(evidence.github_inline_comments_count) ||
    Number(reviewMapping.inline_comments_count) ||
    Number(reviewMapping.mapped_count) ||
    0;
  const bundleId = evidence.context_bundle_id || '';
  const repoIndexId = evidence.repo_index_id || '';
  const repoSnapshotId = evidence.repo_snapshot_id || '';
  const hasIndexStats = indexedFiles > 0 || indexedSymbols > 0 || dependencyEdges > 0;

  return (
    <div className="pb-1">
      <AuditCard
        icon={FileDiff}
        title="PR review context audit"
        subtitle="diff files, retrieved context, and GitHub comment mapping from the posted review payload"
        chips={[
          bundleId ? (
            <Tag key="bundle" tone="vio">
              bundle · {String(bundleId).slice(0, 8)}
            </Tag>
          ) : null,
          contextTokenEstimate > 0 ? (
            <Tag key="tokens" tone="sky">
              ~{formatTokens(contextTokenEstimate)} ctx tokens
            </Tag>
          ) : null,
        ].filter(Boolean)}
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat value={(changedCount || 0).toLocaleString()} label="changed diff files" />
          <Stat value={contextFiles.length.toLocaleString()} label="context files" />
          <Stat value={extraContextFiles.length.toLocaleString()} label="retrieved extras" />
          <Stat value={inlineComments.toLocaleString()} label="inline comments" />
        </div>
      </AuditCard>

      <AuditCard
        icon={Layers}
        title="Context enrichment — signal map"
        subtitle="honest PR-review fallback when the context-bundle table has no row"
        chips={[
          <Tag key="base" tone="ok">
            ✓ changed files kept
          </Tag>,
          extraContextFiles.length ? (
            <Tag key="extra" tone="sky">
              +{extraContextFiles.length} retrieved
            </Tag>
          ) : null,
        ].filter(Boolean)}
      >
        <SignalRow
          icon="Δ"
          title="PR diff files"
          desc="changed files from the GitHub pull-request diff"
          out={`${changedFiles.length || changedCount || 0} files`}
        />
        <SignalRow
          icon="⌁"
          title="In-repo retrieval context"
          desc="additional files Pulse supplied to ground the review"
          out={`+${extraContextFiles.length}`}
        />
        <SignalRow
          icon="⇄"
          title="GitHub comment mapping"
          desc="review findings mapped back onto pull-request diff lines"
          out={`${inlineComments} inline`}
        />
        {contextFiles.length ? (
          <div className="mt-3">
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
              Context files
            </div>
            <PathList paths={contextFiles} />
          </div>
        ) : (
          <div className="mt-2 rounded-lg border border-dashed px-3 py-2 text-[11.5px] text-muted-foreground">
            This review payload did not include a context_files list.
          </div>
        )}
      </AuditCard>

      <AuditCard
        icon={Database}
        title="Code index provenance"
        subtitle={
          indexEvent
            ? 'index event recorded in the session timeline'
            : 'index phase timings were not persisted for this older PR-review run'
        }
        chips={[
          indexTimedOut ? (
            <Tag key="timeout" tone="warn">
              index timed out
            </Tag>
          ) : indexEvent || hasIndexStats ? (
            <Tag key="ready" tone="ok">
              index evidence available
            </Tag>
          ) : null,
        ].filter(Boolean)}
      >
        {hasIndexStats ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat
              value={indexedFiles ? indexedFiles.toLocaleString() : '—'}
              label="files indexed"
            />
            <Stat
              value={indexedSymbols ? indexedSymbols.toLocaleString() : '—'}
              label="symbols indexed"
            />
            <Stat value={dependencyEdges ? formatTokens(dependencyEdges) : '—'} label="dep edges" />
          </div>
        ) : (
          <div className="text-[11.5px] text-muted-foreground">
            Repo-wide index counters were not recorded for this run.
          </div>
        )}

        {repoIndexId || repoSnapshotId ? (
          <div className="mt-2.5 rounded-lg border bg-muted/20 px-3 py-2">
            {repoIndexId ? <KV label="repo index">{String(repoIndexId).slice(0, 12)}</KV> : null}
            {repoSnapshotId ? (
              <KV label="repo snapshot">{String(repoSnapshotId).slice(0, 12)}</KV>
            ) : null}
          </div>
        ) : null}
      </AuditCard>
    </div>
  );
}

export default function PulseRcaContextAudit({
  events = [],
  contextBundles = [],
  evidenceItems = [],
  variant = 'rca',
  output = null,
}) {
  const indexEvent = useMemo(
    () => [...events].reverse().find((e) => e?.event_type === 'code_index.ready'),
    [events]
  );
  const indexTimedOut = useMemo(
    () => events.some((e) => e?.event_type === 'code_index.timeout'),
    [events]
  );
  const bundle = useMemo(
    () => contextBundles.find((b) => b?.bundle_type === variant) || contextBundles[0] || null,
    [contextBundles, variant]
  );

  const idxMeta = indexEvent?.metadata || {};
  const timings = idxMeta.timings || {};

  // Index-wide symbol count (distinct from the bundle's "symbols in ctx"). Prefer the
  // explicit evidence_refs field; fall back to parsing the code_index details line
  // ("symbols: 6319"). 0 when neither is present (older runs) → the tile is omitted.
  const indexedSymbols =
    Number(output?.findings?.evidence_refs?.indexed_symbols) ||
    Number(output?.evidence_refs?.indexed_symbols) ||
    parseInt(
      String((idxMeta.details || []).find((d) => /^symbols:/i.test(String(d))) || '').replace(
        /\D/g,
        ''
      ),
      10
    ) ||
    0;
  const phaseRows = PHASES.filter((p) => Number(timings[p.key]) > 0).map((p) => ({
    ...p,
    secs: Number(timings[p.key]),
  }));
  const maxSecs = Math.max(...phaseRows.map((p) => p.secs), 0.001);
  const totalSecs = Number(timings.total_s) || phaseRows.reduce((a, p) => a + p.secs, 0);

  const bMeta = bundle?.metadata || {};
  const deps = bundle?.dependencies || {};
  const depItems = Array.isArray(deps.items) ? deps.items : [];
  const pkgItems = Array.isArray(deps.external_package_items) ? deps.external_package_items : [];
  const tokenEstimate = Number(bundle?.token_estimate) || 0;
  const naiveEstimate = Number(bMeta.naive_token_estimate) || 0;
  const saved = Math.max(0, naiveEstimate - tokenEstimate);
  const savedPct = naiveEstimate > 0 ? Math.round((saved / naiveEstimate) * 100) : 0;
  const prEvidence = output?.evidence_refs || output?.findings?.evidence_refs || {};
  const hasPrReviewAudit =
    variant === 'pr_review' &&
    !bundle &&
    (Array.isArray(prEvidence.files) ||
      Array.isArray(prEvidence.context_files) ||
      Boolean(prEvidence.context_bundle_id) ||
      Number(prEvidence.indexed_files) > 0 ||
      Number(prEvidence.indexed_symbols) > 0);

  if (hasPrReviewAudit) {
    return (
      <PrReviewContextAudit output={output} indexEvent={indexEvent} indexTimedOut={indexTimedOut} />
    );
  }

  const ledger =
    variant === 'rca' ? (
      <GroundingLedger
        evidenceItems={evidenceItems}
        output={output}
        contextBundles={contextBundles}
      />
    ) : null;

  if (!indexEvent && !bundle) {
    return ledger ? (
      <div className="pb-1">{ledger}</div>
    ) : (
      <EmptyState icon={Database} title="No audit data yet">
        Index phase timings and the context bundle appear here once indexing runs.
      </EmptyState>
    );
  }

  return (
    <div className="pb-1">
      {ledger}

      {/* ── code index phase audit ── */}
      <AuditCard
        icon={Database}
        title="Code index — phase audit"
        subtitle="blocking phases only · semantic embedding runs detached"
        chips={[
          indexTimedOut ? (
            <Tag key="to" tone="warn">
              ⚠ index timed out
            </Tag>
          ) : indexEvent ? (
            <Tag key="ok" tone="ok">
              ✓ ready{totalSecs ? ` in ${fmtSecs(totalSecs)}` : ''}
            </Tag>
          ) : null,
          idxMeta.index_mode ? (
            <Tag key="mode" tone="sky">
              mode · {idxMeta.index_mode}
            </Tag>
          ) : null,
        ].filter(Boolean)}
      >
        {phaseRows.length ? (
          <div className="space-y-1.5">
            {phaseRows.map((p) => (
              <div
                key={p.key}
                className="grid grid-cols-[130px_minmax(0,1fr)_56px] items-center gap-2.5"
              >
                <span className="truncate text-[11px] font-semibold">{p.label}</span>
                <span className="relative h-3.5 overflow-hidden rounded bg-muted/60">
                  <span
                    className={cn('absolute inset-y-0 left-0 rounded', p.bar)}
                    style={{ width: `${Math.max(2, (p.secs / maxSecs) * 100)}%` }}
                  />
                </span>
                <span className="text-right font-mono text-[10.5px] text-muted-foreground">
                  {fmtSecs(p.secs)}
                </span>
              </div>
            ))}
            <div className="grid grid-cols-[130px_minmax(0,1fr)_56px] items-center gap-2.5">
              <span className="truncate text-[11px] font-semibold">semantic embed</span>
              <span className="relative h-3.5 overflow-hidden rounded bg-muted/60">
                <span className="absolute inset-0 rounded bg-[repeating-linear-gradient(45deg,rgba(139,92,246,.35)_0_6px,rgba(139,92,246,.12)_6px_12px)]" />
              </span>
              <span className="text-right font-mono text-[10.5px] text-violet-600 dark:text-violet-400">
                async
              </span>
            </div>
          </div>
        ) : (
          <div className="text-[11.5px] text-muted-foreground">
            No phase timings recorded for this run (older session).
          </div>
        )}
        <div className="mt-2.5 rounded-lg border border-violet-500/25 bg-violet-500/5 px-3 py-1.5 text-[11px] font-medium text-violet-700 dark:text-violet-300">
          ⧉ embeddings are detached from the RCA deadline — vectors reconcile in the background;
          existing vectors stay live until the new set is upserted
        </div>
      </AuditCard>

      {/* ── advanced code index ── */}
      <AuditCard
        icon={Boxes}
        title="Advanced code index"
        subtitle={
          idxMeta.index_mode === 'reused'
            ? 'snapshot reused — repository unchanged since last index'
            : 'fresh snapshot for this run'
        }
        chips={[
          <Tag key="l" tone="vio">
            graph + lexical + semantic
          </Tag>,
        ]}
      >
        <div
          className={cn(
            'grid grid-cols-2 gap-2',
            indexedSymbols > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
          )}
        >
          <Stat value={(idxMeta.files_total ?? 0).toLocaleString()} label="files" />
          {indexedSymbols > 0 ? (
            <Stat value={indexedSymbols.toLocaleString()} label="symbols indexed" />
          ) : null}
          <Stat value={(bMeta.symbol_count ?? 0).toLocaleString()} label="symbols in ctx" />
          <Stat
            value={(idxMeta.edges_total ?? depItems.length).toLocaleString()}
            label="dep edges"
          />
          <Stat
            value={(deps.external_package_count ?? pkgItems.length).toLocaleString()}
            label="packages"
          />
        </div>
      </AuditCard>

      {/* ── context enrichment signal map ── */}
      {bundle ? (
        <AuditCard
          icon={Layers}
          title="Context enrichment — signal map"
          subtitle={`bundle ${String(bundle.id || '').slice(0, 8)} · packing ${bMeta.packing || '—'}`}
          chips={[
            <Tag key="f" tone="ok">
              ✓ {bMeta.context_files ?? (bundle.file_paths || []).length} files kept
            </Tag>,
          ]}
        >
          <SignalRow
            icon="🎯"
            title={variant === 'pr_review' ? 'PR diff files' : 'Incident path match'}
            desc={
              variant === 'pr_review'
                ? 'files changed by the pull request — always kept as the base set'
                : 'filenames extracted from the incident text, validated against the tree'
            }
            out={`${(bMeta.changed_paths || []).length} files`}
          />
          <SignalRow
            icon="🔎"
            title="Similarity retrieval"
            desc="BM25 + vector fusion over the symbol index"
            out={`+${(bMeta.similarity_paths || []).length}`}
          />
          <SignalRow
            icon="🕸"
            title="Graph blast radius"
            desc="callers / callees of matched symbols"
            out={`+${(bMeta.graph_paths || []).length}`}
          />
          <SignalRow
            icon="🧬"
            title="Dependency signals"
            desc="import/call edges + external packages attached as structure"
            out={`${depItems.length + pkgItems.length} signals`}
          />
          <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-amber-500/40 bg-amber-500/5 px-3 py-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            ⚖ budget gate
            <span className="font-mono text-[10px] opacity-80">
              kept {bMeta.context_files ?? (bundle.file_paths || []).length} files · ~
              {formatTokens(tokenEstimate)} tokens
            </span>
          </div>
        </AuditCard>
      ) : null}

      {/* ── dependency signals ── */}
      {depItems.length || pkgItems.length ? (
        <AuditCard
          icon={Network}
          title="Dependency signals in bundle"
          subtitle="mapped into dependencies.items · external packages are risk_signal_only"
          chips={[
            <Tag key="e" tone="sky">
              {deps.count ?? depItems.length} edges
            </Tag>,
            pkgItems.length ? (
              <Tag key="p" tone="vio">
                {deps.external_package_count ?? pkgItems.length} packages
              </Tag>
            ) : null,
          ].filter(Boolean)}
        >
          {depItems.slice(0, 6).map((d, i) => (
            <div
              key={i}
              className="flex items-center gap-1.5 border-b border-dashed py-1 text-[10.5px] last:border-0"
            >
              <span className="min-w-0 flex-1 truncate font-mono text-sky-600 dark:text-sky-400">
                {d.from_file}
              </span>
              <GitFork className="h-3 w-3 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-mono text-sky-600 dark:text-sky-400">
                {d.to_ref}
              </span>
              <span className="shrink-0 text-muted-foreground">{d.edge_type}</span>
            </div>
          ))}
          {pkgItems.slice(0, 4).map((p, i) => (
            <KV
              key={`pkg-${i}`}
              label={
                <span className="font-mono text-[10.5px]">
                  {p.package_name} {p.version_spec || ''}
                </span>
              }
            >
              <Tag tone="muted">{p.ecosystem || 'pkg'}</Tag>
            </KV>
          ))}
        </AuditCard>
      ) : null}

      {/* ── token savings ── */}
      {bundle ? (
        <AuditCard
          icon={Coins}
          title="Token savings — context engine"
          subtitle="span packing vs whole-file · estimator bytes ÷ 4"
          chips={
            naiveEstimate > 0
              ? [
                  <Tag key="s" tone="ok">
                    −{savedPct}% input tokens
                  </Tag>,
                ]
              : []
          }
        >
          <div className="grid grid-cols-3 gap-2">
            <Stat
              value={naiveEstimate ? formatTokens(naiveEstimate) : '—'}
              label="whole-file (naive)"
            />
            <Stat value={formatTokens(tokenEstimate)} label="enriched bundle" />
            <Stat value={naiveEstimate ? formatTokens(saved) : '—'} label="tokens saved" />
          </div>
          {naiveEstimate > 0 ? (
            <div className="mt-2.5 space-y-1.5">
              <div className="grid grid-cols-[110px_minmax(0,1fr)_64px] items-center gap-2.5">
                <span className="text-[11px] font-semibold text-muted-foreground">whole-file</span>
                <span className="relative h-3 overflow-hidden rounded bg-muted/60">
                  <span
                    className="absolute inset-y-0 left-0 rounded bg-red-500/30 ring-1 ring-inset ring-red-500/50"
                    style={{ width: '100%' }}
                  />
                </span>
                <span className="text-right font-mono text-[10.5px] text-muted-foreground">
                  {formatTokens(naiveEstimate)}
                </span>
              </div>
              <div className="grid grid-cols-[110px_minmax(0,1fr)_64px] items-center gap-2.5">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  symbol spans
                </span>
                <span className="relative h-3 overflow-hidden rounded bg-muted/60">
                  <span
                    className="absolute inset-y-0 left-0 rounded bg-emerald-500"
                    style={{
                      width: `${Math.max(2, Math.round((tokenEstimate / naiveEstimate) * 100))}%`,
                    }}
                  />
                </span>
                <span className="text-right font-mono text-[10.5px] text-muted-foreground">
                  {formatTokens(tokenEstimate)}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-2 text-[11px] text-muted-foreground">
              Whole-file baseline unavailable for this run (older bundle without
              naive_token_estimate).
            </div>
          )}
        </AuditCard>
      ) : null}
    </div>
  );
}
