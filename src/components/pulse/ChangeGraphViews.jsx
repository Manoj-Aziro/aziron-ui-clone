import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Check,
  Crosshair,
  FileCode2,
  FileDiff,
  FlaskConical,
  Flame,
  FunctionSquare,
  GitFork,
  Link2,
  Radar,
  Route as RouteIcon,
  Server,
  Share2,
  Unlink,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';

// MapToRepoControl lets a user resolve an unrecognized cross-repo dependency by mapping its detected
// service name to a real linked/indexed repo (e.g. "aziron-server" → "MsysTechnologiesllc/Aziron").
// On save it POSTs the alias and optimistically hides the blind spot (the backend reconciler drops it
// permanently on next load). Repos come from the live fleet index posture.
function MapToRepoControl({ serviceName, onMapped }) {
  const [repos, setRepos] = useState([]);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let cancelled = false;
    pulseApi
      .fleet()
      .then((res) => {
        if (cancelled) return;
        const names = (res?.repos || [])
          .filter((r) => (r.status || '').toLowerCase() === 'ready' || r.status === 'indexed')
          .map((r) => r.repo)
          .filter(Boolean);
        setRepos(names);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const save = async (repo) => {
    if (!repo) return;
    setSaving(true);
    try {
      await pulseApi.mapCrossRepoAlias(serviceName, repo);
      toast.success(`Mapped ${serviceName} → ${repo.split('/').pop()}`);
      onMapped?.(serviceName);
    } catch (e) {
      toast.error(e?.message || 'Failed to map dependency');
      setSaving(false);
    }
  };
  return (
    <div className="mt-1.5 flex items-center gap-1.5">
      <Link2 className="h-3 w-3 shrink-0 text-slate-400" />
      <select
        value={value}
        disabled={saving}
        onChange={(e) => {
          setValue(e.target.value);
          save(e.target.value);
        }}
        className="max-w-[220px] rounded border bg-background px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-primary/40"
        aria-label={`Map ${serviceName} to a repo`}
      >
        <option value="">Map to repo…</option>
        {repos.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      {saving ? <Check className="h-3 w-3 animate-pulse text-emerald-500" /> : null}
    </div>
  );
}

// ── Edge de-noising ────────────────────────────────────────────────────────
// The raw change-graph carries data.edges = [{ edge: "from → to", detail, risk }] — 6181 rows for
// PR #344. Rendering that list raw is the noise problem. denoiseEdges parses each edge on ' → ',
// dedupes distinct (from,to) pairs, aggregates inbound edges per callee and outbound per caller, and
// collapses common stdlib/builtin callees so the surfaced hotspots are real symbols, not `append`/
// `len`/`Errorf`. Mirrors the /tmp/pulse-recon condense logic. Pure + guarded for null/partial input.
const BUILTINS = new Set([
  'Add',
  'Any',
  'append',
  'make',
  'len',
  'cap',
  'new',
  'panic',
  'recover',
  'print',
  'println',
  'delete',
  'copy',
  'close',
  'String',
  'Error',
  'Errorf',
  'Sprintf',
  'Printf',
  'Println',
  'Atoi',
  'Background',
  'Sprint',
  'Fprintf',
  'TrimSpace',
  'Marshal',
  'Unmarshal',
  'Now',
  'Itoa',
  'Join',
  'Split',
  'Contains',
  'HasPrefix',
  'HasSuffix',
  'ToLower',
  'ToUpper',
  'TODO',
  'Wrap',
  'Wrapf',
]);

export function denoiseEdges(rawEdges) {
  const edges = Array.isArray(rawEdges) ? rawEdges : [];
  const seen = new Set(); // distinct from|to
  const inByCallee = new Map();
  const outByCaller = new Map();
  // importsByCaller maps each caller file → the DISTINCT modules/functions it imports (callees),
  // so the graph can fan out a focused changed file's dependencies as file→function edges.
  const importsByCaller = {};
  for (const e of edges) {
    const raw = typeof e?.edge === 'string' ? e.edge : '';
    const idx = raw.indexOf(' → ');
    if (idx === -1) continue;
    const from = raw.slice(0, idx).trim();
    const to = raw.slice(idx + 3).trim();
    if (!from || !to) continue;
    // `distinct` is the de-duped headline count (6181 raw -> 1676 distinct pairs). The in/out
    // edge tallies, however, are computed over the RAW rows (multiset) so the hotspot bars match
    // the backend's top_callees / top_callers (e.g. step=246, handler.go=1705). Deduping before
    // tallying would deflate them. Builtins are still excluded from callee hotspots.
    const key = `${from}|${to}`;
    const isNewPair = !seen.has(key);
    seen.add(key);
    outByCaller.set(from, (outByCaller.get(from) || 0) + 1);
    if (!BUILTINS.has(to)) {
      inByCallee.set(to, (inByCallee.get(to) || 0) + 1);
      if (isNewPair) (importsByCaller[from] ||= []).push(to);
    }
  }
  const topCallees = [...inByCallee.entries()]
    .map(([ref, in_edges]) => ({ ref, in_edges }))
    .sort((a, b) => b.in_edges - a.in_edges)
    .slice(0, 18);
  const topCallers = [...outByCaller.entries()]
    .map(([file, out_edges]) => ({ file, out_edges }))
    .sort((a, b) => b.out_edges - a.out_edges)
    .slice(0, 8);
  return {
    raw: edges.length,
    distinct: seen.size,
    topCallees,
    topCallers,
    importsByCaller,
  };
}

// topFilesByChurn ranks changed files by their `changes` churn count (additions+deletions), desc.
export function topFilesByChurn(files, limit = 10) {
  const list = Array.isArray(files) ? files : [];
  return [...list]
    .map((f) => ({
      path: f?.path || '',
      changes: Number(f?.changes ?? Number(f?.additions || 0) + Number(f?.deletions || 0)),
      status: f?.status || 'modified',
      crossRepo: false,
    }))
    .filter((f) => f.path)
    .sort((a, b) => b.changes - a.changes)
    .slice(0, limit);
}

// firstCrossRepo returns the highest-signal cross-repo impact (prefer unlinked + high risk), or null.
function firstCrossRepo(impacts) {
  const list = Array.isArray(impacts) ? impacts : [];
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => {
    const ua = a?.linked ? 1 : 0;
    const ub = b?.linked ? 1 : 0;
    if (ua !== ub) return ua - ub; // unlinked first
    return (b?.tests?.length || 0) - (a?.tests?.length || 0);
  });
  return sorted[0];
}

const RISK_FILL = {
  high: '#fff1f2',
  medium: '#fffbeb',
  low: '#ecfdf5',
  core: '#eef2fb',
  cross: '#fff1f2',
};
const RISK_STROKE = {
  high: '#e11d48',
  medium: '#f59e0b',
  low: '#059669',
  core: '#4468AE',
  cross: '#e11d48',
};

// ── Shared KPI strip (both views) ──────────────────────────────────────────
export function ChangeGraphKpiStrip({ data, denoised }) {
  const crossCount = (data.cross_repo_impacts || []).length;
  const services = (data.impacted_services || []).length;
  const unlinked = (data.unlinked_dependencies || []).length;
  const routes = (data.served_routes || []).length;
  const tiles = [
    {
      icon: FileDiff,
      label: 'Changed files',
      value: String(data.changed_files ?? (data.files || []).length),
      detail: `${data.changed_symbols ?? 0} symbols · ${data.exported ?? 0} exported`,
    },
    {
      icon: Share2,
      label: 'Call edges',
      value: denoised.distinct.toLocaleString(),
      detail: `distinct · ${denoised.raw.toLocaleString()} raw de-noised`,
    },
    {
      icon: RouteIcon,
      label: 'Served routes',
      value: String(routes),
      detail: `${services} impacted service${services === 1 ? '' : 's'}`,
    },
    {
      icon: FlaskConical,
      label: 'Candidate suites',
      value: String(data.candidate_suites ?? 0),
      detail: `index ${data.index_status || 'unknown'}`,
    },
    {
      icon: Unlink,
      label: 'Unlinked deps',
      value: String(unlinked),
      detail: "impact can't be analyzed",
      danger: unlinked > 0,
    },
    {
      icon: GitFork,
      label: 'Cross-repo blast',
      value: String(crossCount),
      detail: crossCount ? 'high-risk blind spot' : 'no consumers',
      danger: crossCount > 0,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {tiles.map((t) => (
        <div
          key={t.label}
          className={cn(
            'rounded-lg border bg-card px-4 py-3 shadow-sm',
            t.danger && 'border-rose-300 bg-rose-50'
          )}
        >
          <div
            className={cn(
              'flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide',
              t.danger ? 'text-rose-500' : 'text-muted-foreground'
            )}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </div>
          <div
            className={cn(
              'mt-1 text-2xl font-bold tabular-nums tracking-tight',
              t.danger && 'text-rose-600'
            )}
          >
            {t.value}
          </div>
          <div
            className={cn('text-[11.5px]', t.danger ? 'text-rose-500/80' : 'text-muted-foreground')}
          >
            {t.detail}
          </div>
        </div>
      ))}
    </div>
  );
}

// basename returns the last slash-delimited segment of a path (or label), or ''.
function basename(p) {
  return (p || '').split('/').filter(Boolean).pop() || '';
}

// suiteLabel turns a selection suite into a legible ring node label. Prefer the file basename
// ("e2e/studio-vite.config.js" → "studio-vite.config.js"); fall back to the suite's own basename
// ("go test ./internal/repository/postgres" → "postgres"). Replaces the old suiteShortName, which
// returned the last whitespace token and produced meaningless labels (suite "vitest e2e" → "e2e").
function suiteLabel(suite, filePath) {
  const b = basename(filePath) || basename(suite);
  return b || '·';
}

// isTestFile recognizes a path as a test/spec across JS/TS, Go, and Python conventions. Used to
// detect when a ring-1 "impacted source" caller is itself one of the changed test specs (so it
// isn't double-counted as independent downstream impact).
function isTestFile(p) {
  return (
    /(^|\/)(e2e|__tests__|tests?)\//.test(p) ||
    /\.(spec|test)\.[jt]sx?$/.test(p) ||
    /_test\.go$/.test(p) ||
    /(^|\/)test_[^/]*\.py$/.test(p)
  );
}

// pFailRisk maps a P(fail) onto the shared risk palette: high ≥0.3 (rose), ≥0.2 (amber), else low
// (emerald). Mirrors the ImpactFlow bar tone so the Graph and Flow views agree.
function pFailRisk(pFail) {
  const pf = Number(pFail) || 0;
  return pf >= 0.3 ? 'high' : pf >= 0.2 ? 'medium' : 'low';
}

// ── Option A: Blast-Radius Graph ───────────────────────────────────────────
// Radial node-link blast radius rendered as inline SVG. The changed core sits at center; ring 1 holds
// the impacted source files (de-noised top callers, sized by out-edges), ring 2 the candidate suites,
// and a rose arm reaches the unlinked cross-repo consumer when one exists. The layout is computed in a
// MODEL space (core at the origin), chord-solved so node circles can never touch, then fit-to-bounds
// and BAKED into screen coordinates — there is no scaled <g>, so stroke widths and font sizes stay
// constant regardless of how far the fit zooms. Labels are placed in screen space, anchored by the
// node's angle quadrant, truncated with a <title> tooltip, and de-collided by a deterministic global
// vertical sweep. Everything is a pure function of the inputs (no randomness), so clicking a node to
// focus never moves the layout. All inputs guarded; degrades to core-only when arrays are empty.
const VIEW_W = 920;
const VIEW_H = 540;
const FIT_PAD = 64;
const NODE_GAP = 22;

// modelPolar: 0° = north (up), angle increases clockwise; origin is the core at (0,0).
function modelPolar(r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
}

// ringAngles distributes n nodes for a tier. Without a cross arm the nodes spread the full circle
// (ring 2 interleaved a half-step off ring 1 so spokes don't align); with a cross arm a wedge around
// 0..70° is reserved for the rose arm, so ring nodes span 250°/230° centered on 225°.
function ringAngles(n, tier, hasCross) {
  if (n <= 0) return [];
  if (n === 1) return [tier === 1 ? 180 : 0];
  if (!hasCross) {
    const step = 360 / n;
    const phase = tier === 1 ? 180 : 180 + step / 2;
    return Array.from({ length: n }, (_, i) => phase + step * i);
  }
  const span = tier === 1 ? 250 : 230;
  const start = 225 - span / 2 + (tier === 2 ? 6 : 0);
  return Array.from({ length: n }, (_, i) => start + (span / (n - 1)) * i);
}

// chordRadius returns the smallest ring radius ≥ base such that adjacent nodes (max node radius maxR)
// keep at least NODE_GAP px between their edges. chord = 2·R·sin(stepDeg/2) must be ≥ 2·maxR + gap.
function chordRadius(base, stepDeg, maxR, gap) {
  const denom = 2 * Math.sin((stepDeg * Math.PI) / 360);
  if (!denom) return base;
  return Math.max(base, (2 * maxR + gap) / denom);
}

// disambiguateLabels relabels ring nodes that share a basename (e.g. two index.test.js) to their last
// two path segments, so labels stay distinguishable. Operates in place on [{ node, path }] items.
function disambiguateLabels(items) {
  const counts = new Map();
  items.forEach(({ node }) => counts.set(node.label, (counts.get(node.label) || 0) + 1));
  items.forEach(({ node, path }) => {
    if (counts.get(node.label) > 1) {
      const segs = (path || '').split('/').filter(Boolean);
      if (segs.length >= 2) node.label = segs.slice(-2).join('/');
    }
  });
}

// labelMetrics computes a node's label text (truncated), width, anchor, and offset from the node
// center — plus the horizontal/vertical extent the label projects past the node. The extents depend
// only on the label text + node angle (NOT on the fit scale), so the fit can reserve room for them
// up front and side-anchored labels at the frame extremes never clip.
function labelMetrics(n) {
  const FS = 10;
  const ADV = 0.62; // Space Mono em advance (safe upper bound)
  const MAXCHARS = 22; // fits most filenames (e.g. "studio-vite.config.js"); longer ones get a tooltip
  const trunc = (str) => (str.length <= MAXCHARS ? str : `${str.slice(0, MAXCHARS - 1)}…`);
  const text = n.kind === 'core' ? n.label || '' : trunc(n.label || '');
  const w = text.length * ADV * FS;
  if (n.kind === 'core') {
    return { text, w, anchor: 'middle', dx: 0, dy: 52, hExt: w / 2, vExt: 52 + FS };
  }
  const aa = (((n.ang ?? 0) % 360) + 360) % 360;
  let anchor;
  let dx;
  let dy;
  if (aa <= 32 || aa >= 328) {
    anchor = 'middle';
    dx = 0;
    dy = -(n.r + 8);
  } else if (aa >= 148 && aa <= 212) {
    anchor = 'middle';
    dx = 0;
    dy = n.r + 14;
  } else if (aa > 32 && aa < 148) {
    anchor = 'start';
    dx = n.r + 7;
    dy = 4;
  } else {
    anchor = 'end';
    dx = -(n.r + 7);
    dy = 4;
  }
  const hExt = anchor === 'middle' ? w / 2 : Math.abs(dx) + w;
  const vExt = Math.abs(dy) + FS;
  return { text, w, anchor, dx, dy, hExt, vExt };
}

// placeLabels assigns each node a screen-space label position (via labelMetrics), de-collides every
// label box with a deterministic global vertical sweep (sort by y,x,id; push the lower box down on
// overlap; ≤24 idempotent passes), then nudges any residual horizontal overflow back into the frame.
// Keeps the full string in labelFull for the <title> tooltip. Reads/writes the baked sx/sy coords.
function placeLabels(nodes) {
  const FS = 10;
  const PADX = 4;
  nodes.forEach((n) => {
    const lm = labelMetrics(n);
    n.labelText = lm.text;
    // Full string for the <title> tooltip — prefer the full path, then the focus-card title.
    n.labelFull = n._path || n.data?.title || n.label || '';
    n._lw = lm.w;
    n.labelAnchor = lm.anchor;
    n.labelX = n.sx + lm.dx;
    n.labelY = n.sy + lm.dy;
  });

  const box = (n) => {
    const w = n._lw;
    let x0;
    let x1;
    if (n.labelAnchor === 'start') {
      x0 = n.labelX;
      x1 = n.labelX + w;
    } else if (n.labelAnchor === 'end') {
      x0 = n.labelX - w;
      x1 = n.labelX;
    } else {
      x0 = n.labelX - w / 2;
      x1 = n.labelX + w / 2;
    }
    return { x0, x1, y0: n.labelY - FS, y1: n.labelY + 3 };
  };
  const order = [...nodes].sort(
    (a, b) => a.labelY - b.labelY || a.labelX - b.labelX || (a.id < b.id ? -1 : 1)
  );
  for (let pass = 0; pass < 24; pass += 1) {
    let moved = false;
    for (let i = 0; i < order.length; i += 1) {
      for (let j = i + 1; j < order.length; j += 1) {
        const A = box(order[i]);
        const B = box(order[j]);
        const xOverlap = !(A.x1 + PADX < B.x0 || B.x1 + PADX < A.x0);
        const yOverlap = !(A.y1 < B.y0 || B.y1 < A.y0);
        if (xOverlap && yOverlap) {
          order[j].labelY += A.y1 - B.y0 + 2;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }

  // Safety net: nudge any label whose box still pokes past the left/right frame edge back inside.
  nodes.forEach((n) => {
    const b = box(n);
    if (b.x1 > VIEW_W - 2) n.labelX -= b.x1 - (VIEW_W - 2);
    else if (b.x0 < 2) n.labelX += 2 - b.x0;
  });
}

export function buildGraphModel(data, denoised, selection) {
  const nodes = [];
  const edges = [];
  const hasCross = !!firstCrossRepo(data.cross_repo_impacts);

  // Core at the model origin.
  const core = {
    id: 'core',
    kind: 'core',
    x: 0,
    y: 0,
    r: 30,
    risk: 'core',
    ang: null,
    label: (data.repo || 'changed core').split('/').pop(),
    glyph: 'AZ',
    data: {
      title: data.repo || 'Changed core',
      sub: `${data.changed_files ?? 0} changed files · ${data.changed_symbols ?? 0} symbols`,
      rows: [
        ['Changed files', String(data.changed_files ?? 0)],
        ['Changed symbols', String(data.changed_symbols ?? 0)],
        ['Exported', String(data.exported ?? 0)],
        ['Distinct edges', denoised.distinct.toLocaleString()],
      ],
      note: 'The changed core. Everything radiates outward by blast distance.',
    },
  };
  nodes.push(core);

  // ── Ring 1 — impacted source files (de-noised top callers) ──
  // The top callers are usually the changed source files themselves (they have the most out-edges),
  // and they ARE the blast-radius origin — always shown individually so the file→dependency structure
  // is visible. The one exception: a caller that is a TEST SPEC (e.g. an e2e spec that only imports
  // shared fixtures) is not independent impact; when EVERY caller is a test spec we collapse them into
  // one honest node to avoid drawing the changed tests as their own downstream blast radius.
  const rawCallers = denoised.topCallers.slice(0, 6);
  const churnByFile = new Map((data.files || []).map((f) => [f.path, Number(f.changes ?? 0)]));
  const changedSet = new Set((data.files || []).map((f) => f.path));
  const allTestSpecs = rawCallers.length > 0 && rawCallers.every((c) => isTestFile(c.file));

  let callerNodes = [];
  if (allTestSpecs) {
    const n = rawCallers.length;
    callerNodes = [
      {
        id: 'f_self',
        kind: 'symbol',
        changedSelf: true,
        r: 11,
        risk: 'low',
        x: 0,
        y: 0,
        ang: 0,
        label: `${n} changed test spec${n === 1 ? '' : 's'}`,
        data: {
          title: 'Changed test specs',
          sub: `${n} file${n === 1 ? '' : 's'} · all top callers are the changed specs (→ shared fixtures)`,
          rows: rawCallers.map((c) => [basename(c.file), 'changed']),
          note: 'These top callers ARE the changed files themselves (test specs whose out-edges point back into shared fixtures) — so they are part of the diff, not independent downstream impact.',
        },
      },
    ];
  } else {
    callerNodes = rawCallers.map((c, i) => {
      const churn = churnByFile.get(c.file);
      const test = isTestFile(c.file);
      const changed = changedSet.has(c.file);
      const risk = test ? 'low' : c.out_edges > 900 ? 'high' : c.out_edges > 300 ? 'medium' : 'low';
      // Imports this file pulls in (callees) — fanned out as file→function satellites on focus.
      const importRefs = test ? [] : (denoised.importsByCaller?.[c.file] || []).slice(0, 6);
      return {
        id: `f${i}`,
        kind: 'symbol',
        // Only a test-spec caller gets the dashed "self" ring — a changed source file is the real
        // blast-radius origin and reads as a normal impacted-file node.
        changedSelf: test,
        r: 9 + Math.min(15, c.out_edges / 130),
        risk,
        x: 0,
        y: 0,
        ang: 0,
        label: basename(c.file),
        _path: c.file,
        _importRefs: importRefs,
        data: {
          title: c.file,
          sub: test
            ? `changed test spec · ${c.out_edges.toLocaleString()} out-edges`
            : changed
              ? `changed file · ${c.out_edges.toLocaleString()} out-edges (imports)`
              : `${c.out_edges.toLocaleString()} out-edges${churn ? ` · ${churn} churn` : ''}`,
          rows: [
            ['Out-edges', c.out_edges.toLocaleString()],
            ['Churn', churn ? `+${churn}` : '—'],
            ['Risk', risk],
          ],
          note: test
            ? 'This caller is itself a changed test spec — its out-edges point back into shared fixtures, so it is part of the diff, not independent downstream impact.'
            : changed
              ? 'One of the changed files — the blast-radius origin. Its out-edges are the modules and functions it imports.'
              : 'Impacted source file. Out-edges measure how much it calls into the rest of the graph.',
        },
      };
    });
    disambiguateLabels(callerNodes.map((node, i) => ({ node, path: rawCallers[i].file })));
  }

  const n1 = callerNodes.length;
  const angles1 = ringAngles(n1, 1, hasCross);
  const maxR1 = callerNodes.reduce((m, n) => Math.max(m, n.r), 9);
  const stepDeg1 = hasCross ? (n1 > 1 ? 250 / (n1 - 1) : 360) : 360 / Math.max(1, n1);
  const R1 = n1 > 1 ? chordRadius(130, stepDeg1, maxR1, NODE_GAP) : 130;
  callerNodes.forEach((n, i) => {
    n.ang = angles1[i];
    const [x, y] = modelPolar(R1, angles1[i]);
    n.x = x;
    n.y = y;
    nodes.push(n);
    edges.push({ a: core, b: n, kind: 'core' });
  });

  // ── Ring 2 — candidate suites ──
  // Prefer the REAL selection slice (the suites Pulse actually chose, with their P(fail) + run/cache
  // state + outcome); fall back to de-noised callees as a proxy only when no selection slice exists.
  const realSuites = Array.isArray(selection?.suites) ? selection.suites : [];
  let suiteNodes = [];
  if (realSuites.length) {
    const ranked = [...realSuites]
      .filter((s) => s && (s.state || '').toLowerCase() !== 'skip')
      .sort((a, b) => {
        const order = (s) => {
          const st = (s.state || '').toLowerCase();
          if (st === 'run' || st === 'widen') return 0;
          if (st === 'cache' || s.from_cache) return 1;
          return 2;
        };
        const oa = order(a);
        const ob = order(b);
        if (oa !== ob) return oa - ob;
        return (Number(b.p_fail) || 0) - (Number(a.p_fail) || 0);
      })
      .slice(0, 6);
    suiteNodes = ranked.map((s, i) => {
      const pf = Number(s.p_fail) || 0;
      const risk = pFailRisk(pf);
      const cached = (s.state || '').toLowerCase() === 'cache' || s.from_cache;
      const stateLabel = cached ? 'cache' : (s.state || 'run').toLowerCase();
      const result = (s.result || '').toLowerCase();
      const resultText =
        result === 'pass' ? 'pass' : result === 'fail' ? 'fail' : cached ? 'cached' : 'pending';
      return {
        id: `s${i}`,
        kind: 'suite',
        cached,
        // Node size scales with P(fail) so the riskiest selected suites read largest.
        r: 7 + Math.min(1, pf) * 18,
        risk,
        x: 0,
        y: 0,
        ang: 0,
        label: suiteLabel(s.suite, s.file_path),
        _path: s.file_path || s.suite || '',
        data: {
          title: s.suite || s.file_path || 'selected suite',
          sub: `${stateLabel} · p(fail) ${pf.toFixed(2)} · ${resultText}`,
          rows: [
            ['State', stateLabel],
            ['P(fail)', pf.toFixed(2)],
            ['Result', resultText],
            ['Framework', s.framework || 'repo'],
          ],
          note: cached
            ? 'Selected but served from cache — Pulse reused the prior outcome instead of re-running it.'
            : 'A suite Pulse selected to run for this change. Node size + color scale with P(fail).',
        },
      };
    });
  } else {
    const callees = denoised.topCallees.slice(0, 6);
    const maxIn = callees[0]?.in_edges || 1;
    suiteNodes = callees.map((s, i) => {
      const ratio = s.in_edges / maxIn;
      const risk = ratio >= 0.6 ? 'high' : ratio >= 0.3 ? 'medium' : 'low';
      return {
        id: `s${i}`,
        kind: 'suite',
        r: 7 + ratio * 18,
        risk,
        x: 0,
        y: 0,
        ang: 0,
        label: basename(s.ref) || s.ref,
        _path: s.ref,
        data: {
          title: s.ref,
          sub: `${s.in_edges} inbound edges`,
          rows: [
            ['Inbound edges', String(s.in_edges)],
            ['Risk', risk],
          ],
          note: 'Most-called symbol in this blast radius (call-graph proxy — no live selection slice). Node size scales with inbound edge count.',
        },
      };
    });
  }
  disambiguateLabels(suiteNodes.map((node) => ({ node, path: node._path })));

  const n2 = suiteNodes.length;
  const angles2 = ringAngles(n2, 2, hasCross);
  const maxR2 = suiteNodes.reduce((m, n) => Math.max(m, n.r), 7);
  const R2base = R1 + Math.max(120, 20 * Math.ceil(n2 / 2));
  const stepDeg2 = hasCross ? (n2 > 1 ? 230 / (n2 - 1) : 360) : 360 / Math.max(1, n2);
  const R2 = n2 > 1 ? chordRadius(R2base, stepDeg2, maxR2, NODE_GAP) : R2base;
  // Each suite links to its nearest ring-1 caller; when the callers collapsed to one self node every
  // suite links to it (fallback core when there is no ring-1 node at all).
  const srcFor = (i, count) => {
    if (!callerNodes.length) return core;
    const idx = Math.min(
      callerNodes.length - 1,
      Math.round((i * (callerNodes.length - 1)) / Math.max(1, count - 1))
    );
    return callerNodes[idx] || core;
  };
  suiteNodes.forEach((n, i) => {
    n.ang = angles2[i];
    const [x, y] = modelPolar(R2, angles2[i]);
    n.x = x;
    n.y = y;
    nodes.push(n);
    edges.push({ a: srcFor(i, n2), b: n, kind: 'suite' });
  });

  // ── Cross-repo arm — the single highest-risk unlinked consumer (rose) ──
  // Placed inside the 0..70° wedge the ring arcs reserve, so it can never collide with a ring node.
  const cross = firstCrossRepo(data.cross_repo_impacts);
  if (cross) {
    const viaRoute = (cross.via_routes || [])[0] || 'served route';
    const callingFile = (cross.calling_files || [])[0] || '';
    const testCount = (cross.tests || []).length || cross.tests_total || 0;
    const [rxRoute, ryRoute] = modelPolar(R1 + 40, 55);
    const route = {
      id: 'route',
      kind: 'route',
      x: rxRoute,
      y: ryRoute,
      r: 13,
      risk: 'cross',
      ang: 55,
      label: 'served route',
      glyph: '{ }',
      data: {
        title: viaRoute,
        sub: 'served route · consumed externally',
        rows: [
          ['Served routes', String((data.served_routes || []).length)],
          ['Impacted services', String((data.impacted_services || []).length)],
        ],
        note: 'A route this change serves — but this one is consumed by an unlinked repo.',
      },
    };
    const [rxCross, ryCross] = modelPolar(R2 + 45, 60);
    const consumer = {
      id: 'cross',
      kind: 'cross',
      x: rxCross,
      y: ryCross,
      r: 26,
      risk: 'cross',
      ang: 60,
      label: (cross.consumer_repo || 'consumer').split('/').pop(),
      glyph: 'UI',
      data: {
        title: cross.consumer_repo || 'cross-repo consumer',
        sub: `cross-repo · ${cross.linked ? 'linked' : 'NOT linked'} · ${cross.risk_level || 'high'} risk`,
        cross: true,
        rows: [
          ['Calling file', callingFile || '—'],
          ['Via route', viaRoute],
          ['Linked', String(!!cross.linked)],
          ['Tests that would cover', String(testCount)],
        ],
        note: cross.linked
          ? 'This repo consumes a route the change serves; its tests are selectable.'
          : `High-risk blind spot. This repo consumes a route the change serves, but it isn't linked — so its ${testCount} covering tests can't be selected.`,
      },
    };
    nodes.push(route, consumer);
    edges.push({ a: core, b: route, kind: 'cross' });
    edges.push({ a: route, b: consumer, kind: 'cross' });
  }

  // ── Fit-to-bounds: center the model in the frame and BAKE the transform into screen coords ──
  // Fit over node centers only (FIT_PAD reserves room for node radii + labels); cap the scale so a
  // 1–2 node graph doesn't over-zoom. No scaled <g> — sx/sy are final screen pixels.
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const minx = Math.min(...xs);
  const maxx = Math.max(...xs);
  const miny = Math.min(...ys);
  const maxy = Math.max(...ys);
  const e = 1e-6;
  const bw = Math.max(maxx - minx, e);
  const bh = Math.max(maxy - miny, e);
  // Label-aware padding: reserve room for the widest label's projection so side-anchored labels at
  // the left/right extremes (and top/bottom) never clip the frame. Capped so a label-heavy graph
  // can't shrink the layout to nothing.
  const metrics = nodes.filter((n) => n.kind !== 'core').map((n) => labelMetrics(n));
  const maxHExt = metrics.reduce((m, lm) => Math.max(m, lm.hExt), 0);
  const maxVExt = metrics.reduce((m, lm) => Math.max(m, lm.vExt), 0);
  const padX = Math.min(VIEW_W * 0.3, FIT_PAD + maxHExt);
  const padY = Math.min(VIEW_H * 0.22, FIT_PAD + maxVExt);
  const s = Math.min((VIEW_W - 2 * padX) / bw, (VIEW_H - 2 * padY) / bh, 2.2);
  const cxb = (minx + maxx) / 2;
  const cyb = (miny + maxy) / 2;
  const tx = VIEW_W / 2 - s * cxb;
  const ty = VIEW_H / 2 - s * cyb;
  nodes.forEach((n) => {
    n.sx = s * n.x + tx;
    n.sy = s * n.y + ty;
  });

  placeLabels(nodes);

  // ── Import satellites — a focused changed file fans its imported modules/functions outward as a
  // dotted file→function dependency layer (rendered only when that file is the focus). Positioned in
  // screen space in a small arc pointing away from the core, at a fixed pixel offset, then clamped
  // into the frame. Cheap + transient (one file at a time), so no global de-collision needed.
  const truncSat = (str) => (str.length <= 16 ? str : `${str.slice(0, 15)}…`);
  const SAT_FS = 9;
  const satBox = (o) => {
    let x0;
    let x1;
    if (o.labelAnchor === 'start') {
      x0 = o.labelX;
      x1 = o.labelX + o._w;
    } else if (o.labelAnchor === 'end') {
      x0 = o.labelX - o._w;
      x1 = o.labelX;
    } else {
      x0 = o.labelX - o._w / 2;
      x1 = o.labelX + o._w / 2;
    }
    return { x0, x1, y0: o.labelY - SAT_FS, y1: o.labelY + 2 };
  };
  nodes.forEach((n) => {
    const refs = n._importRefs;
    if (!refs || !refs.length) return;
    const dir = Math.atan2(n.sy - core.sy, n.sx - core.sx); // outward (screen coords, y-down)
    const K = refs.length;
    const spread = Math.min((165 * Math.PI) / 180, 0.6 * K); // wider fan so satellites separate
    const D = 86; // far enough out to clear the file node's own label
    const sats = refs.map((ref, k) => {
      const a = dir + (K > 1 ? (k - (K - 1) / 2) * (spread / (K - 1)) : 0);
      const sx = Math.min(VIEW_W - 8, Math.max(8, n.sx + D * Math.cos(a)));
      const sy = Math.min(VIEW_H - 8, Math.max(8, n.sy + D * Math.sin(a)));
      const right = sx >= n.sx;
      const labelText = truncSat(basename(ref) || ref);
      return {
        id: `${n.id}-imp${k}`,
        sx,
        sy,
        r: 4,
        labelText,
        labelFull: ref,
        labelX: sx + (right ? 7 : -7),
        labelY: sy + 3,
        labelAnchor: right ? 'start' : 'end',
        _w: labelText.length * 0.62 * SAT_FS,
      };
    });
    // De-collide the satellite labels with each other and with the file node's own label (a fixed
    // obstacle that never moves). Same deterministic vertical-sweep idea as the main labels.
    const obstacle = { labelX: n.labelX, labelY: n.labelY, labelAnchor: n.labelAnchor, _w: n._lw };
    const order = [obstacle, ...sats].sort((a, b) => a.labelY - b.labelY || a.labelX - b.labelX);
    for (let pass = 0; pass < 16; pass += 1) {
      let moved = false;
      for (let i = 0; i < order.length; i += 1) {
        for (let j = i + 1; j < order.length; j += 1) {
          if (order[j] === obstacle) continue;
          const A = satBox(order[i]);
          const B = satBox(order[j]);
          const xo = !(A.x1 + 3 < B.x0 || B.x1 + 3 < A.x0);
          const yo = !(A.y1 < B.y0 || B.y1 < A.y0);
          if (xo && yo) {
            order[j].labelY += A.y1 - B.y0 + 2;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
    n.imports = sats;
  });

  // Ring guides at the baked screen radii around the core's screen point; suppress an empty ring.
  const ringScreenRadii = [];
  if (n1 > 0) ringScreenRadii.push(s * R1);
  if (n2 > 0) ringScreenRadii.push(s * R2);

  return {
    nodes,
    edges,
    ringScreenRadii,
    coreScreen: [core.sx, core.sy],
    hasCross,
    s,
  };
}

function GraphFocusCard({ node }) {
  if (!node) return null;
  const d = node.data;
  const cross = d.cross;
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Crosshair className="h-4 w-4 text-primary" />
          <h3 className="text-[13px] font-semibold">Focus</h3>
        </div>
        <Badge variant={cross ? 'destructive' : 'secondary'} className="text-[10px] uppercase">
          {node.kind === 'symbol' ? 'source' : node.kind}
        </Badge>
      </div>
      <div className="mt-2.5">
        <div
          className={cn(
            'break-all font-mono text-[12.5px] font-bold leading-snug',
            cross ? 'text-rose-700' : 'text-slate-900'
          )}
        >
          {d.title}
        </div>
        <div
          className={cn('mt-0.5 text-[11.5px]', cross ? 'text-rose-500' : 'text-muted-foreground')}
        >
          {d.sub}
        </div>
        <div className="mt-2.5">
          {(d.rows || []).map(([k, v]) => (
            <div
              key={k}
              className="flex items-center justify-between border-b border-slate-50 py-1 last:border-0"
            >
              <span className="text-[11.5px] text-muted-foreground">{k}</span>
              <span
                className={cn(
                  'font-mono text-[11.5px] font-semibold',
                  cross && (v === 'false' || k === 'Linked') ? 'text-rose-600' : 'text-slate-800'
                )}
              >
                {v}
              </span>
            </div>
          ))}
        </div>
        <p
          className={cn(
            'mt-2.5 rounded-lg px-2.5 py-2 text-[11.5px] leading-snug',
            cross
              ? 'border border-rose-100 bg-rose-50 text-rose-700'
              : 'bg-slate-50 text-muted-foreground'
          )}
        >
          {d.note}
        </p>
      </div>
    </div>
  );
}

function BlindSpotsRail({ data }) {
  const cross = firstCrossRepo(data.cross_repo_impacts);
  // Hide a blind spot once the user maps its service to a repo (the backend reconciler drops it
  // permanently on the next load; this just makes the resolve feel instant).
  const [mapped, setMapped] = useState(() => new Set());
  const unlinked = (data.unlinked_dependencies || []).filter((u) => !mapped.has(u.repo));
  const highCount = unlinked.filter((u) => (u.severity || '').toLowerCase() === 'high').length;
  if (!cross && !unlinked.length) {
    return (
      <div className="rounded-xl border bg-card p-4 text-[12.5px] text-muted-foreground shadow-sm">
        No blind spots — every reached repo is linked and indexed.
      </div>
    );
  }
  const viaRoute = (cross?.via_routes || [])[0];
  const callingFile = (cross?.calling_files || [])[0];
  const tests = cross?.tests || [];
  const testCount = tests.length || cross?.tests_total || 0;
  const testNames = tests
    .map((t) => {
      const id = typeof t === 'string' ? t : t.test_id || t.test_file || '';
      const idx = id.indexOf('::');
      return idx === -1 ? id : id.slice(idx + 2);
    })
    .filter(Boolean)
    .slice(0, 8);
  return (
    <div className="overflow-hidden rounded-xl border border-rose-200 bg-card shadow-sm">
      <div className="flex items-center justify-between border-b border-rose-100 bg-rose-50/70 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-500" />
          <h3 className="text-[13px] font-semibold text-rose-700">Blind spots</h3>
        </div>
        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10.5px] font-bold text-rose-600">
          {highCount || unlinked.length} high
        </span>
      </div>

      {cross && !cross.linked ? (
        <div className="border-b border-rose-100 px-4 py-3">
          <div className="flex items-start gap-2">
            <GitFork className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[12.5px] font-bold text-rose-700">
                  {(cross.consumer_repo || '').split('/').pop()}
                </span>
                <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-rose-600">
                  cross-repo
                </span>
              </div>
              <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
                Consumes a route this change serves, but the repo is{' '}
                <span className="font-semibold text-rose-600">not linked</span> — its tests
                can&apos;t be selected.
              </p>
              <div className="mt-2 space-y-1.5 rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                {viaRoute ? (
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <RouteIcon className="h-3 w-3 text-muted-foreground" />
                    <span className="truncate font-mono text-[11px] text-slate-600">
                      {viaRoute}
                    </span>
                  </div>
                ) : null}
                {callingFile ? (
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <FileCode2 className="h-3 w-3 text-muted-foreground" />
                    <span className="truncate font-mono text-[11px] text-slate-600">
                      {callingFile}
                    </span>
                  </div>
                ) : null}
                {testCount ? (
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <FlaskConical className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-700">{testCount}</span> test
                      {testCount === 1 ? '' : 's'} would cover this
                    </span>
                  </div>
                ) : null}
              </div>
              {testNames.length ? (
                <details className="group mt-2">
                  <summary className="flex cursor-pointer list-none items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700">
                    Uncovered if linked · {testCount} test{testCount === 1 ? '' : 's'}
                  </summary>
                  <ul className="mt-1.5 space-y-1 pl-4 text-[11px] text-muted-foreground">
                    {testNames.map((t, i) => (
                      <li key={i} className="leading-snug">
                        {t}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {unlinked.length ? (
        <div className="px-4 py-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <Unlink className="h-3.5 w-3.5" /> Unlinked dependencies · {unlinked.length}
          </div>
          <ul className="space-y-2">
            {unlinked.map((u, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
                <div className="min-w-0">
                  <span className="font-mono text-[12px] font-semibold text-slate-800">
                    {u.repo}
                  </span>
                  {u.reason ? (
                    <span className="ml-1 rounded bg-slate-100 px-1 py-0.5 text-[9.5px] font-medium text-slate-500">
                      {u.reason}
                    </span>
                  ) : null}
                  <p className="text-[11.5px] leading-snug text-muted-foreground">
                    {u.detail || 'Reached but not indexed — impact unknown.'}
                  </p>
                  {u.mapped_repo ? (
                    <p className="mt-0.5 text-[11px] text-amber-600">
                      Mapped to <span className="font-mono">{u.mapped_repo}</span> — indexing
                      pending.
                    </p>
                  ) : null}
                  {u.mappable ? (
                    <MapToRepoControl
                      serviceName={u.repo}
                      onMapped={(svc) => setMapped((prev) => new Set(prev).add(svc))}
                    />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function HotspotsRail({ denoised }) {
  const hotspots = denoised.topCallees.slice(0, 10);
  if (!hotspots.length) return null;
  const max = hotspots[0].in_edges || 1;
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-500" />
          <h3 className="text-[13px] font-semibold">Top hotspots</h3>
        </div>
        <span className="text-[10.5px] font-medium uppercase tracking-wide text-muted-foreground">
          de-noised
        </span>
      </div>
      <p className="mt-1 text-[11.5px] text-muted-foreground">
        Most-called symbols by inbound edges, aggregated from the raw graph.
      </p>
      <ul className="mt-2.5 space-y-1.5">
        {hotspots.map((h, i) => {
          const pct = Math.round((h.in_edges / max) * 100);
          const tone = i < 2 ? 'bg-rose-400' : i < 5 ? 'bg-amber-400' : 'bg-slate-300';
          return (
            <li key={h.ref} className="group flex items-center gap-2.5">
              <span className="w-4 text-right text-[10px] tabular-nums text-slate-300">
                {i + 1}
              </span>
              <span className="w-[120px] shrink-0 truncate font-mono text-[11.5px] font-semibold text-slate-700">
                {h.ref}
              </span>
              <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                <span
                  className={cn('absolute inset-y-0 left-0 rounded-full', tone)}
                  style={{ width: `${pct}%` }}
                />
              </span>
              <span className="w-9 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                {h.in_edges}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function BlastRadiusGraph({ data, denoised, selection }) {
  const [focusId, setFocusId] = useState('core');
  const [physicsByModel, setPhysicsByModel] = useState({ key: '', positions: {} });
  const [dropOffsetsByModel, setDropOffsetsByModel] = useState({ key: '', offsets: {} });
  const [draggingId, setDraggingId] = useState(null);
  const svgRef = useRef(null);
  const dragRef = useRef(null);
  const velocityRef = useRef(new Map());
  const model = useMemo(
    () => buildGraphModel(data, denoised, selection),
    [data, denoised, selection]
  );
  const focusNode = model.nodes.find((n) => n.id === focusId) || model.nodes[0];
  const modelKey = model.nodes
    .map((n) => `${n.id}:${n.sx.toFixed(2)},${n.sy.toFixed(2)}`)
    .join('|');
  const physicsPositions = physicsByModel.key === modelKey ? physicsByModel.positions : {};
  const dropOffsets = useMemo(
    () => (dropOffsetsByModel.key === modelKey ? dropOffsetsByModel.offsets : {}),
    [dropOffsetsByModel, modelKey]
  );

  useEffect(() => {
    let frame = 0;
    let cancelled = false;
    velocityRef.current = new Map();
    const homes = new Map(model.nodes.map((n) => [n.id, { x: n.sx, y: n.sy }]));
    const collisionRadius = (node) =>
      node.r +
      24 +
      Math.min(54, Math.max(node._lw || 0, node.labelText?.length ? node.labelText.length * 4 : 0));
    const homeFor = (node) => {
      const home = homes.get(node.id) || { x: node.sx, y: node.sy };
      const offset = dropOffsets[node.id] || { x: 0, y: 0 };
      return { x: home.x + offset.x, y: home.y + offset.y };
    };
    const nodeById = new Map(model.nodes.map((n) => [n.id, n]));

    const tick = (now) => {
      if (cancelled) return;
      setPhysicsByModel((current) => {
        const currentPositions = current.key === modelKey ? current.positions : {};
        const next = {};
        model.nodes.forEach((node) => {
          const pos = currentPositions[node.id] || homes.get(node.id) || { x: node.sx, y: node.sy };
          next[node.id] = { ...pos };
        });

        const forces = new Map(model.nodes.map((node) => [node.id, { x: 0, y: 0 }]));

        model.nodes.forEach((node, index) => {
          if (dragRef.current?.id === node.id) return;
          const pos = next[node.id];
          const home = homeFor(node);
          const spring = node.kind === 'core' ? 0.045 : 0.018;
          const breathe = node.kind === 'core' ? 0.008 : 0.018;
          const force = forces.get(node.id);
          force.x += (home.x - pos.x) * spring + Math.sin(now / 760 + index * 1.73) * breathe;
          force.y += (home.y - pos.y) * spring + Math.cos(now / 920 + index * 1.41) * breathe;
        });

        for (let i = 0; i < model.nodes.length; i += 1) {
          for (let j = i + 1; j < model.nodes.length; j += 1) {
            const a = model.nodes[i];
            const b = model.nodes[j];
            const pa = next[a.id];
            const pb = next[b.id];
            let dx = pb.x - pa.x;
            let dy = pb.y - pa.y;
            let dist = Math.max(1, Math.hypot(dx, dy));
            if (dist <= 1) {
              dx = Math.cos(i + j + 1);
              dy = Math.sin(i + j + 1);
              dist = 1;
            }
            const draggingA = dragRef.current?.id === a.id;
            const draggingB = dragRef.current?.id === b.id;
            const activeDrag = draggingA || draggingB;
            const minDist = collisionRadius(a) + collisionRadius(b) + (activeDrag ? 42 : 12);
            if (dist < minDist) {
              const push = ((minDist - dist) / minDist) * (activeDrag ? 3.2 : 1.1);
              const fx = (dx / dist) * push;
              const fy = (dy / dist) * push;
              if (!draggingA) {
                forces.get(a.id).x -= fx;
                forces.get(a.id).y -= fy;
              }
              if (!draggingB) {
                forces.get(b.id).x += fx;
                forces.get(b.id).y += fy;
              }
            }
          }
        }

        model.edges.forEach((edge) => {
          const a = nodeById.get(edge.a.id);
          const b = nodeById.get(edge.b.id);
          if (!a || !b) return;
          const pa = next[a.id];
          const pb = next[b.id];
          const ha = homeFor(a);
          const hb = homeFor(b);
          const dx = pb.x - pa.x;
          const dy = pb.y - pa.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const homeDist = Math.max(70, Math.min(260, Math.hypot(hb.x - ha.x, hb.y - ha.y)));
          const pull = (dist - homeDist) * (edge.kind === 'cross' ? 0.004 : 0.006);
          const fx = (dx / dist) * pull;
          const fy = (dy / dist) * pull;
          if (dragRef.current?.id !== a.id) {
            forces.get(a.id).x += fx;
            forces.get(a.id).y += fy;
          }
          if (dragRef.current?.id !== b.id) {
            forces.get(b.id).x -= fx;
            forces.get(b.id).y -= fy;
          }
        });

        model.nodes.forEach((node) => {
          if (dragRef.current?.id === node.id) return;
          const pos = next[node.id];
          const force = forces.get(node.id);
          const velocity = velocityRef.current.get(node.id) || { x: 0, y: 0 };
          const vx = Math.max(-12, Math.min(12, (velocity.x + force.x) * 0.88));
          const vy = Math.max(-12, Math.min(12, (velocity.y + force.y) * 0.88));
          const pad = node.r + 8;
          velocityRef.current.set(node.id, { x: vx, y: vy });
          pos.x = Math.min(VIEW_W - pad, Math.max(pad, pos.x + vx));
          pos.y = Math.min(VIEW_H - pad, Math.max(pad, pos.y + vy));
        });

        return { key: modelKey, positions: next };
      });
      frame = window.requestAnimationFrame(tick);
    };

    frame = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [dropOffsets, model.edges, model.nodes, modelKey]);

  const pointFromEvent = (event) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const clientX = event.clientX ?? event.nativeEvent?.clientX;
    const clientY = event.clientY ?? event.nativeEvent?.clientY;
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
    if (svg.createSVGPoint) {
      const point = svg.createSVGPoint();
      point.x = clientX;
      point.y = clientY;
      const ctm = svg.getScreenCTM();
      if (ctm) return point.matrixTransform(ctm.inverse());
    }
    const rect = svg.getBoundingClientRect();
    const left = Number.isFinite(rect.left) ? rect.left : 0;
    const top = Number.isFinite(rect.top) ? rect.top : 0;
    const width = Number.isFinite(rect.width) && rect.width > 0 ? rect.width : VIEW_W;
    const height = Number.isFinite(rect.height) && rect.height > 0 ? rect.height : VIEW_H;
    return {
      x: ((clientX - left) / width) * VIEW_W,
      y: ((clientY - top) / height) * VIEW_H,
    };
  };

  const nodePosition = (node) => physicsPositions[node.id] || { x: node.sx, y: node.sy };
  const labelPosition = (node) => {
    const pos = nodePosition(node);
    return {
      x: node.labelX + (pos.x - node.sx),
      y: node.labelY + (pos.y - node.sy),
    };
  };
  const beginNodeDrag = (node, event) => {
    if (event.button != null && event.button !== 0) return;
    const point = pointFromEvent(event);
    if (!point) return;
    const pos = nodePosition(node);
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      id: node.id,
      pointerId: event.pointerId,
      target: event.currentTarget,
      offsetX: point.x - pos.x,
      offsetY: point.y - pos.y,
      lastX: pos.x,
      lastY: pos.y,
    };
    velocityRef.current.set(node.id, { x: 0, y: 0 });
    setFocusId(node.id);
    setDraggingId(node.id);
  };
  const moveDrag = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    const node = model.nodes.find((n) => n.id === drag.id);
    const point = pointFromEvent(event);
    if (!node || !point) return;
    event.preventDefault();
    const pad = node.r + 8;
    const x = Math.min(VIEW_W - pad, Math.max(pad, point.x - drag.offsetX));
    const y = Math.min(VIEW_H - pad, Math.max(pad, point.y - drag.offsetY));
    velocityRef.current.set(drag.id, {
      x: (x - drag.lastX) * 0.42,
      y: (y - drag.lastY) * 0.42,
    });
    drag.lastX = x;
    drag.lastY = y;
    setPhysicsByModel((current) => ({
      key: modelKey,
      positions: {
        ...(current.key === modelKey ? current.positions : {}),
        [drag.id]: { x, y },
      },
    }));
  };
  const endDrag = (event) => {
    const drag = dragRef.current;
    if (drag?.pointerId === event.pointerId) {
      const node = model.nodes.find((n) => n.id === drag.id);
      if (node) {
        const dx = drag.lastX - node.sx;
        const dy = drag.lastY - node.sy;
        const distance = Math.hypot(dx, dy);
        const maxOffset = node.kind === 'core' ? 56 : 86;
        const scale = distance > maxOffset ? maxOffset / distance : 1;
        setDropOffsetsByModel((current) => ({
          key: modelKey,
          offsets: {
            ...(current.key === modelKey ? current.offsets : {}),
            [node.id]: {
              x: dx * scale,
              y: dy * scale,
            },
          },
        }));
      }
      dragRef.current.target?.releasePointerCapture?.(event.pointerId);
      dragRef.current = null;
      setDraggingId(null);
    }
  };

  // Real selection counts for the suite-ring label/legend (guarded — selection may be null).
  // selected/cached are at FILE grain (the suites Pulse's selector chose); executed is the test-CASE
  // count the runner actually ran. The runner widens the selected file floor with diff-driven
  // reverse-imports and runs every it()-block in each impacted file, so executed (cases) routinely
  // exceeds selected (files) — surfacing both here is what stops "37 selected but 543 ran" reading as a bug.
  const hasSelection = Array.isArray(selection?.suites) && selection.suites.length > 0;
  const selectedCount = hasSelection ? (selection.selected ?? selection.executed ?? 0) : 0;
  const cachedCount = hasSelection ? (selection.cached ?? 0) : 0;
  const executedCount = hasSelection ? (selection.executed ?? 0) : 0;

  // Neighbor set for dimming non-adjacent nodes/edges on focus.
  const keep = useMemo(() => {
    const set = new Set([focusId]);
    model.edges.forEach((e) => {
      if (e.a.id === focusId) set.add(e.b.id);
      if (e.b.id === focusId) set.add(e.a.id);
    });
    return set;
  }, [focusId, model.edges]);
  const isCore = focusId === 'core';

  return (
    <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3">
          <div className="flex items-center gap-2">
            <Radar className="h-4 w-4 text-primary" />
            <h2 className="text-[14px] font-semibold">Blast radius</h2>
          </div>
          <span
            className="hidden text-[12px] text-muted-foreground sm:inline"
            title={
              hasSelection
                ? `selected/cached count test FILES Pulse's selector chose (${selectedCount} run · ${cachedCount} cached). executed counts the test CASES the runner actually ran (${executedCount}) — it widens the file floor with diff-driven reverse-imports and runs every case in each impacted file, so cases > files is expected.`
                : undefined
            }
          >
            {hasSelection
              ? `outer ring = ${selectedCount} selected${cachedCount ? ` · ${cachedCount} cached` : ''}${executedCount ? ` · ${executedCount} executed` : ''} · node size = P(fail)`
              : 'distance from core = blast distance · node size = churn / edges'}
          </span>
          <div className="ml-auto flex items-center gap-3 text-[11.5px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-600" />
              high
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              medium
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              low
            </span>
            {!isCore ? (
              <button
                type="button"
                onClick={() => setFocusId('core')}
                className="rounded-lg border bg-card px-2.5 py-1 text-[12px] font-medium text-slate-600 hover:bg-slate-50"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="block h-full w-full"
            role="img"
            aria-label="Radial blast-radius graph of the change showing the changed core, impacted source files, top symbols, and a cross-repo branch"
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <g>
              {model.ringScreenRadii.map((r, i) => (
                <circle
                  key={i}
                  cx={model.coreScreen[0]}
                  cy={model.coreScreen[1]}
                  r={r}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeDasharray="2 5"
                />
              ))}
            </g>
            {!model.hasCross ? (
              <text
                x={Math.min(
                  VIEW_W - FIT_PAD,
                  Math.max(FIT_PAD, model.coreScreen[0] + model.s * 200)
                )}
                y={Math.min(
                  VIEW_H - FIT_PAD,
                  Math.max(FIT_PAD, model.coreScreen[1] - model.s * 60)
                )}
                textAnchor="middle"
                fontSize={11}
                fontFamily="Space Mono, monospace"
                fill="#94a3b8"
                pointerEvents="none"
              >
                {/* no external consumers */}
              </text>
            ) : null}
            <g>
              {model.edges.map((e, i) => {
                const cross = e.kind === 'cross';
                const on = e.a.id === focusId || e.b.id === focusId;
                const a = nodePosition(e.a);
                const b = nodePosition(e.b);
                const mx = (a.x + b.x) / 2 + (cross ? 26 : 0);
                const my = (a.y + b.y) / 2 + (cross ? -14 : 0);
                const baseOpacity = cross ? 0.85 : 0.5;
                return (
                  <path
                    key={i}
                    d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
                    fill="none"
                    stroke={cross ? RISK_STROKE.cross : '#cbd5e1'}
                    strokeWidth={
                      isCore ? (cross ? 2.2 : 1.2) : on ? (cross ? 2.8 : 2) : cross ? 2.2 : 1.2
                    }
                    strokeOpacity={isCore ? baseOpacity : on ? (cross ? 0.95 : 0.85) : 0.08}
                    strokeDasharray={cross ? '6 4' : 'none'}
                  />
                );
              })}
            </g>
            {focusNode?.imports?.length ? (
              <g>
                {focusNode.imports.map((m) => {
                  const focusPos = nodePosition(focusNode);
                  const dx = focusPos.x - focusNode.sx;
                  const dy = focusPos.y - focusNode.sy;
                  return (
                    <g key={m.id}>
                      <title>{m.labelFull}</title>
                      <path
                        d={`M ${focusPos.x} ${focusPos.y} L ${m.sx + dx} ${m.sy + dy}`}
                        fill="none"
                        stroke="#94a3b8"
                        strokeWidth={1.2}
                        strokeDasharray="2 3"
                        strokeOpacity={0.85}
                      />
                      <circle
                        cx={m.sx + dx}
                        cy={m.sy + dy}
                        r={m.r}
                        fill="#ffffff"
                        stroke="#94a3b8"
                        strokeWidth={1.4}
                      />
                      <text
                        x={m.labelX + dx}
                        y={m.labelY + dy}
                        textAnchor={m.labelAnchor}
                        fontSize={9}
                        fontFamily="Space Mono, monospace"
                        fill="#64748b"
                        pointerEvents="none"
                      >
                        {m.labelText}
                      </text>
                    </g>
                  );
                })}
              </g>
            ) : null}
            <g>
              {model.nodes.map((n) => {
                const dim = !isCore && !keep.has(n.id);
                const stroke = RISK_STROKE[n.risk] || '#64748b';
                const fill = n.kind === 'core' ? RISK_STROKE.core : RISK_FILL[n.risk] || '#f1f5f9';
                const pos = nodePosition(n);
                const labelPos = labelPosition(n);
                const dragging = draggingId === n.id;
                return (
                  <g
                    key={n.id}
                    role="button"
                    tabIndex={0}
                    aria-label={n.data.title || n.label}
                    className="focus:outline-none"
                    onPointerDown={(ev) => beginNodeDrag(n, ev)}
                    onClick={() => setFocusId(n.id)}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault();
                        setFocusId(n.id);
                      }
                    }}
                    style={{
                      cursor: dragging ? 'grabbing' : 'grab',
                      opacity: dim ? 0.16 : 1,
                      outline: 'none',
                      transition: dragging ? 'none' : 'opacity .18s ease',
                      touchAction: 'none',
                    }}
                  >
                    <title>{n.labelFull}</title>
                    {n.kind === 'cross' ? (
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={n.r + 7}
                        fill="none"
                        stroke={stroke}
                        strokeOpacity={0.25}
                        strokeWidth={2}
                      />
                    ) : null}
                    {n.changedSelf ? (
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={n.r + 4}
                        fill="none"
                        stroke={stroke}
                        strokeOpacity={0.5}
                        strokeWidth={1.2}
                        strokeDasharray="3 3"
                      />
                    ) : null}
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={n.r}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={n.kind === 'core' || n.kind === 'cross' ? 2.4 : 1.6}
                    />
                    {n.kind === 'suite' ? (
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={Math.max(2.5, n.r * 0.32)}
                        fill={stroke}
                        fillOpacity={0.9}
                      />
                    ) : null}
                    {n.glyph ? (
                      <text
                        x={pos.x}
                        y={pos.y + (n.kind === 'core' ? 4 : 3.5)}
                        textAnchor="middle"
                        fill={n.kind === 'core' ? '#fff' : stroke}
                        fontSize={n.kind === 'core' ? 11 : 9.5}
                        fontWeight="700"
                        fontFamily={
                          n.kind === 'core' ? 'Inter, sans-serif' : 'Space Mono, monospace'
                        }
                        pointerEvents="none"
                      >
                        {n.glyph}
                      </text>
                    ) : null}
                    <text
                      x={labelPos.x}
                      y={labelPos.y}
                      textAnchor={n.labelAnchor}
                      fontSize={n.kind === 'core' ? 12 : 10}
                      fontWeight={n.kind === 'core' || n.kind === 'cross' ? 700 : 500}
                      fontFamily="Space Mono, monospace"
                      fill={
                        n.kind === 'cross' ? '#e11d48' : n.kind === 'core' ? '#1e293b' : '#475569'
                      }
                      pointerEvents="none"
                    >
                      {n.labelText}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        <div className="flex items-start gap-2.5 border-t px-5 py-2 text-[11px] leading-5 text-muted-foreground">
          <Crosshair className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {hasSelection
            ? `Drag nodes to reposition the map · click any node to focus the impact rail · click a changed file to fan out its imports (dotted file→function edges) · the outer ring is the real selected/cached suites by P(fail)${executedCount ? ` · selected/cached are test files; ${executedCount} executed counts the test cases the runner ran (it widens the file floor + runs every case in each impacted file)` : ''} · the rose branch is the unlinked cross-repo blast radius`
            : 'Drag nodes to reposition the map · click any node to focus the impact rail · click a changed file to fan out its imports (dotted file→function edges) · the rose branch is the unlinked cross-repo blast radius'}
        </div>
      </section>

      <aside className="flex flex-col gap-4">
        <GraphFocusCard node={focusNode} />
        <BlindSpotsRail data={data} />
        <HotspotsRail denoised={denoised} />
      </aside>
    </div>
  );
}

// ── Option B: Impact Flow ──────────────────────────────────────────────────
// Left→right columns: Changed files (churn heat) → Impacted symbols (de-noised callees) → Candidate
// suites → Downstream (served routes grouped + cross-repo consumer). A hover/pin trace dims the
// non-path nodes. Flow bands are kept as a light decorative SVG layer that doesn't depend on live DOM
// measurement (so it never throws when arrays are short or the layout reflows).
function heatTone(ratio) {
  if (ratio > 0.66) return { color: '#e11d48', soft: 'rgba(225,29,72,0.12)' };
  if (ratio > 0.33) return { color: '#d97706', soft: 'rgba(217,119,6,0.12)' };
  return { color: '#4468AE', soft: 'rgba(68,104,174,0.12)' };
}

export function ImpactFlow({ data, denoised, selection }) {
  const files = useMemo(() => topFilesByChurn(data.files, 10), [data.files]);
  const symbols = denoised.topCallees.slice(0, 8);
  const cross = firstCrossRepo(data.cross_repo_impacts);

  // Real selection: the suites Pulse actually chose (run/cache/skip) with their P(fail) + outcome.
  // Falls back to the de-noised call-graph proxy only when no selection slice is available.
  const selSuites = useMemo(() => selection?.suites || [], [selection]);
  const selSummary = selection
    ? {
        selected: selection.selected ?? 0,
        cached: selection.cached ?? 0,
        skipped: selection.skipped ?? 0,
      }
    : null;

  const maxChurn = files[0]?.changes || 1;
  const maxIn = symbols[0]?.in_edges || 1;

  const routes = useMemo(() => data.served_routes || [], [data.served_routes]);
  const services = data.impacted_services || [];

  // Group served routes by their first path segment for a readable downstream summary.
  const routeGroups = useMemo(() => {
    const counts = new Map();
    routes.forEach((r) => {
      const path = String(r).split(' ').pop() || '';
      const seg = path.split('/').filter(Boolean).slice(0, 2).join('/') || path;
      counts.set(seg, (counts.get(seg) || 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [routes]);

  const tests = cross?.tests || [];
  const testNames = tests
    .map((t) => {
      const id = typeof t === 'string' ? t : t.test_id || '';
      const idx = id.indexOf('::');
      return idx === -1 ? id : id.slice(idx + 2);
    })
    .filter(Boolean)
    .slice(0, 6);

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="grid grid-cols-2 divide-x border-b lg:grid-cols-4">
          {[
            ['① Changed files', 'ranked by churn'],
            ['② Impacted symbols', 'de-noised callees'],
            [
              '③ Selection',
              selSummary
                ? `${selSummary.selected} run · ${selSummary.cached} cached${selSummary.skipped ? ` · ${selSummary.skipped} skip` : ''}`
                : `${data.candidate_suites ?? 0} candidates`,
            ],
            ['④ Downstream', 'routes & consumers'],
          ].map(([h, sub]) => (
            <div key={h} className="px-4 py-2.5">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-slate-400">
                {h}
              </div>
              <div className="text-[11px] text-muted-foreground">{sub}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 divide-x lg:grid-cols-4">
          {/* Col 1 — changed files */}
          <div className="space-y-1 px-2.5 py-2.5">
            {files.length ? (
              files.map((f) => {
                const name = f.path.split('/').pop();
                const dir = f.path.slice(0, f.path.length - name.length) || '·';
                const ratio = f.changes / maxChurn;
                const tone = heatTone(ratio);
                return (
                  <div
                    key={f.path}
                    className="rounded-lg border border-transparent px-2.5 py-2 hover:bg-primary/5"
                  >
                    <div className="flex items-center gap-1.5">
                      <FileCode2 className="h-3 w-3 shrink-0 text-slate-400" />
                      <span
                        className="truncate font-mono text-[11.5px] font-semibold text-slate-800"
                        title={f.path}
                      >
                        {name}
                      </span>
                      <span
                        className="ml-auto shrink-0 font-mono text-[10.5px] font-bold"
                        style={{ color: tone.color }}
                      >
                        {f.changes}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                      {dir}
                    </div>
                    <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-slate-100">
                      <span
                        className="block h-full rounded-full"
                        style={{
                          width: `${Math.max(8, Math.round(ratio * 100))}%`,
                          background: tone.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <EmptyCol label="No changed files" />
            )}
          </div>

          {/* Col 2 — impacted symbols */}
          <div className="space-y-1 px-2.5 py-2.5">
            {symbols.length ? (
              symbols.map((s) => (
                <div
                  key={s.ref}
                  className="rounded-lg border border-transparent px-2.5 py-2 hover:bg-primary/5"
                >
                  <div className="flex items-center gap-1.5">
                    <FunctionSquare className="h-3 w-3 shrink-0 text-indigo-500" />
                    <span className="truncate font-mono text-[11.5px] font-semibold text-slate-800">
                      {s.ref}
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-[10px] text-slate-400">
                      {s.in_edges} in
                    </span>
                  </div>
                  <div
                    className="mt-1.5 h-[5px] overflow-hidden rounded-full"
                    style={{ background: 'rgba(79,70,229,0.12)' }}
                  >
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${Math.round((s.in_edges / maxIn) * 100)}%`,
                        background: '#4f46e5',
                      }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <EmptyCol label="No symbols resolved" />
            )}
          </div>

          {/* Col 3 — Selection: the real suites Pulse selected/cached, with P(fail) + outcome. Falls
              back to the de-noised call-graph proxy when no selection slice is available. */}
          <div className="space-y-1 px-2.5 py-2.5">
            {selSuites.length ? (
              selSuites.slice(0, 14).map((s) => {
                const fw = s.framework || 'repo';
                const fwColor =
                  fw === 'go'
                    ? '#00ADD8'
                    : fw === 'vitest'
                      ? '#FCC72B'
                      : fw === 'pytest'
                        ? '#3776AB'
                        : '#64748b';
                const cached = s.state === 'cache' || s.from_cache;
                const failed = s.result === 'fail';
                const passed = s.result === 'pass';
                const label = failed ? 'fail' : passed ? 'pass' : cached ? 'cache' : 'run';
                const labelTone = failed
                  ? 'bg-rose-50 text-rose-600'
                  : passed
                    ? 'bg-emerald-50 text-emerald-600'
                    : cached
                      ? 'bg-slate-100 text-slate-500'
                      : 'bg-indigo-50 text-indigo-600';
                const pf = Number(s.p_fail || 0);
                const barTone =
                  pf >= 0.3 ? 'bg-rose-500' : pf >= 0.2 ? 'bg-amber-500' : 'bg-emerald-500';
                return (
                  <div
                    key={s.suite || s.file_path}
                    className={cn(
                      'rounded-lg px-2.5 py-2 transition hover:bg-primary/5',
                      cached && 'opacity-65'
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className="truncate font-mono text-[11px] font-semibold text-slate-800"
                        title={s.suite}
                      >
                        {s.suite}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide',
                          labelTone
                        )}
                      >
                        {label}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold" style={{ color: fwColor }}>
                        {fw}
                      </span>
                      <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-slate-100">
                        <span
                          className={cn('block h-full rounded-full', barTone)}
                          style={{ width: `${Math.min(100, Math.round(pf * 100))}%` }}
                        />
                      </div>
                      <span className="shrink-0 font-mono text-[10.5px] font-bold text-muted-foreground">
                        {pf.toFixed(2)}
                      </span>
                    </div>
                  </div>
                );
              })
            ) : denoised.topCallers.length ? (
              denoised.topCallers.slice(0, 8).map((c) => {
                const isGo = c.file.endsWith('.go');
                const isPy = c.file.endsWith('.py');
                const fw = isGo ? 'go' : isPy ? 'pytest' : 'repo';
                const fwColor = isGo ? '#00ADD8' : isPy ? '#3776AB' : '#64748b';
                return (
                  <div
                    key={c.file}
                    className="rounded-lg border border-transparent px-2.5 py-2 hover:bg-primary/5"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="truncate font-mono text-[11px] font-semibold text-slate-800"
                        title={c.file}
                      >
                        {c.file}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold" style={{ color: fwColor }}>
                        {fw}
                      </span>
                      <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-slate-100">
                        <span
                          className="block h-full rounded-full bg-primary"
                          style={{
                            width: `${Math.min(100, Math.round((c.out_edges / (denoised.topCallers[0].out_edges || 1)) * 100))}%`,
                          }}
                        />
                      </div>
                      <span className="shrink-0 font-mono text-[10.5px] font-bold text-muted-foreground">
                        {c.out_edges}
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              <EmptyCol label="No suites resolved" />
            )}
          </div>

          {/* Col 4 — downstream */}
          <div className="space-y-1.5 px-2.5 py-2.5">
            <div className="rounded-lg border border-transparent px-3 py-2.5 hover:bg-primary/5">
              <div className="flex items-center gap-1.5">
                <RouteIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="truncate text-[12px] font-bold text-slate-800">Served routes</span>
                <span className="ml-auto shrink-0 font-mono text-[13px] font-extrabold text-primary">
                  {routes.length}
                </span>
              </div>
              <div className="mt-1 truncate text-[11px] text-muted-foreground">
                {routeGroups.map(([seg]) => seg).join(' · ') || 'no routes'}
              </div>
            </div>
            {services.map((s) => (
              <div
                key={s.service_name}
                className="rounded-lg border border-transparent px-3 py-2.5 hover:bg-primary/5"
              >
                <div className="flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="truncate text-[12px] font-bold text-slate-800">
                    {s.service_name}
                  </span>
                  <Badge variant="outline" className="ml-auto shrink-0 text-[10px]">
                    {s.risk_level || 'medium'}
                  </Badge>
                </div>
                <div className="mt-1 truncate text-[11px] text-muted-foreground">
                  {s.dependency_type || 'dependency'}
                </div>
              </div>
            ))}
            {cross ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5">
                <div className="flex items-center gap-1.5">
                  <Radar className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                  <span className="truncate font-mono text-[12px] font-bold text-rose-700">
                    {(cross.consumer_repo || '').split('/').pop()}
                  </span>
                  <span className="ml-auto shrink-0 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                    blind spot
                  </span>
                </div>
                <div className="mt-1 truncate text-[11px] text-rose-700">
                  consumes {(cross.via_routes || [])[0] || 'a served route'}
                </div>
                {!cross.linked ? (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-rose-600">
                    <Unlink className="h-3 w-3" />
                    <span>
                      unlinked · {(cross.tests || []).length || cross.tests_total || 0} tests
                      unselectable
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t bg-slate-50/60 px-4 py-2.5 text-[11px] text-muted-foreground">
          <span className="font-semibold text-slate-600">Impact flows left → right</span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-[3px] bg-primary" />
            impact path
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-[3px] bg-rose-600" />
            cross-repo (unlinked)
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            {denoised.raw.toLocaleString()} raw edges collapsed to{' '}
            <b className="text-slate-600">{denoised.distinct.toLocaleString()} distinct</b> —
            builtin noise removed
          </span>
        </div>
      </div>

      {/* Bottom row — blind spot detail + impacted services / unlinked */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
        {cross ? (
          <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-rose-200 px-4 py-3">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-rose-500">
                <Radar className="h-4 w-4" />
                Cross-repo blind spot · highest-value signal
              </div>
              <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {(cross.risk_level || 'high').toUpperCase()} RISK
              </span>
            </div>
            <div className="px-4 py-3.5">
              <p className="text-[13.5px] leading-relaxed text-slate-700">
                A route this change serves is consumed by{' '}
                <b className="font-mono text-rose-600">{cross.consumer_repo}</b>
                {cross.linked ? (
                  ' — that repo is linked, so its tests are selectable.'
                ) : (
                  <>
                    {' '}
                    — but that repo is <b>not linked</b>, so its tests can&apos;t be selected. The
                    blast radius is real and currently <b>unverified</b>.
                  </>
                )}
              </p>
              <div className="mt-3.5 flex items-stretch gap-2 text-[12px]">
                <FlowStep label="Via route" value={(cross.via_routes || [])[0] || '—'} />
                <FlowArrow />
                <FlowStep label="Calling file" value={(cross.calling_files || [])[0] || '—'} />
                <FlowArrow />
                <FlowStep
                  label="Would cover"
                  value={`${(cross.tests || []).length || cross.tests_total || 0} tests`}
                  dashed
                />
              </div>
              {testNames.length ? (
                <div className="mt-3.5">
                  <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
                    {testNames.length} of {(cross.tests || []).length || cross.tests_total || 0}{' '}
                    blocked tests
                  </div>
                  <ul className="space-y-1">
                    {testNames.map((t, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[11.5px]">
                        <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-rose-500" />
                        <span className="text-slate-600">{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border bg-card p-4 text-[13px] text-muted-foreground shadow-sm">
            No cross-repo consumers call the routes this change serves.
          </div>
        )}

        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b px-4 py-2.5">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                <Share2 className="h-3.5 w-3.5" />
                Impacted services
              </div>
              <span className="text-[11px] text-muted-foreground">
                {services.length} · rest-http
              </span>
            </div>
            <div className="divide-y">
              {services.length ? (
                services.map((s) => (
                  <div key={s.service_name} className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <Box className="h-3.5 w-3.5 text-primary" />
                      <span className="font-mono text-[12.5px] font-semibold text-slate-800">
                        {s.service_name}
                      </span>
                      <Badge variant="outline" className="ml-auto text-[10px]">
                        {s.risk_level || 'medium'}
                      </Badge>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {(s.endpoints_used || []).slice(0, 6).map((e, i) => (
                        <span
                          key={i}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                        >
                          {e}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-4 py-3 text-[12px] text-muted-foreground">
                  No impacted services.
                </div>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b px-4 py-2.5">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-amber-600">
                <Unlink className="h-3.5 w-3.5" />
                Unlinked dependencies
              </div>
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-600">
                {(data.unlinked_dependencies || []).length}
              </span>
            </div>
            <div className="divide-y">
              {(data.unlinked_dependencies || []).length ? (
                data.unlinked_dependencies.map((u, i) => (
                  <div key={i} className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <Unlink className="h-3.5 w-3.5 text-amber-500" />
                      <span className="truncate font-mono text-[12px] font-semibold text-slate-800">
                        {u.repo}
                      </span>
                      <span className="ml-auto shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600">
                        {u.severity || 'high'}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] leading-snug text-muted-foreground">
                      {u.detail || u.reason}
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-4 py-3 text-[12px] text-muted-foreground">
                  All dependencies linked.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FlowStep({ label, value, dashed }) {
  return (
    <div
      className={cn(
        'min-w-0 flex-1 rounded-lg bg-white px-3 py-2.5',
        dashed ? 'border border-dashed border-rose-200' : 'border border-rose-200'
      )}
    >
      <div className="text-[10px] font-bold uppercase tracking-wide text-rose-500">{label}</div>
      <div className="mt-1 truncate font-mono text-slate-800">{value}</div>
    </div>
  );
}

function FlowArrow() {
  return (
    <div className="grid shrink-0 place-items-center text-rose-500">
      <span>→</span>
    </div>
  );
}

function EmptyCol({ label }) {
  return <div className="px-2.5 py-6 text-center text-[12px] text-muted-foreground">{label}</div>;
}
