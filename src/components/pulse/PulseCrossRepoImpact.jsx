import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ExternalLink,
  MousePointerClick,
  Radius,
} from 'lucide-react';

import PulseImpactView from '@/components/pulse/PulseImpactView';
import { cn } from '@/lib/utils';

// ── Full-width cross-repo blast-radius section ───────────────────────────────
// HONESTY MANDATE: every repo, edge, risk level, route and call-site is derived from
// output.findings.cross_repo (or a cross_repo_impact.correlated event). Single-repo
// radius derives only from the run's changed files, changed symbols and review findings.
// There are NO hardcoded repos/symbols/routes/edges and NO fabricated CI statuses.
//   • no cross_repo (running, no output) → hidden; the live timeline owns in-progress UX
//   • cross_repo present but cross_repo_impacts empty/absent and no related_prs → honest single-repo
//     radial blast-radius graph derived from changed files/symbols/findings only
//   • any of cross_repo_impacts / api_contract_impacts / related_prs (>1) → "graph + list"
//     layout (docs/pulse/blast-radius-ux, issue #815): current PR fans out to one node per
//     connected repo; a synced, risk-sorted list keeps the rail scannable. Hovering a row
//     lights up its repo node + edge, and vice-versa.
//
// findings.cross_repo shape (serialized server-side from CodeImpactReport):
//   {
//     repo_full_name, index_status, max_depth,
//     changed_symbols: [{name, file, kind}],
//     served_routes: [string],
//     cross_repo_impacts: [{consumer_repo, via_routes:[string], calling_files:[string],
//                           tests_total:int, risk_level:string, linked:bool, indexed:bool}],
//     api_contract_impacts: [{provider_repo, service_name, via_routes:[string],
//                             calling_files:[string], handler_files:[string],
//                             risk_level:string, linked:bool, indexed:bool}],
//     unlinked_dependencies: [{service, reason}],
//     related_prs: [{repo_full_name, pr_number, title, current}]
//   }

// Edge + chip treatment per dependency type (mockup: SDK call solid violet, API route
// dashed sky, shared trace dotted slate).
const VIA_META = {
  sdk: {
    label: 'SDK call',
    stroke: '#8b5cf6',
    dash: '',
    chip: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  },
  route: {
    label: 'API route',
    stroke: '#3b82f6',
    dash: '6 5',
    chip: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
  trace: {
    label: 'shared trace',
    stroke: '#64748b',
    dash: '2 5',
    chip: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
  },
};

const CONNECTED_RISK = {
  high: { label: 'high', dot: '#e11d48', badge: 'bg-rose-500/10 text-rose-600 dark:text-rose-300' },
  medium: {
    label: 'med',
    dot: '#f59e0b',
    badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  low: {
    label: 'low',
    dot: '#059669',
    badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
};

const RISK_SORT_ORDER = { high: 0, medium: 1, low: 2, '': 3 };

function normalizeRiskLevel(value) {
  const risk = String(value || '').toLowerCase();
  if (risk === 'high' || risk === 'critical') return 'high';
  if (risk === 'medium' || risk === 'med') return 'medium';
  if (risk === 'low') return 'low';
  return '';
}

const repoShort = (full) =>
  String(full || '')
    .split('/')
    .pop() || String(full || '');

const fileRefPath = (ref) => {
  if (typeof ref === 'string') return ref;
  if (!ref || typeof ref !== 'object') return '';
  return ref.file || ref.file_path || ref.path || ref.filename || '';
};

const fileRefLine = (ref) => {
  if (!ref || typeof ref !== 'object') return '';
  const start = Number(ref.start_line || ref.line || ref.startLine) || 0;
  const end = Number(ref.end_line || ref.endLine) || 0;
  if (!start) return '';
  return end && end > start ? `${start}-${end}` : String(start);
};

const fileRefSymbol = (ref) => {
  if (!ref || typeof ref !== 'object') return '';
  return ref.symbol || ref.symbol_name || ref.name || '';
};

const fileRefDisplay = (ref) => {
  const path = fileRefPath(ref);
  const line = fileRefLine(ref);
  return line ? `${path}:${line}` : path;
};

const relatedPRRepo = (pr) => pr?.repo_full_name || pr?.repository || pr?.repo || '';
const relatedPRNumber = (pr) => Number(pr?.pr_number || pr?.number) || 0;
const relatedPRTitle = (pr) => String(pr?.title || '').trim();
// Only link out when the payload carries an explicit PR URL — never construct one
// (backend demo/placeholder repos like "org/repo" would otherwise produce dead links).
const relatedPRUrl = (pr) => String(pr?.pr_url || pr?.html_url || pr?.url || '').trim();

// Flatten cross_repo_impacts + api_contract_impacts + related_prs into one row per
// connected repo. Rows carry ONLY real payload facts (dependency type, routes/call-sites,
// tests_total, linked/indexed, risk_level, sibling PR number) — no fabricated CI status.
function buildConnectedRepos(cr) {
  const impacts = Array.isArray(cr?.cross_repo_impacts) ? cr.cross_repo_impacts : [];
  const apiContractImpacts = Array.isArray(cr?.api_contract_impacts) ? cr.api_contract_impacts : [];
  const relatedPRs = Array.isArray(cr?.related_prs) ? cr.related_prs : [];
  const current = currentRelatedPR(relatedPRs, cr?.repo_full_name);
  const rows = new Map();

  impacts.forEach((imp, i) => {
    const repo = imp?.consumer_repo || `consumer ${i + 1}`;
    const files = Array.isArray(imp?.calling_files) ? imp.calling_files : [];
    const routes = Array.isArray(imp?.via_routes) ? imp.via_routes : [];
    const via = files.length ? 'sdk' : 'route';
    const viaDetail = files.length
      ? fileRefSymbol(files[0]) || fileRefDisplay(files[0])
      : routes[0] || '';
    rows.set(repo, {
      key: repo,
      repo,
      role: 'consumer',
      via,
      viaDetail,
      risk: normalizeRiskLevel(imp?.risk_level),
      testsTotal: Number(imp?.tests_total) || 0,
      linked: Boolean(imp?.linked),
      indexed: Boolean(imp?.indexed),
      routeCount: routes.length,
      fileCount: files.length,
      prNumber: 0,
      prTitle: '',
      href: '',
    });
  });

  apiContractImpacts.forEach((imp, i) => {
    const repo = imp?.provider_repo || imp?.service_name || `provider ${i + 1}`;
    const routes = Array.isArray(imp?.via_routes) ? imp.via_routes : [];
    const files = Array.isArray(imp?.calling_files) ? imp.calling_files : [];
    const existing = rows.get(repo);
    if (existing) {
      existing.routeCount += routes.length;
      if (!existing.viaDetail) existing.viaDetail = routes[0] || '';
      return;
    }
    rows.set(repo, {
      key: repo,
      repo,
      role: 'provider',
      via: 'route',
      viaDetail: routes[0] || 'REST API contract',
      risk: normalizeRiskLevel(imp?.risk_level),
      testsTotal: 0,
      linked: Boolean(imp?.linked),
      indexed: Boolean(imp?.indexed),
      routeCount: routes.length,
      fileCount: files.length,
      prNumber: 0,
      prTitle: '',
      href: '',
    });
  });

  relatedPRs
    .filter((pr) => pr !== current)
    .forEach((pr) => {
      const repo = relatedPRRepo(pr);
      if (!repo) return;
      const prNumber = relatedPRNumber(pr);
      const existing = rows.get(repo);
      if (existing) {
        // Same repo reached via code intelligence AND a sibling PR — keep the code edge,
        // attach the real PR reference.
        existing.prNumber = existing.prNumber || prNumber;
        existing.prTitle = existing.prTitle || relatedPRTitle(pr);
        existing.href = existing.href || relatedPRUrl(pr);
        return;
      }
      rows.set(`${repo}#${prNumber}`, {
        key: `${repo}#${prNumber}`,
        repo,
        role: 'related PR',
        via: 'trace',
        viaDetail: relatedPRTitle(pr),
        risk: '',
        testsTotal: 0,
        linked: false,
        indexed: false,
        routeCount: 0,
        fileCount: 0,
        prNumber,
        prTitle: relatedPRTitle(pr),
        href: relatedPRUrl(pr),
      });
    });

  return Array.from(rows.values()).sort(
    (a, b) =>
      (RISK_SORT_ORDER[a.risk] ?? 3) - (RISK_SORT_ORDER[b.risk] ?? 3) ||
      a.repo.localeCompare(b.repo)
  );
}

function currentRelatedPR(relatedPRs, repoFullName) {
  return (
    relatedPRs.find((pr) => pr?.current) ||
    relatedPRs.find((pr) => relatedPRRepo(pr) === repoFullName) ||
    relatedPRs[0] ||
    null
  );
}

function crossRepoFromCorrelatedEvents(events) {
  const correlated = Array.isArray(events)
    ? [...events]
        .reverse()
        .find(
          (event) =>
            event?.event_type === 'cross_repo_impact.correlated' &&
            Array.isArray(event?.metadata?.related_prs) &&
            event.metadata.related_prs.length > 1
        )
    : null;
  if (!correlated) return null;

  const relatedPRs = correlated.metadata.related_prs;
  const current = currentRelatedPR(relatedPRs);
  return {
    repo_full_name: relatedPRRepo(current) || relatedPRRepo(relatedPRs[0]),
    index_status: 'correlated_pr_set',
    max_depth: 0,
    changed_symbols: [],
    served_routes: [],
    cross_repo_impacts: [],
    unlinked_dependencies: [],
    related_prs: relatedPRs,
    correlation: {
      kind: correlated.metadata?.trace_id ? 'shared_trace' : 'explicit_pr_references',
      trace_id: correlated.metadata?.trace_id || '',
      source: correlated.metadata?.source || 'github_open_prs',
    },
  };
}

// Compact, truthful facts line for a connected-repo row (counts come straight from the payload).
function connectedRowFacts(row) {
  const facts = [];
  if (row.fileCount) facts.push(`${row.fileCount} call-site${row.fileCount === 1 ? '' : 's'}`);
  if (row.routeCount) facts.push(`${row.routeCount} route${row.routeCount === 1 ? '' : 's'}`);
  if (row.testsTotal) facts.push(`${row.testsTotal} test${row.testsTotal === 1 ? '' : 's'}`);
  if (row.via === 'trace' && row.prTitle) facts.push(row.prTitle);
  if (!facts.length && row.viaDetail) facts.push(row.viaDetail);
  return facts.join(' · ');
}

const SINGLE_REPO_RISK = {
  high: {
    label: 'high',
    stroke: '#e11d48',
    fill: '#e11d4820',
    text: 'text-rose-600 dark:text-rose-400',
    ring: 178,
    radius: 17,
  },
  medium: {
    label: 'medium',
    stroke: '#f59e0b',
    fill: '#f59e0b20',
    text: 'text-amber-600 dark:text-amber-400',
    ring: 146,
    radius: 15,
  },
  low: {
    label: 'low',
    stroke: '#059669',
    fill: '#05966920',
    text: 'text-emerald-600 dark:text-emerald-400',
    ring: 108,
    radius: 13,
  },
};

function basename(path) {
  const value = String(path || '').trim();
  return value.split('/').filter(Boolean).pop() || value;
}

function truncateLabel(value, max = 24) {
  const text = String(value || '').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function truncateSvgText(value, max = 30, mode = 'end') {
  const text = String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || text.length <= max) return text;
  if (max <= 1) return '…';
  return mode === 'start' ? `…${text.slice(-(max - 1))}` : `${text.slice(0, max - 1)}…`;
}

function commentRisk(comment) {
  const severity = String(comment?.severity || comment?.level || '').toLowerCase();
  if (['error', 'critical', 'high', 'blocking'].includes(severity)) return 'high';
  if (['warning', 'medium'].includes(severity)) return 'medium';
  return 'low';
}

function strongerRisk(a, b) {
  const order = { low: 0, medium: 1, high: 2 };
  return order[b] > order[a] ? b : a;
}

function buildSingleRepoNodes(output, cr) {
  const evidence = output?.evidence_refs || {};
  const comments = Array.isArray(output?.findings?.comments) ? output.findings.comments : [];
  const findingsFiles = Array.isArray(output?.findings?.files) ? output.findings.files : [];
  const evidenceFiles = Array.isArray(evidence.files) ? evidence.files : [];
  const changedSymbols = Array.isArray(cr?.changed_symbols) ? cr.changed_symbols : [];
  const byKey = new Map();

  const upsert = (raw) => {
    const key = raw.key || raw.file || raw.label;
    if (!key) return;
    const existing = byKey.get(key);
    if (existing) {
      const keepSymbolLabel = existing.source === 'symbol' && raw.source !== 'symbol';
      byKey.set(key, {
        ...existing,
        ...raw,
        label: keepSymbolLabel ? existing.label : raw.label || existing.label,
        kind: keepSymbolLabel ? existing.kind : raw.kind || existing.kind,
        source: keepSymbolLabel ? existing.source : raw.source || existing.source,
        risk: strongerRisk(existing.risk || 'low', raw.risk || 'low'),
        findings: (existing.findings || 0) + (raw.findings || 0),
      });
      return;
    }
    byKey.set(key, {
      risk: 'low',
      findings: 0,
      ...raw,
    });
  };

  changedSymbols.forEach((symbol) => {
    const label = symbol?.name || basename(symbol?.file) || 'changed symbol';
    upsert({
      key: symbol?.file || label,
      label,
      sub: symbol?.file || symbol?.kind || 'changed symbol',
      kind: symbol?.kind || 'symbol',
      risk: 'low',
      source: 'symbol',
    });
  });

  evidenceFiles.forEach((file) => {
    const changes =
      Number(file?.changes) || Number(file?.additions || 0) + Number(file?.deletions || 0);
    upsert({
      key: file?.filename,
      label: basename(file?.filename),
      sub: file?.filename || 'changed file',
      kind: file?.status || 'file',
      risk: changes >= 150 ? 'medium' : 'low',
      changes,
      source: 'file',
    });
  });

  findingsFiles.forEach((file) => {
    upsert({
      key: file?.filename,
      label: basename(file?.filename),
      sub: file?.overview || file?.filename || 'reviewed file',
      kind: 'reviewed file',
      risk: 'low',
      source: 'review',
    });
  });

  comments.forEach((comment) => {
    const risk = commentRisk(comment);
    upsert({
      key: comment?.path || comment?.filename || comment?.file,
      label:
        basename(comment?.path || comment?.filename || comment?.file) ||
        comment?.finding_id ||
        'finding',
      sub: comment?.body || comment?.finding_id || 'review finding',
      kind: risk === 'high' ? 'blocking finding' : 'finding',
      risk,
      findings: 1,
      source: 'finding',
    });
  });

  const nodes = Array.from(byKey.values())
    .filter((node) => node.label)
    .sort((a, b) => {
      const riskOrder = { high: 0, medium: 1, low: 2 };
      const ar = riskOrder[a.risk] ?? 2;
      const br = riskOrder[b.risk] ?? 2;
      if (ar !== br) return ar - br;
      return String(a.label).localeCompare(String(b.label));
    })
    .slice(0, 10);

  if (nodes.length) return nodes;

  const repoFullName =
    cr?.repo_full_name || output?.repo_full_name || evidence.repo_full_name || evidence.head_repo;
  return [
    {
      key: repoFullName || 'this repository',
      label: repoShort(repoFullName) || 'changed repo',
      sub: repoFullName || 'single repository',
      kind: 'repository',
      risk: 'low',
      findings: 0,
    },
  ];
}

function buildSingleRepoMetrics(output, cr, nodes) {
  const evidence = output?.evidence_refs || {};
  const comments = Array.isArray(output?.findings?.comments) ? output.findings.comments : [];
  const changedFiles =
    Number(evidence.changed_files) ||
    Number(output?.changed_files) ||
    (Array.isArray(evidence.files) ? evidence.files.length : 0) ||
    (Array.isArray(output?.findings?.files) ? output.findings.files.length : 0);
  const indexedSymbols = Number(evidence.indexed_symbols) || Number(cr?.indexed_symbols) || 0;
  const indexedFiles = Number(evidence.indexed_files) || Number(cr?.indexed_files) || 0;
  const high = nodes.filter((n) => n.risk === 'high').length;
  const medium = nodes.filter((n) => n.risk === 'medium').length;
  const low = nodes.filter((n) => n.risk === 'low').length;

  return {
    changedFiles,
    indexedSymbols,
    indexedFiles,
    findings: comments.length,
    high,
    medium,
    low,
    cached: indexedSymbols || indexedFiles || nodes.length,
  };
}

function SingleRepoBlastRadiusView({ output = null, cr = null }) {
  const [focusedKey, setFocusedKey] = useState(null);
  const nodes = useMemo(() => buildSingleRepoNodes(output, cr), [output, cr]);
  const metrics = useMemo(() => buildSingleRepoMetrics(output, cr, nodes), [output, cr, nodes]);
  const evidence = output?.evidence_refs || {};
  // PR-review payloads also run on the native_pulse runner — a PR reference means this is
  // a review, not RCA citation evidence. Like the repo metadata fallbacks, PR markers may
  // live on the output itself or only under evidence_refs.
  const isPrReview = Boolean(
    output?.pr_number ||
    output?.pr_url ||
    output?.review_status ||
    evidence.pr_number ||
    evidence.pr_url
  );
  const rcaMode =
    output?.session_type === 'rca' || (!isPrReview && evidence.runner === 'native_pulse');
  const fileMetricLabel = rcaMode ? 'cited files' : 'changed files';
  const nodeSourceLabel = rcaMode ? 'citation nodes' : 'selected';
  const repoFullName =
    cr?.repo_full_name ||
    output?.repo_full_name ||
    evidence.repo_full_name ||
    evidence.head_repo ||
    '';
  const selected = nodes.find((node) => node.key === focusedKey) || nodes[0] || null;
  const selectedStyle = SINGLE_REPO_RISK[selected?.risk] || SINGLE_REPO_RISK.low;
  const cx = 382;
  const cy = 218;

  const plotted = nodes.map((node, index) => {
    const risk = SINGLE_REPO_RISK[node.risk] || SINGLE_REPO_RISK.low;
    const angle = (-90 + (360 / Math.max(nodes.length, 1)) * index) * (Math.PI / 180);
    const radius = risk.ring;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    const labelX = cx + Math.cos(angle) * (radius + 40);
    const radialLabelY = cy + Math.sin(angle) * (radius + 34);
    // Use the extra viewBox headroom to separate a top-edge label from the
    // finding count rendered immediately above its node.
    const labelY = radialLabelY < 18 ? radialLabelY - 16 : radialLabelY;
    return { ...node, x, y, labelX, labelY, riskStyle: risk };
  });

  return (
    <div className="overflow-hidden rounded-xl border bg-background shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Radius className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[15px] font-bold">
              Blast radius
              <span className="text-[12px] font-medium text-muted-foreground">
                outer ring = {metrics.high + metrics.medium + metrics.low} {nodeSourceLabel} ·{' '}
                {metrics.cached.toLocaleString()} cached · node size = P(fail)
              </span>
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              {repoFullName || 'single repository'} · in-repo impact graph
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          {Object.values(SINGLE_REPO_RISK).map((risk) => (
            <span key={risk.label} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: risk.stroke }} />
              {risk.label}
            </span>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_280px]">
        <div className="relative min-h-[460px] overflow-hidden border-b bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.08),transparent_38%)] lg:border-b-0 lg:border-r">
          {/* Reserve headroom above y=0 so the top ring label remains above its node. */}
          <svg
            viewBox="0 -32 760 472"
            className="block h-[460px] w-full"
            role="img"
            aria-label="Single-repo blast radius graph"
          >
            {[86, 146, 178].map((radius) => (
              <circle
                key={radius}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeDasharray="3 8"
                strokeOpacity={0.16}
                className="text-sky-700 dark:text-sky-300"
              />
            ))}

            {plotted.map((node) => (
              <line
                key={`edge-${node.key}`}
                x1={cx}
                y1={cy}
                x2={node.x}
                y2={node.y}
                stroke="currentColor"
                strokeOpacity={focusedKey === node.key ? 0.36 : 0.18}
                strokeWidth={focusedKey === node.key ? 2 : 1.4}
                className="text-slate-500 dark:text-slate-300"
              />
            ))}

            <circle cx={cx} cy={cy} r={36} fill="#466bb4" />
            <text x={cx} y={cy + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="white">
              AZ
            </text>
            <text
              x={cx}
              y={cy + 64}
              textAnchor="middle"
              fontSize="14"
              fontWeight="800"
              fill="currentColor"
              className="text-foreground"
            >
              {rcaMode ? 'cited core' : 'changed core'}
            </text>

            {plotted.map((node) => {
              const isSelected = selected?.key === node.key;
              const nodeRadius = node.riskStyle.radius + (isSelected ? 3 : 0);
              return (
                <g
                  key={node.key}
                  className="cursor-pointer focus:outline-none"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setFocusedKey(node.key)}
                  onFocus={() => setFocusedKey(node.key)}
                  role="button"
                  tabIndex="0"
                  aria-pressed={isSelected}
                  data-selected={isSelected ? 'true' : undefined}
                  style={{ outline: 'none' }}
                >
                  {isSelected ? (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={nodeRadius + 6}
                      fill="none"
                      stroke={node.riskStyle.stroke}
                      strokeOpacity={0.32}
                      strokeWidth={5}
                    />
                  ) : null}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={nodeRadius}
                    fill={node.riskStyle.fill}
                    stroke={node.riskStyle.stroke}
                    strokeWidth={isSelected ? 3.5 : 2}
                  />
                  <circle cx={node.x} cy={node.y} r={6} fill={node.riskStyle.stroke} />
                  <text
                    x={node.labelX}
                    y={node.labelY}
                    textAnchor={
                      node.labelX < cx - 20 ? 'end' : node.labelX > cx + 20 ? 'start' : 'middle'
                    }
                    fontSize="11.5"
                    fontWeight="700"
                    fill="currentColor"
                    className="text-slate-700 dark:text-slate-200"
                  >
                    {truncateLabel(node.label, 28)}
                  </text>
                  {node.findings > 0 ? (
                    <text
                      x={node.x}
                      y={node.y - nodeRadius - 7}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="800"
                      fill={node.riskStyle.stroke}
                    >
                      {node.findings}
                    </text>
                  ) : null}
                </g>
              );
            })}

            <text
              x={cx + 130}
              y={cy - 16}
              fontSize="12"
              fill="currentColor"
              className="text-muted-foreground"
            >
              no external consumers
            </text>
          </svg>
        </div>

        <div className="p-4">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            In-repo radius
          </div>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <div className="rounded-lg border bg-muted/10 p-2">
              <div className="font-mono text-xl font-black">
                {metrics.changedFiles || nodes.length}
              </div>
              <div className="text-[10px] font-bold uppercase text-muted-foreground">
                {fileMetricLabel}
              </div>
            </div>
            <div className="rounded-lg border bg-muted/10 p-2">
              <div className="font-mono text-xl font-black">{metrics.findings}</div>
              <div className="text-[10px] font-bold uppercase text-muted-foreground">findings</div>
            </div>
          </div>

          <div className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Focus
          </div>
          <div className="mb-3 rounded-lg border bg-muted/15 p-3 text-[12px] leading-relaxed">
            <div className={cn('mb-1 font-mono text-[12px] font-bold', selectedStyle.text)}>
              {selected?.label || (rcaMode ? 'RCA citation focus' : 'changed core')}
            </div>
            <div className="line-clamp-4 text-muted-foreground">
              {selected?.sub || 'Click any node to focus the impact rail.'}
            </div>
          </div>

          <div className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Risk shape
          </div>
          <div className="space-y-2">
            {Object.entries({
              high: metrics.high,
              medium: metrics.medium,
              low: metrics.low,
            }).map(([risk, count]) => {
              const style = SINGLE_REPO_RISK[risk];
              const pct = nodes.length ? Math.max(8, Math.round((count / nodes.length) * 100)) : 0;
              return (
                <div key={risk}>
                  <div className="mb-1 flex justify-between text-[10px] font-semibold uppercase text-muted-foreground">
                    <span>{risk}</span>
                    <span>{count}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted">
                    <div
                      className="h-1.5 rounded-full"
                      style={{ width: `${count ? pct : 0}%`, backgroundColor: style.stroke }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 border-t px-4 py-2 text-[11px] text-muted-foreground">
        <MousePointerClick className="h-3.5 w-3.5" />
        Click any node to focus the impact rail · outer ring is{' '}
        {rcaMode ? 'RCA citation evidence' : 'selected changed files/findings'} by P(fail) · this
        single-repo view does not fabricate downstream dependencies
      </div>
    </div>
  );
}

export default function PulseCrossRepoImpact({
  output = null,
  sessionActive = false,
  events = [],
}) {
  const eventCrossRepo = useMemo(() => crossRepoFromCorrelatedEvents(events), [events]);
  const cr = output?.findings?.cross_repo || eventCrossRepo || null;
  const [hoveredKey, setHoveredKey] = useState(null);
  const [selectedKey, setSelectedKey] = useState(null);

  const impacts = useMemo(
    () => (Array.isArray(cr?.cross_repo_impacts) ? cr.cross_repo_impacts : []),
    [cr]
  );
  const apiContractImpacts = useMemo(
    () => (Array.isArray(cr?.api_contract_impacts) ? cr.api_contract_impacts : []),
    [cr]
  );
  const relatedPRs = useMemo(() => (Array.isArray(cr?.related_prs) ? cr.related_prs : []), [cr]);
  const hasAPIContractCrossRepo = apiContractImpacts.length > 0;
  const hasCodeIntelCrossRepo = impacts.length > 0 || hasAPIContractCrossRepo;
  const hasRelatedPRSet = !hasCodeIntelCrossRepo && relatedPRs.length > 1;
  const hasCrossRepo = hasCodeIntelCrossRepo || hasRelatedPRSet;
  const traceId = String(cr?.correlation?.trace_id || '').trim();

  const connected = useMemo(
    () => (hasCrossRepo ? buildConnectedRepos(cr) : []),
    [cr, hasCrossRepo]
  );
  const unavailable = useMemo(() => {
    if (cr?.error || cr?.index_status === 'failed') {
      return {
        title: 'Cross-repo blast radius unavailable',
        message: cr?.error || 'The cross-repo graph failed while computing this review.',
      };
    }
    const failures = Array.isArray(events)
      ? events.filter((e) =>
          ['cross_repo_impact.failed', 'code_index.failed', 'code_index.timeout'].includes(
            e?.event_type
          )
        )
      : [];
    const last = failures[failures.length - 1];
    if (!last) return null;
    return {
      title:
        last.event_type === 'cross_repo_impact.failed'
          ? 'Cross-repo blast radius unavailable'
          : 'Native code index unavailable',
      message:
        last.message ||
        last.title ||
        'The cross-repo graph could not be computed for this review run.',
    };
  }, [cr, events]);

  // Source card facts: the changed repo + its PR number (from the review output itself
  // or the payload's current related PR — never invented).
  const currentPR = useMemo(
    () => currentRelatedPR(relatedPRs, cr?.repo_full_name),
    [cr, relatedPRs]
  );
  const sourceRepo = cr?.repo_full_name || relatedPRRepo(currentPR) || 'this repository';
  const sourcePrNumber = relatedPRNumber(currentPR) || Number(output?.pr_number) || 0;

  // ── State 1 · running, no impact computed yet ──
  if (!cr) {
    if (sessionActive && !output) {
      return null;
    }
    // completed run that produced no cross_repo block because the impact phase failed.
    // Do not claim "single-repo" here: this run never produced a cross-repo verdict.
    if (unavailable) {
      return (
        <div className="rounded-xl border bg-background p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            <Radius className="h-3.5 w-3.5 text-violet-500" />
            Cross-repo blast radius
          </div>
          <div className="mb-3 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[12px] leading-relaxed text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
            <div>
              <div className="font-bold">{unavailable.title}</div>
              <div className="mt-0.5 text-amber-800/80 dark:text-amber-200/80">
                {unavailable.message}
              </div>
            </div>
          </div>
          <PulseImpactView output={output} />
        </div>
      );
    }
    // completed run that produced no cross_repo block at all → honest single-repo radius
    return (
      <div className="space-y-3 rounded-xl border bg-background p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          <Radius className="h-3.5 w-3.5 text-violet-500" />
          Cross-repo blast radius
        </div>
        <SingleRepoBlastRadiusView output={output} />
        <PulseImpactView output={output} />
      </div>
    );
  }

  // ── State 2 · honest single-repo (cross_repo present but no consumers/correlated PRs) ──
  if (!hasCrossRepo) {
    if (unavailable) {
      return (
        <div className="rounded-xl border bg-background p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            <Radius className="h-3.5 w-3.5 text-violet-500" />
            Cross-repo blast radius
          </div>
          <div className="mb-3 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[12px] leading-relaxed text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
            <div>
              <div className="font-bold">{unavailable.title}</div>
              <div className="mt-0.5 text-amber-800/80 dark:text-amber-200/80">
                {unavailable.message}
              </div>
            </div>
          </div>
          <PulseImpactView output={output} />
        </div>
      );
    }
    return (
      <div className="space-y-3 rounded-xl border bg-background p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          <Radius className="h-3.5 w-3.5 text-violet-500" />
          Cross-repo blast radius
          <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-violet-700 dark:text-violet-300">
            Pulse only
          </span>
        </div>
        <SingleRepoBlastRadiusView output={output} cr={cr} />
        <PulseImpactView output={output} />
      </div>
    );
  }

  // ── State 3 · graph + list (issue #815): current PR fans out to connected repos ──
  const STAGE_W = 560;
  const SRC_X = 20;
  const SRC_W = 152;
  const TARGET_W = 250;
  const TARGET_X = STAGE_W - TARGET_W - 16;
  const ROW_H = 56;
  const ROW_GAP = 14;
  const STAGE_TOP = 26;
  const stageH = Math.max(
    300,
    STAGE_TOP * 2 + connected.length * ROW_H + Math.max(connected.length - 1, 0) * ROW_GAP + 30
  );
  const srcCy = stageH / 2;
  const targetTop = (i) => STAGE_TOP + i * (ROW_H + ROW_GAP);
  const activeKey = hoveredKey || selectedKey;
  const viaTypesPresent = Array.from(new Set(connected.map((row) => row.via)));
  const toggleSelected = (key) => setSelectedKey((prev) => (prev === key ? null : key));

  return (
    <div
      data-testid="cross-repo-blast-radius"
      className="overflow-hidden rounded-xl border bg-background shadow-sm"
    >
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b bg-muted/20 px-4 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <Radius className="mt-0.5 h-4 w-4 text-violet-500" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[14px] font-bold">
              Cross-repo blast radius
              <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                {connected.length} repo dep{connected.length === 1 ? '' : 's'}
              </span>
              {hasRelatedPRSet ? (
                <span className="rounded-full border border-slate-500/30 bg-slate-500/10 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                  PR set
                </span>
              ) : null}
            </div>
            <div className="text-[11px] text-muted-foreground">
              Graph shows the connections; list stays scannable. Hover a row — its repo &amp; edge
              light up (and vice-versa).
            </div>
          </div>
        </div>
        {traceId ? (
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
            shared trace · <span className="truncate font-mono">{traceId}</span>
          </span>
        ) : null}
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* ── fan graph: source PR → one node per connected repo ── */}
        <div className="relative overflow-x-auto border-b lg:border-b-0 lg:border-r">
          <svg
            viewBox={`0 0 ${STAGE_W} ${stageH}`}
            className="block w-full"
            style={{ minWidth: 480 }}
            role="img"
            aria-label="Cross-repo blast radius graph"
          >
            {/* edges */}
            {connected.map((row, i) => {
              const via = VIA_META[row.via] || VIA_META.trace;
              const x1 = SRC_X + SRC_W;
              const x2 = TARGET_X;
              const y2 = targetTop(i) + ROW_H / 2;
              const mx = (x1 + x2) / 2;
              const isActive = activeKey === row.key;
              return (
                <path
                  key={`edge-${row.key}`}
                  data-testid="cross-repo-flow-edge"
                  data-via={row.via}
                  d={`M ${x1} ${srcCy} C ${mx} ${srcCy}, ${mx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={via.stroke}
                  strokeWidth={isActive ? 3.2 : 2}
                  strokeOpacity={isActive ? 0.95 : 0.6}
                  strokeDasharray={via.dash || undefined}
                  strokeLinecap="round"
                >
                  <animate
                    attributeName="stroke-dashoffset"
                    from="22"
                    to="0"
                    dur="1.2s"
                    repeatCount="indefinite"
                  />
                </path>
              );
            })}

            {/* source node — the current PR in the changed repo */}
            <g data-testid="cross-repo-source-node">
              <rect
                x={SRC_X}
                y={srcCy - 44}
                width={SRC_W}
                height={88}
                rx={12}
                fill="var(--background, #fff)"
                stroke="#10b981"
                strokeWidth={1.5}
              />
              <text
                x={SRC_X + 14}
                y={srcCy - 26}
                fontSize={8.5}
                fontWeight={700}
                letterSpacing="0.06em"
                fill="currentColor"
                className="text-muted-foreground"
              >
                CURRENT PR · CHANGED
              </text>
              <circle cx={SRC_X + 18} cy={srcCy - 6} r={4} fill="#10b981" />
              <text
                x={SRC_X + 28}
                y={srcCy - 2}
                fontSize={12.5}
                fontWeight={800}
                fill="currentColor"
                className="text-foreground"
              >
                {truncateSvgText(repoShort(sourceRepo), 16)}
              </text>
              {sourcePrNumber ? (
                <text
                  x={SRC_X + 14}
                  y={srcCy + 26}
                  fontSize={16}
                  fontWeight={800}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  fill="currentColor"
                  className="text-foreground"
                >
                  #{sourcePrNumber}
                </text>
              ) : null}
            </g>

            {/* target nodes */}
            {connected.map((row, i) => {
              const via = VIA_META[row.via] || VIA_META.trace;
              const risk = CONNECTED_RISK[row.risk] || null;
              const y = targetTop(i);
              const isActive = activeKey === row.key;
              return (
                <g
                  key={`node-${row.key}`}
                  data-testid="cross-repo-repo-node"
                  data-active={isActive ? 'true' : undefined}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredKey(row.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => toggleSelected(row.key)}
                >
                  <title>{[row.repo, row.viaDetail].filter(Boolean).join(' — ')}</title>
                  <rect
                    x={TARGET_X}
                    y={y}
                    width={TARGET_W}
                    height={ROW_H}
                    rx={11}
                    fill="var(--background, #fff)"
                    stroke={isActive ? '#8b5cf6' : 'currentColor'}
                    strokeOpacity={isActive ? 0.9 : 0.25}
                    strokeWidth={isActive ? 1.8 : 1}
                  />
                  <circle
                    cx={TARGET_X + 16}
                    cy={y + 21}
                    r={4.5}
                    fill={risk ? risk.dot : '#94a3b8'}
                  />
                  <text
                    x={TARGET_X + 28}
                    y={y + 25}
                    fontSize={12}
                    fontWeight={700}
                    fill="currentColor"
                    className="text-foreground"
                  >
                    {truncateSvgText(repoShort(row.repo), 20)}
                    {row.prNumber ? (
                      <tspan
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        fontWeight={600}
                        fill="#64748b"
                      >
                        {` #${row.prNumber}`}
                      </tspan>
                    ) : null}
                  </text>
                  <text
                    x={TARGET_X + 28}
                    y={y + 42}
                    fontSize={9.5}
                    fill="currentColor"
                    className="text-muted-foreground"
                  >
                    {truncateSvgText(
                      `${via.label}${row.viaDetail ? ` · ${row.viaDetail}` : ''}`,
                      42
                    )}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* legend — only edge types actually present */}
          <div className="absolute bottom-2 left-3 flex flex-wrap items-center gap-3 rounded-lg border bg-background/90 px-2.5 py-1.5 text-[10px] font-semibold text-muted-foreground">
            {viaTypesPresent.map((via) => (
              <span key={via} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block w-4"
                  style={{
                    borderTopWidth: 2.5,
                    borderTopColor: VIA_META[via].stroke,
                    borderTopStyle: via === 'sdk' ? 'solid' : via === 'route' ? 'dashed' : 'dotted',
                  }}
                />
                {VIA_META[via].label}
              </span>
            ))}
          </div>
        </div>

        {/* ── synced list rail ── */}
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center justify-between border-b px-4 py-2.5">
            <div className="text-[13px] font-extrabold">
              <span className="font-mono text-[15px] text-violet-600 dark:text-violet-400">
                {connected.length}
              </span>{' '}
              connected repo{connected.length === 1 ? '' : 's'}
            </div>
            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
              <ArrowDownWideNarrow className="h-3 w-3" />
              risk
            </div>
          </div>
          <ul className="m-0 list-none p-0">
            {connected.map((row) => {
              const via = VIA_META[row.via] || VIA_META.trace;
              const risk = CONNECTED_RISK[row.risk] || null;
              const facts = connectedRowFacts(row);
              return (
                <li key={row.key} className="border-b last:border-b-0">
                  <div
                    role="button"
                    tabIndex={0}
                    data-testid="cross-repo-repo-row"
                    aria-pressed={selectedKey === row.key}
                    onMouseEnter={() => setHoveredKey(row.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() => toggleSelected(row.key)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        toggleSelected(row.key);
                      }
                    }}
                    className={cn(
                      'flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-muted/40',
                      activeKey === row.key && 'bg-violet-500/5'
                    )}
                  >
                    <span
                      className="h-2 w-2 flex-none rounded-full"
                      style={{ backgroundColor: risk ? risk.dot : '#94a3b8' }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-1.5">
                        <span className="truncate text-[12px] font-bold">
                          {repoShort(row.repo)}
                        </span>
                        {row.prNumber ? (
                          <span className="flex-none font-mono text-[10.5px] text-muted-foreground">
                            #{row.prNumber}
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                        via
                        <b
                          className={cn(
                            'rounded px-1 py-px text-[8.5px] font-bold uppercase tracking-wide',
                            via.chip
                          )}
                        >
                          {via.label}
                        </b>
                        {facts ? <span className="min-w-0 truncate">{facts}</span> : null}
                      </span>
                    </span>
                    {risk ? (
                      <span
                        className={cn(
                          'flex-none rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase',
                          risk.badge
                        )}
                      >
                        {risk.label}
                      </span>
                    ) : null}
                    {row.href ? (
                      <a
                        href={row.href}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open PR #${row.prNumber} in ${row.repo}`}
                        onClick={(event) => event.stopPropagation()}
                        className="flex-none text-muted-foreground hover:text-foreground"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-auto flex items-center gap-1.5 border-t px-4 py-2 text-[10.5px] text-muted-foreground">
            <MousePointerClick className="h-3 w-3" />
            Hover or click a row to trace its edge in the graph.
          </div>
        </div>
      </div>
    </div>
  );
}
