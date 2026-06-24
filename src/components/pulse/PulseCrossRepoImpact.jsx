import { useMemo, useState } from 'react';
import { AlertTriangle, MousePointerClick, Radius, RotateCcw } from 'lucide-react';

import PulseImpactView from '@/components/pulse/PulseImpactView';
import { cn } from '@/lib/utils';

// ── Full-width cross-repo blast-radius section ───────────────────────────────
// HONESTY MANDATE: cross-repo lanes derive EVERY repo, symbol, route, edge and call-site
// from output.findings.cross_repo. Single-repo radius derives only from the run's
// changed files, changed symbols and review findings. There are NO hardcoded repos/symbols/routes/edges.
//   • no cross_repo (running, no output) → hidden; the live timeline owns in-progress UX
//   • cross_repo present but cross_repo_impacts empty/absent and no related_prs → honest single-repo
//     radial blast-radius graph derived from changed files/symbols/findings only
//   • cross_repo_impacts.length > 0 → real multi-lane graph
//   • related_prs.length > 1 → explicit shared-trace PR-set graph (not a code-call graph)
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

const LANE_COLORS = [
  { stroke: '#10b981', fill: '#10b98122', text: 'text-emerald-600 dark:text-emerald-400' }, // changed-here lane
  { stroke: '#3b82f6', fill: '#3b82f622', text: 'text-sky-600 dark:text-sky-400' },
  { stroke: '#8b5cf6', fill: '#8b5cf622', text: 'text-violet-600 dark:text-violet-400' },
  { stroke: '#f59e0b', fill: '#f59e0b22', text: 'text-amber-600 dark:text-amber-400' },
  { stroke: '#ec4899', fill: '#ec489922', text: 'text-pink-600 dark:text-pink-400' },
];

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

// Build the lane/node/edge graph model purely from a cross_repo payload.
function buildGraph(cr) {
  const impacts = Array.isArray(cr?.cross_repo_impacts) ? cr.cross_repo_impacts : [];
  const apiContractImpacts = Array.isArray(cr?.api_contract_impacts) ? cr.api_contract_impacts : [];
  const changedSymbols = Array.isArray(cr?.changed_symbols) ? cr.changed_symbols : [];

  const LANE_W = 260;
  const LANE_GAP = 36;
  const LANE_TOP = 48;
  const NODE_H = 44;
  const NODE_GAP = 16;
  const NODE_PAD_X = 26;
  const NODE_W = LANE_W - NODE_PAD_X * 2;

  const lanes = [];
  const nodes = [];
  const edges = [];

  // Lane 0 — the changed repo ("changed here"), seeded by changed_symbols.
  const sourceLane = {
    id: 'src',
    repo: cr?.repo_full_name || 'this repository',
    role: 'changed here',
    x: 0,
    w: LANE_W,
    colorIdx: 0,
  };
  lanes.push(sourceLane);

  // Seed nodes from changed_symbols (label = name, sub = file). These are the symbols
  // a consumer can be wired to; the first one is the clickable "seed".
  const seedNodes = changedSymbols.length
    ? changedSymbols
    : // honest fallback: a single repo node if symbols weren't resolved but impacts exist
      [{ name: repoShort(cr?.repo_full_name) || 'changed code', file: '', kind: '' }];

  seedNodes.forEach((s, i) => {
    nodes.push({
      id: `src-${i}`,
      laneId: 'src',
      label: s.name || 'symbol',
      sub: s.file || s.kind || '',
      kind: s.kind || 'symbol',
      seed: i === 0,
      colorIdx: 0,
      x: sourceLane.x + NODE_PAD_X,
      y: LANE_TOP + i * (NODE_H + NODE_GAP),
      w: NODE_W,
      h: NODE_H,
    });
  });

  const addLane = (laneIdx, laneId, repo, role, meta = {}) => {
    const colorIdx = laneIdx % LANE_COLORS.length;
    const lane = {
      id: laneId,
      repo,
      role,
      x: laneIdx * (LANE_W + LANE_GAP),
      w: LANE_W,
      colorIdx,
      ...meta,
    };
    lanes.push(lane);
    return lane;
  };

  // One downstream lane per consumer repo.
  impacts.forEach((imp, li) => {
    const lane = addLane(
      li + 1,
      `c${li}`,
      imp.consumer_repo || `consumer ${li + 1}`,
      'downstream',
      {
        riskLevel: imp.risk_level || '',
        testsTotal: Number(imp.tests_total) || 0,
        linked: Boolean(imp.linked),
        indexed: Boolean(imp.indexed),
      }
    );
    const colorIdx = lane.colorIdx;

    // Downstream nodes: API routes (via_routes) and SDK call-sites (calling_files).
    const viaRoutes = Array.isArray(imp.via_routes) ? imp.via_routes : [];
    const callingFiles = Array.isArray(imp.calling_files) ? imp.calling_files : [];
    const items = [
      ...viaRoutes.map((r) => ({ label: r, sub: 'API route → handler', edgeType: 'route' })),
      ...callingFiles.map((f) => ({
        label: fileRefSymbol(f) || repoShort(fileRefPath(f)),
        sub: fileRefDisplay(f),
        edgeType: 'call',
      })),
    ];
    const list = items.length
      ? items
      : [{ label: repoShort(lane.repo), sub: 'consumer', edgeType: 'call' }];

    list.forEach((item, ni) => {
      const nodeId = `${lane.id}-${ni}`;
      nodes.push({
        id: nodeId,
        laneId: lane.id,
        label: item.label,
        sub: item.sub,
        kind: item.edgeType === 'route' ? 'route' : 'call-site',
        colorIdx,
        x: lane.x + NODE_PAD_X,
        y: LANE_TOP + ni * (NODE_H + NODE_GAP),
        w: NODE_W,
        h: NODE_H,
      });
      // edge from the seed symbol → this downstream node
      edges.push({
        id: `e-${nodeId}`,
        from: 'src-0',
        to: nodeId,
        type: item.edgeType,
      });
    });
  });

  // Provider lanes: client/API-call changes in this repo that rely on a backend route contract.
  apiContractImpacts.forEach((imp, ii) => {
    const laneIdx = impacts.length + ii + 1;
    const providerRepo = imp.provider_repo || imp.service_name || `provider ${ii + 1}`;
    const lane = addLane(laneIdx, `a${ii}`, providerRepo, 'provider API', {
      serviceName: imp.service_name || '',
      dependencyType: imp.dependency_type || 'rest-http',
      riskLevel: imp.risk_level || '',
      linked: Boolean(imp.linked),
      indexed: Boolean(imp.indexed),
    });
    const colorIdx = lane.colorIdx;
    const viaRoutes = Array.isArray(imp.via_routes) ? imp.via_routes : [];
    const handlerFiles = Array.isArray(imp.handler_files) ? imp.handler_files : [];
    const handlerLabel = handlerFiles.length
      ? `handler ${fileRefSymbol(handlerFiles[0]) || repoShort(fileRefPath(handlerFiles[0]))}`
      : 'provider route → handler';
    const list = viaRoutes.length
      ? viaRoutes.map((r) => ({
          label: r,
          sub: handlerLabel,
          edgeType: 'route',
        }))
      : [
          {
            label: repoShort(providerRepo),
            sub: 'REST API provider',
            edgeType: 'route',
          },
        ];

    list.forEach((item, ni) => {
      const nodeId = `${lane.id}-${ni}`;
      nodes.push({
        id: nodeId,
        laneId: lane.id,
        label: item.label,
        sub: item.sub,
        kind: 'api-contract',
        colorIdx,
        x: lane.x + NODE_PAD_X,
        y: LANE_TOP + ni * (NODE_H + NODE_GAP),
        w: NODE_W,
        h: NODE_H,
      });
      edges.push({
        id: `e-${nodeId}`,
        from: 'src-0',
        to: nodeId,
        type: item.edgeType,
      });
    });
  });

  // canvas height = tallest lane
  const maxNodesPerLane = lanes.reduce((max, lane) => {
    const n = nodes.filter((x) => x.laneId === lane.id).length;
    return Math.max(max, n);
  }, 1);
  const height = LANE_TOP + maxNodesPerLane * (NODE_H + NODE_GAP) + 12;
  const width = lanes.length * (LANE_W + LANE_GAP) - LANE_GAP;

  const mode =
    impacts.length > 0 && apiContractImpacts.length > 0
      ? 'mixed'
      : apiContractImpacts.length > 0
        ? 'api_contracts'
        : 'downstream_consumers';

  return { lanes, nodes, edges, width: Math.max(width, LANE_W), height, LANE_W, mode };
}

function currentRelatedPR(relatedPRs, repoFullName) {
  return (
    relatedPRs.find((pr) => pr?.current) ||
    relatedPRs.find((pr) => relatedPRRepo(pr) === repoFullName) ||
    relatedPRs[0] ||
    null
  );
}

function buildRelatedPRGraph(cr) {
  const relatedPRs = Array.isArray(cr?.related_prs) ? cr.related_prs : [];
  const current = currentRelatedPR(relatedPRs, cr?.repo_full_name);
  const downstream = relatedPRs.filter((pr) => pr !== current);

  const LANE_W = 260;
  const LANE_GAP = 36;
  const LANE_TOP = 48;
  const NODE_H = 50;
  const NODE_GAP = 16;
  const NODE_PAD_X = 26;
  const NODE_W = LANE_W - NODE_PAD_X * 2;

  const lanes = [];
  const nodes = [];
  const edges = [];

  const sourceRepo = relatedPRRepo(current) || cr?.repo_full_name || 'this repository';
  const sourceLane = {
    id: 'src',
    repo: sourceRepo,
    role: 'current PR',
    x: 0,
    w: LANE_W,
    colorIdx: 0,
  };
  lanes.push(sourceLane);
  nodes.push({
    id: 'src-0',
    laneId: 'src',
    label: `PR #${relatedPRNumber(current) || ''}`.trim(),
    sub: relatedPRTitle(current) || sourceRepo,
    kind: 'related-pr',
    seed: true,
    colorIdx: 0,
    x: sourceLane.x + NODE_PAD_X,
    y: LANE_TOP,
    w: NODE_W,
    h: NODE_H,
  });

  downstream.forEach((pr, li) => {
    const laneIdx = li + 1;
    const colorIdx = laneIdx % LANE_COLORS.length;
    const repo = relatedPRRepo(pr) || `related repo ${laneIdx}`;
    const lane = {
      id: `p${li}`,
      repo,
      role: 'related PR',
      x: laneIdx * (LANE_W + LANE_GAP),
      w: LANE_W,
      colorIdx,
      riskLevel: 'medium',
      linked: true,
      indexed: false,
    };
    lanes.push(lane);
    const nodeId = `${lane.id}-0`;
    nodes.push({
      id: nodeId,
      laneId: lane.id,
      label: `PR #${relatedPRNumber(pr) || '?'}`,
      sub: relatedPRTitle(pr) || repo,
      kind: 'related-pr',
      colorIdx,
      x: lane.x + NODE_PAD_X,
      y: LANE_TOP,
      w: NODE_W,
      h: NODE_H,
    });
    edges.push({
      id: `e-${nodeId}`,
      from: 'src-0',
      to: nodeId,
      type: 'trace',
    });
  });

  const height = LANE_TOP + NODE_H + NODE_GAP + 12;
  const width = lanes.length * (LANE_W + LANE_GAP) - LANE_GAP;

  return {
    lanes,
    nodes,
    edges,
    width: Math.max(width, LANE_W),
    height,
    LANE_W,
    mode: 'related_prs',
  };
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

function nodeCenter(n) {
  return { cx: n.x + n.w / 2, cy: n.y + n.h / 2, lx: n.x, rx: n.x + n.w };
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

function wrapSvgText(value, maxChars = 32, maxLines = 2) {
  const text = String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return [];
  if (maxLines <= 1) return [truncateSvgText(text, maxChars)];
  const words = text.split(' ');
  const lines = [];
  let line = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const next = line ? `${line} ${word}` : word;
    if (next.length <= maxChars) {
      line = next;
      continue;
    }
    if (line && lines.length < maxLines - 1) {
      lines.push(line);
      line = word;
      continue;
    }
    const rest = [line, ...words.slice(i)].filter(Boolean).join(' ');
    lines.push(truncateSvgText(rest, maxChars));
    return lines;
  }

  if (line) {
    lines.push(truncateSvgText(line, maxChars));
  }
  return lines.slice(0, maxLines);
}

function nodeTitleText(node) {
  return truncateSvgText(node?.label, node?.kind === 'related-pr' ? 26 : 30);
}

function nodeSubtitleLines(node) {
  const sub = String(node?.sub || '').trim();
  if (!sub) return [];
  if (node.kind === 'related-pr') return wrapSvgText(sub, 31, 2);
  if (node.kind === 'route' || node.kind === 'api-contract') return wrapSvgText(sub, 34, 1);
  return [truncateSvgText(sub, 34, 'start')];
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
  const rcaMode = output?.session_type === 'rca' || evidence.runner === 'native_pulse';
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
    const labelY = cy + Math.sin(angle) * (radius + 34);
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
          <svg
            viewBox="0 0 760 440"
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
  const [activeRepo, setActiveRepo] = useState('all');
  const [traced, setTraced] = useState(false);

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

  const graph = useMemo(() => {
    if (hasCodeIntelCrossRepo) return buildGraph(cr);
    if (hasRelatedPRSet) return buildRelatedPRGraph(cr);
    return null;
  }, [cr, hasCodeIntelCrossRepo, hasRelatedPRSet]);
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

  // Downstream call-sites (real): flat list of calling_files across all consumers.
  const callSites = useMemo(() => {
    if (hasRelatedPRSet) {
      const current = currentRelatedPR(relatedPRs, cr?.repo_full_name);
      return relatedPRs
        .filter((pr) => pr !== current)
        .map((pr) => ({
          repo: relatedPRRepo(pr),
          file: `PR #${relatedPRNumber(pr) || '?'}`,
          title: relatedPRTitle(pr),
        }));
    }
    const list = [];
    impacts.forEach((imp) => {
      (Array.isArray(imp.calling_files) ? imp.calling_files : []).forEach((f) => {
        list.push({
          repo: imp.consumer_repo || '',
          file: fileRefDisplay(f),
          title: fileRefSymbol(f),
        });
      });
    });
    apiContractImpacts.forEach((imp) => {
      const repo = imp.provider_repo || imp.service_name || '';
      const routes = Array.isArray(imp.via_routes) ? imp.via_routes : [];
      const callers = Array.isArray(imp.calling_files) ? imp.calling_files : [];
      if (callers.length) {
        callers.forEach((f) => {
          list.push({
            repo,
            file: fileRefDisplay(f),
            title: fileRefSymbol(f) || routes[0] || 'REST API contract',
          });
        });
        return;
      }
      routes.forEach((route) => {
        list.push({ repo, file: route, title: 'REST API contract' });
      });
    });
    return list;
  }, [apiContractImpacts, cr, hasRelatedPRSet, impacts, relatedPRs]);

  const repoCount = hasRelatedPRSet
    ? relatedPRs.length
    : graph?.lanes?.length || 1 + impacts.length;
  const callSiteCount = callSites.length;
  const hasOnlyAPIContracts = hasAPIContractCrossRepo && impacts.length === 0;
  const edgeLabel = hasRelatedPRSet
    ? 'related PRs'
    : hasOnlyAPIContracts
      ? 'API contract edges'
      : hasAPIContractCrossRepo
        ? 'impact edges'
        : 'downstream call-sites';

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

  // ── State 3 · real multi-lane graph or explicit correlated PR-set graph ──
  const repoTabs = hasRelatedPRSet
    ? relatedPRs
        .filter((pr) => !pr?.current)
        .map((pr) => ({
          repo: relatedPRRepo(pr),
          key: `${relatedPRRepo(pr)}#${relatedPRNumber(pr)}`,
        }))
    : Array.from(
        new Map(
          [
            ...impacts.map((imp) => ({ repo: imp.consumer_repo, key: imp.consumer_repo })),
            ...apiContractImpacts.map((imp) => {
              const repo = imp.provider_repo || imp.service_name;
              return { repo, key: repo };
            }),
          ]
            .filter((tab) => tab.repo)
            .map((tab) => [tab.repo, tab])
        ).values()
      );
  const lanesToShow =
    activeRepo === 'all'
      ? graph.lanes
      : graph.lanes.filter((l) => l.id === 'src' || l.repo === activeRepo);

  const visibleLaneIds = new Set(lanesToShow.map((l) => l.id));
  const nodesToShow = graph.nodes.filter((n) => visibleLaneIds.has(n.laneId));
  const visibleNodeIds = new Set(nodesToShow.map((n) => n.id));
  const edgesToShow = graph.edges.filter(
    (e) => visibleNodeIds.has(e.from) && visibleNodeIds.has(e.to)
  );

  const nodeById = new Map(nodesToShow.map((n) => [n.id, n]));

  return (
    <div className="overflow-hidden rounded-xl border bg-background shadow-sm">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/20 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Radius className="h-4 w-4 text-violet-500" />
          <div>
            <div className="flex items-center gap-2 text-[14px] font-bold">
              Cross-repo blast radius
              <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                {hasRelatedPRSet ? 'PR set' : 'Pulse only'}
              </span>
            </div>
            <div className="text-[11px] text-muted-foreground">
              {hasRelatedPRSet
                ? `Shared trace graph — sibling pull requests participating in this multi-repo change${traceId ? ` · ${traceId}` : ''}.`
                : hasOnlyAPIContracts
                  ? 'API contract graph — changed client calls and the backend routes/handlers they rely on.'
                  : 'Code-intelligence impact graph — what the changed symbol can break beyond this repo.'}
            </div>
          </div>
        </div>
        {/* per-repo tab strip */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg border bg-background p-1">
          <button
            type="button"
            onClick={() => setActiveRepo('all')}
            className={cn(
              'rounded-md px-2.5 py-1 text-[11.5px] font-semibold',
              activeRepo === 'all'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:bg-muted/40'
            )}
          >
            All repos
          </button>
          {repoTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveRepo(tab.repo)}
              className={cn(
                'rounded-md px-2.5 py-1 text-[11.5px] font-semibold',
                activeRepo === tab.repo
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:bg-muted/40'
              )}
              title={tab.repo}
            >
              {repoShort(tab.repo)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_280px]">
        {/* ── graph ── */}
        <div className="relative overflow-x-auto border-b lg:border-b-0 lg:border-r">
          <svg
            viewBox={`0 0 ${graph.width} ${graph.height}`}
            className="block w-full"
            style={{ minHeight: 360, minWidth: Math.min(graph.width, 860) }}
            role="img"
            aria-label="Cross-repo impact graph"
          >
            {/* lane backgrounds + headers */}
            {lanesToShow.map((lane) => {
              const c = LANE_COLORS[lane.colorIdx] || LANE_COLORS[0];
              return (
                <g key={lane.id} data-repo={lane.repo}>
                  <rect
                    x={lane.x}
                    y={8}
                    width={lane.w}
                    height={graph.height - 16}
                    rx={12}
                    fill={c.fill}
                    stroke={c.stroke}
                    strokeOpacity={0.25}
                  />
                  <text x={lane.x + 14} y={28} fontSize={12} fontWeight={700} fill={c.stroke}>
                    {repoShort(lane.repo)}
                  </text>
                  <text
                    x={lane.x + lane.w - 12}
                    y={28}
                    fontSize={10}
                    textAnchor="end"
                    fill="currentColor"
                    className="text-muted-foreground"
                  >
                    {lane.role}
                  </text>
                </g>
              );
            })}

            {/* edges */}
            {edgesToShow.map((e) => {
              const from = nodeById.get(e.from);
              const to = nodeById.get(e.to);
              if (!from || !to) return null;
              const a = nodeCenter(from);
              const b = nodeCenter(to);
              const x1 = a.rx;
              const y1 = a.cy;
              const x2 = b.lx;
              const y2 = b.cy;
              const mx = (x1 + x2) / 2;
              const isRoute = e.type === 'route';
              const dash = hasRelatedPRSet ? '8 7' : isRoute ? '5 4' : '7 5';
              return (
                <path
                  key={e.id}
                  data-testid="cross-repo-flow-edge"
                  d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={isRoute ? '#3b82f6' : '#8b5cf6'}
                  strokeWidth={traced ? 2 : 1.5}
                  strokeOpacity={0.7}
                  strokeDasharray={dash}
                  strokeLinecap="round"
                >
                  <animate
                    attributeName="stroke-dashoffset"
                    from="15"
                    to="0"
                    dur={hasRelatedPRSet ? '1.15s' : '1.4s'}
                    repeatCount="indefinite"
                  />
                </path>
              );
            })}

            {/* nodes */}
            {nodesToShow.map((n) => {
              const c = LANE_COLORS[n.colorIdx] || LANE_COLORS[0];
              const highlight = traced && (n.seed || n.laneId !== 'src');
              const subLines = nodeSubtitleLines(n);
              return (
                <g
                  key={n.id}
                  className={n.seed ? 'cursor-pointer' : undefined}
                  onClick={n.seed ? () => setTraced((v) => !v) : undefined}
                >
                  <title>{[n.label, n.sub].filter(Boolean).join(' — ')}</title>
                  <rect
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={n.h}
                    rx={9}
                    fill="var(--background, #fff)"
                    stroke={c.stroke}
                    strokeWidth={n.seed ? 2 : 1}
                    strokeOpacity={highlight || n.seed ? 0.9 : 0.5}
                  />
                  <text x={n.x + 12} y={n.y + 18} fontSize={11.5} fontWeight={700} fill={c.stroke}>
                    {nodeTitleText(n)}
                  </text>
                  {subLines.length ? (
                    <text
                      x={n.x + 12}
                      y={n.y + 33}
                      fontSize={9.5}
                      fill="currentColor"
                      className="text-muted-foreground"
                    >
                      {subLines.map((line, idx) => (
                        <tspan key={`${n.id}-sub-${idx}`} x={n.x + 12} dy={idx === 0 ? 0 : 11}>
                          {line}
                        </tspan>
                      ))}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>

          {/* legend */}
          <div className="absolute bottom-2 left-3 flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-px w-4" style={{ background: '#8b5cf6' }} />
              {hasRelatedPRSet
                ? 'shared trace'
                : hasOnlyAPIContracts
                  ? 'client REST call'
                  : 'SDK function call'}
            </span>
            {!hasRelatedPRSet ? (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-px w-4"
                  style={{ borderTop: '1px dashed #3b82f6' }}
                />
                {hasOnlyAPIContracts ? 'provider route → handler' : 'API route → handler'}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <MousePointerClick className="h-3 w-3" />
              click the {hasRelatedPRSet ? 'current PR' : 'changed symbol'}
            </span>
          </div>
        </div>

        {/* ── readout rail ── */}
        <div className="p-4">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Blast radius
          </div>
          <div className="mb-3 flex items-end gap-2">
            <div className="font-mono text-[40px] font-black leading-none text-violet-600 dark:text-violet-400">
              {repoCount}
            </div>
            <div className="pb-1.5 text-xs text-muted-foreground">
              repos
              <br />
              <span className="font-mono text-foreground">{callSiteCount}</span> {edgeLabel}
            </div>
          </div>
          <div className="mb-3 rounded-lg border bg-muted/20 p-2.5 text-[12px] leading-relaxed text-muted-foreground">
            {traced ? (
              <>
                <b className="text-rose-600 dark:text-rose-400">Blast radius traced.</b> A change to{' '}
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  {graph.nodes.find((n) => n.seed)?.label || 'this symbol'}
                </span>{' '}
                propagates across <b>{repoCount} repos</b> and{' '}
                <b>
                  {callSiteCount} {edgeLabel}
                </b>
                .
              </>
            ) : (
              <>
                Click{' '}
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  {graph.nodes.find((n) => n.seed)?.label || 'the changed symbol'}
                </span>{' '}
                in the <b>{repoShort(graph.lanes[0]?.repo || cr.repo_full_name)}</b> lane to trace{' '}
                {hasRelatedPRSet
                  ? 'the sibling pull requests in this shared change.'
                  : hasOnlyAPIContracts
                    ? 'the backend API contracts this client change depends on.'
                    : 'everything it can break downstream.'}
              </>
            )}
          </div>
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            {hasRelatedPRSet
              ? 'Related pull requests'
              : hasOnlyAPIContracts
                ? 'Provider API contracts'
                : 'Downstream call-sites'}
          </div>
          {callSiteCount ? (
            <ul className="space-y-1.5">
              {callSites.map((cs, i) => (
                <li
                  key={`${cs.repo}-${cs.file}-${i}`}
                  className="flex items-center gap-1.5 text-[11px]"
                >
                  <span className="h-1.5 w-1.5 flex-none rounded-full bg-violet-500" />
                  <span className="min-w-0 truncate font-mono text-[10.5px]" title={cs.file}>
                    {repoShort(cs.file)}
                  </span>
                  <span className="ml-auto flex-none text-[9.5px] text-muted-foreground">
                    {repoShort(cs.repo)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-[11px] text-muted-foreground">
              {hasOnlyAPIContracts
                ? 'No client call-site files resolved — impact is via provider routes only.'
                : 'No direct call-sites resolved — impact is via routed contracts only.'}
            </p>
          )}
          <div className="my-3 border-t" />
          <button
            type="button"
            onClick={() => setTraced(false)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11.5px] font-semibold text-muted-foreground hover:bg-muted/40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset trace
          </button>
        </div>
      </div>
    </div>
  );
}
