import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, Maximize2 } from 'lucide-react';

import { cn } from '@/lib/utils';
import { ago, pct } from '@/lib/signal/format';
import {
  GROUPS,
  STAGE_IDS,
  advisoryBands,
  atlasKnowledge,
  attachThreshold,
  buildGroups,
  correlationCapabilities,
  correlationDimensions,
  engineCapabilities,
  engineWeights,
} from '@/components/signal/pipeline/pipelineModel';
import './pipeline/PipelineBoard.css';

// PipelineBoard — the live left→right instrument as a pan/zoom canvas. A senders
// column (grouped nodes) sits inside the canvas; the Auth / Normalize / Correlate
// stages are laid out on a horizontal centerline from the ordered STAGE_IDS array
// (append a stage and it just scales). A single transformed inner surface holds
// the nodes AND the SVG wire overlay, so wires transform with the content on zoom
// with no re-anchoring math — geometry is measured once from the laid-out DOM
// (offset coords, which are scale-independent) and recomputed only on data
// changes / ResizeObserver. The fixed outcomes rail lives outside the canvas and
// never moves when the canvas pans or zooms.

const MIN_SCALE = 0.35;
const MAX_SCALE = 2;
const PAN_STEP = 48;

const LED_CLASS = {
  good: 'pb-led-good',
  warn: 'pb-led-warn',
  crit: 'pb-led-crit',
  idle: 'pb-led-idle',
};
const ST_CLASS = {
  good: 'text-success',
  warn: 'text-warning',
  crit: 'text-destructive',
  idle: 'text-muted-foreground',
};
const SEV_TONE = {
  P1: 'text-destructive',
  P2: 'text-destructive',
  P3: 'text-warning',
  P4: 'text-muted-foreground',
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Element geometry relative to `root`, accumulated from the offset chain. Unlike
// getBoundingClientRect this is unaffected by the canvas CSS transform, so wire
// geometry stays valid across zoom without recomputing on every zoom frame.
function offsetRect(el, root) {
  let x = 0;
  let y = 0;
  let n = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent;
  }
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  return { l: x, t: y, r: x + w, b: y + h, w, h, cx: x + w / 2, cy: y + h / 2 };
}

function StageCard({ innerRef, className, kicker, title, sub, children }) {
  return (
    <div
      ref={innerRef}
      className={cn(
        'pb-stage w-[216px] rounded-2xl border border-border bg-card p-4 shadow-md shadow-black/5',
        className
      )}
    >
      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">{kicker}</div>
      <h3 className="mt-0.5 text-[15px] font-bold text-foreground">{title}</h3>
      <div className="mb-2.5 text-[11.5px] text-muted-foreground">{sub}</div>
      {children}
    </div>
  );
}

// Capability chip for the Stage 3 card — same visual family as the sender
// nodes' instance chips. State comes from /meta's engine-reported flag latches
// when available (chip.source === 'reported'), else from positive field
// presence in live data ('observed'); the muted state means "off / not
// observed" and must read as a correct quiet default, never as missing data.
// Advisory capabilities (calibration) get a softer tone than decision-path on.
function CapabilityChip({ chip }) {
  return (
    <span
      data-capability={chip.key}
      data-state={chip.on ? 'on' : 'off'}
      data-source={chip.source}
      title={chip.detail}
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 font-mono text-[9.5px] leading-[1.7]',
        chip.on
          ? chip.advisory
            ? 'border-primary/30 bg-primary/5 font-semibold text-primary/80'
            : 'border-primary/50 bg-primary/10 font-semibold text-primary'
          : 'border-border bg-muted/60 text-muted-foreground'
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'h-1 w-1 flex-none rounded-full',
          chip.on ? 'bg-primary' : 'bg-muted-foreground/50'
        )}
      />
      {chip.label}
    </span>
  );
}

function Meter({ label, value, tone }) {
  return (
    <div className="flex items-baseline justify-between gap-2.5 text-[12px] text-muted-foreground">
      <span>{label}</span>
      <span
        className={cn(
          'font-mono text-sm font-bold tabular-nums',
          tone === 'crit'
            ? 'text-destructive'
            : tone === 'good'
              ? 'text-success'
              : 'text-foreground'
        )}
      >
        {value}
      </span>
    </div>
  );
}

function Node({ node, registerNode, onOpen }) {
  return (
    <button
      type="button"
      ref={registerNode(node.key)}
      data-wire={node.wire || undefined}
      onClick={() => onOpen(node.key)}
      aria-label={`${node.name} — ${node.statusText}`}
      className="pb-node grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-2 rounded-lg border border-transparent px-2 py-1.5 text-left transition-colors hover:border-border hover:bg-muted/50"
    >
      <span className={cn('pb-led col-start-1 row-span-2 self-center', LED_CLASS[node.status])} />
      <span className="col-start-2 truncate text-[13px] font-semibold text-foreground">
        {node.name}
      </span>
      <span className="col-start-3 row-start-1 font-mono text-[11px] tabular-nums text-muted-foreground">
        {node.accepted.toLocaleString()} evt
      </span>
      <span
        className={cn(
          'col-span-2 col-start-2 row-start-2 truncate text-[11px]',
          ST_CLASS[node.status]
        )}
      >
        {node.statusText}
        {node.lastSeen ? ` · ${ago(node.lastSeen)}` : ''}
        {node.rejected ? (
          <span className="text-destructive"> · {node.rejected.toLocaleString()} rejected</span>
        ) : null}
      </span>
      {node.instances?.length ? (
        <span className="col-span-2 col-start-2 mt-0.5 flex flex-wrap gap-1">
          {node.instances.slice(0, 4).map((id) => (
            <span
              key={id}
              className="rounded border border-border bg-muted/60 px-1.5 font-mono text-[9.5px] leading-[1.5] text-muted-foreground"
            >
              · {id}
            </span>
          ))}
          {node.instances.length > 4 ? (
            <span className="text-[9.5px] text-muted-foreground">+{node.instances.length - 4}</span>
          ) : null}
        </span>
      ) : node.instanceCount > 1 ? (
        <span className="col-span-2 col-start-2 mt-0.5 text-[9.5px] text-muted-foreground">
          {node.instanceCount} instances
        </span>
      ) : null}
    </button>
  );
}

export default function PipelineBoard({
  sources,
  sourceStats,
  overview,
  incidents,
  scope = null,
  useCaseWorkstations = [],
  instancesBySource = null,
  // Live correlation-engine snapshot for the Stage 3 card and the outcomes
  // rail: { config, meta, events, proposalsPending, proposalsHref }. `config`
  // is the GET /api/v1/signal/config body (live weights + attach threshold);
  // `meta` the GET /meta body whose `correlation_capabilities` object is the
  // authoritative chip-state source; `events` a recent sample used as the
  // capability-evidence fallback for older engines; `proposalsPending` the
  // discovery queue's pending count (null = endpoint unavailable) and
  // `proposalsHref` the review affordance (null when the viewer cannot
  // administer correlation). Every part may be absent — the board then renders
  // the engine's real defaults and hides the advisory panels.
  engine = null,
  onSwitchWorkstation,
  onOpenSource,
  onAddSource,
  onOpenAws,
}) {
  const canvasRef = useRef(null);
  const contentRef = useRef(null);
  const stageRefs = useRef({}); // id -> stage card el
  const nodeEls = useRef(new Map());
  const interacted = useRef(false); // set once the user pans/zooms — stops auto-fit
  const [wires, setWires] = useState({ w: 0, h: 0, paths: [], texts: [] });
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });

  const registerNode = useCallback(
    (key) => (el) => {
      if (el) nodeEls.current.set(key, el);
      else nodeEls.current.delete(key);
    },
    []
  );
  const registerStage = useCallback(
    (id) => (el) => {
      if (el) stageRefs.current[id] = el;
    },
    []
  );

  const scopeKeys = scope?.sources || null;
  const { nodes, byGroup } = useMemo(
    () => buildGroups(sources, sourceStats, scopeKeys, instancesBySource),
    [sources, sourceStats, scopeKeys, instancesBySource]
  );

  const o = overview || {};
  const engineConfig = engine?.config || null;
  const engineMeta = engine?.meta || null;
  const engineEvents = engine?.events;
  const proposalsPending =
    typeof engine?.proposalsPending === 'number' ? engine.proposalsPending : null;
  const reportedCaps = correlationCapabilities(engineMeta);
  const correlationDims = useMemo(
    () => correlationDimensions(engineWeights(engineConfig)),
    [engineConfig]
  );
  const attach = useMemo(() => attachThreshold(engineConfig), [engineConfig]);
  const knowledge = useMemo(() => atlasKnowledge(engine?.topology), [engine]);
  // G3 receipt: /meta.discovery_refresh — absent on engines that predate it,
  // in which case the line simply does not render.
  const discoveryRefresh = engineMeta?.discovery_refresh || null;
  const capabilities = useMemo(
    () =>
      engineCapabilities({
        overview,
        events: engineEvents,
        config: engineConfig,
        meta: engineMeta,
      }),
    [overview, engineEvents, engineConfig, engineMeta]
  );
  const advisory = useMemo(() => advisoryBands(engineEvents), [engineEvents]);
  const accepted = useMemo(() => nodes.reduce((a, n) => a + n.accepted, 0), [nodes]);
  const rejected = useMemo(() => nodes.reduce((a, n) => a + n.rejected, 0), [nodes]);
  const funnel = {
    accepted,
    rejected,
    ingested: o.ingested || 0,
    coalesced: o.flap_suppressed || 0,
    parseErrors: o.parse_errors || 0,
    correlatedGroups: o.correlated_groups || 0,
    suppressed: o.suppressed || 0,
    incidents: scope ? scope.stats?.incidents || 0 : o.incidents || 0,
    openIncidents: scope ? scope.stats?.incidents || 0 : o.open_incidents || 0,
    noise: o.noise_reduction_pct,
    // Coverage counters are omitempty on the engine. When /meta reports the
    // coverage flag ON, an absent counter is a TRUE zero and the tiles render
    // 0; otherwise absence means the flag is off (or an older engine) and null
    // keeps the tiles hidden — never a fabricated 0.
    unclassified:
      typeof o.unclassified === 'number'
        ? o.unclassified
        : reportedCaps?.coverage === true
          ? 0
          : null,
    lowCoverage:
      typeof o.low_coverage === 'number'
        ? o.low_coverage
        : reportedCaps?.coverage === true
          ? 0
          : null,
  };

  const openIncidentList = useMemo(() => {
    if (scope) return scope.incidents || [];
    return (incidents || []).filter((i) => i.state !== 'RESOLVED').slice(0, 6);
  }, [scope, incidents]);

  // Compact per-use-case-workstation rows for the rail: in the default workstation
  // this replaces the three duplicated UC wiring cards with one switcher block;
  // in a scoped workstation it lists the sibling use-case workstations. Each row's
  // numbers come straight from the workstation's already-computed stats — no
  // per-source rows here (the scoped board renders the full wiring detail).
  const ucRows = useMemo(() => {
    const activeId = scope?.id || null;
    return (useCaseWorkstations || [])
      .filter((w) => w.id !== activeId)
      .map((w) => {
        const st = w.stats || {};
        const total = (w.sources || []).length || st.sources || 0;
        const wired = st.wired || 0;
        const receiving = st.receiving || 0;
        const incidents = st.incidents || 0;
        const tone = total > 0 && receiving >= total ? 'good' : receiving > 0 ? 'warn' : 'crit';
        return { id: w.id, name: w.name, total, wired, receiving, incidents, tone };
      });
  }, [useCaseWorkstations, scope]);

  // Redraw signature: geometry depends on which nodes exist and their wire kind.
  const signature = useMemo(
    () => nodes.map((n) => `${n.key}:${n.wire}:${n.rejected > 0}`).join('|') + `|${accepted > 0}`,
    [nodes, accepted]
  );

  // ---- zoom helpers -------------------------------------------------------
  // zoom about a viewport anchor: the content point under the anchor stays put.
  // tx' = a - (a - tx) * (k'/k).
  const zoomByCenter = useCallback((factor) => {
    const vp = canvasRef.current;
    if (!vp) return;
    interacted.current = true;
    setView((v) => {
      const k = clamp(v.k * factor, MIN_SCALE, MAX_SCALE);
      const ratio = k / v.k;
      const ax = vp.clientWidth / 2;
      const ay = vp.clientHeight / 2;
      return { k, x: ax - (ax - v.x) * ratio, y: ay - (ay - v.y) * ratio };
    });
  }, []);

  const setScaleCenter = useCallback((k) => {
    const vp = canvasRef.current;
    if (!vp) return;
    interacted.current = true;
    setView((v) => {
      const nk = clamp(k, MIN_SCALE, MAX_SCALE);
      const ratio = nk / v.k;
      const ax = vp.clientWidth / 2;
      const ay = vp.clientHeight / 2;
      return { k: nk, x: ax - (ax - v.x) * ratio, y: ay - (ay - v.y) * ratio };
    });
  }, []);

  // Fit-to-view: frame senders + stages + the outcomes stub with padding.
  const fit = useCallback(() => {
    const vp = canvasRef.current;
    const ct = contentRef.current;
    if (!vp || !ct) return;
    const cw = ct.offsetWidth;
    const ch = ct.offsetHeight;
    if (!cw || !ch) return;
    const pad = 24;
    const k = clamp(
      Math.min((vp.clientWidth - pad) / cw, (vp.clientHeight - pad) / ch),
      MIN_SCALE,
      1
    );
    setView({
      k,
      x: (vp.clientWidth - cw * k) / 2,
      y: (vp.clientHeight - ch * k) / 2,
    });
  }, []);

  // ---- wire geometry (offset coords; scale-independent) -------------------
  const draw = useCallback(() => {
    const content = contentRef.current;
    if (!content) return;
    const stageEls = STAGE_IDS.map((id) => stageRefs.current[id]);
    if (stageEls.some((el) => !el)) return;

    const rects = stageEls.map((el) => offsetRect(el, content));
    const auth = rects[0];
    const edge = content.offsetWidth - 18; // content right edge → toward the rail

    const bez = (a, b, bias = 0.5) => {
      const mx = a.x + (b.x - a.x) * bias;
      return `M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
    };

    const paths = [];
    const texts = [];

    // sender → Auth, telemetry wires distributed down the Auth card's span
    const tele = nodes
      .filter((n) => n.wire)
      .map((n) => ({ n, el: nodeEls.current.get(n.key) }))
      .filter((x) => x.el);
    const span = auth.b - auth.t - 36;
    tele.forEach(({ n, el }, i) => {
      const s = offsetRect(el, content);
      const frac = tele.length > 1 ? i / (tele.length - 1) : 0.5;
      const a = { x: s.r + 2, y: s.cy };
      const b = { x: auth.l, y: auth.t + 18 + span * frac };
      const cls =
        n.wire === 'live'
          ? 'wire wire-live'
          : n.wire === 'live-low'
            ? 'wire wire-live vol-low'
            : n.wire === 'wait'
              ? 'wire wire-wait'
              : n.wire === 'idle'
                ? 'wire wire-idle'
                : 'wire wire-nocred';
      if (n.wire === 'live') paths.push({ d: bez(a, b), cls: 'wire wire-glow' });
      paths.push({ d: bez(a, b), cls });
      if (n.rejected > 0) {
        const a2 = { x: a.x, y: a.y + 5 };
        const b2 = { x: auth.l, y: b.y + 9 };
        paths.push({ d: bez(a2, b2, 0.55), cls: 'wire wire-rejected' });
      }
    });

    // intake (declare/adopt) sources bypass telemetry — give each its own faint
    // lane so every sender node terminates in a wire.
    const intakeNodes = nodes
      .filter((n) => n.intake)
      .map((n) => ({ n, el: nodeEls.current.get(n.key) }))
      .filter((x) => x.el);
    const dipY = Math.max(...rects.map((r) => r.b)) + 30;
    intakeNodes.forEach(({ el }) => {
      const s = offsetRect(el, content);
      const start = { x: s.r + 2, y: s.cy };
      const mid = rects[1].cx;
      const d = `M ${start.x} ${start.y} C ${start.x + 90} ${start.y}, ${mid - 160} ${dipY}, ${mid} ${dipY} C ${mid + 160} ${dipY}, ${edge - 90} ${dipY}, ${edge} ${dipY}`;
      paths.push({ d, cls: 'wire wire-bypass' });
    });
    if (intakeNodes.length) {
      texts.push({
        x: rects[1].cx,
        y: dipY + 14,
        text: 'declare / adopt path — bypasses telemetry, dedup both ways',
      });
    }

    // trunks between consecutive stages, then a stub from the last stage to the
    // canvas right edge (points at the fixed rail for visual continuity).
    const anyAccepted = funnel.accepted > 0;
    const trunkCls = anyAccepted ? 'wire wire-trunk' : 'wire wire-trunk quiet';
    for (let i = 0; i < rects.length - 1; i += 1) {
      const a = { x: rects[i].r, y: rects[i].cy };
      const b = { x: rects[i + 1].l, y: rects[i + 1].cy };
      if (anyAccepted) paths.push({ d: bez(a, b), cls: 'wire wire-glow' });
      paths.push({ d: bez(a, b), cls: trunkCls });
    }
    const last = rects[rects.length - 1];
    const stubA = { x: last.r, y: last.cy };
    const stubB = { x: edge, y: last.cy };
    if (anyAccepted) paths.push({ d: bez(stubA, stubB), cls: 'wire wire-glow' });
    paths.push({ d: bez(stubA, stubB), cls: trunkCls + (anyAccepted ? ' thin' : '') });
    texts.push({ x: (last.r + edge) / 2, y: last.cy - 9, text: '→ outcomes' });

    // rejected-count annotation on Auth
    if (funnel.rejected > 0) {
      texts.push({
        x: auth.cx,
        y: auth.t - 8,
        text: `${funnel.rejected.toLocaleString()} rejected`,
        cls: 'pb-wire-count',
      });
    }

    setWires({ w: content.offsetWidth, h: content.offsetHeight, paths, texts });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, funnel.accepted, funnel.rejected, signature]);

  // Recompute wires on data change + ResizeObserver (content layout), never on
  // pan/zoom (offset geometry is scale-independent).
  useLayoutEffect(() => {
    draw();
    const content = contentRef.current;
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    };
    const ro = new ResizeObserver(schedule);
    if (content) ro.observe(content);
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [draw]);

  // Fit-to-view on first load and whenever the workstation scope changes. Driven
  // off the *measured* content size (wires.w, set only after a real layout
  // measurement) so we fit the full board, not a half-laid-out early frame.
  const fitKey = scope?.id || 'default';
  const lastFitKey = useRef(null);
  useLayoutEffect(() => {
    // a new scope re-enables one auto-fit even if the user zoomed the last one.
    if (lastFitKey.current !== fitKey) interacted.current = false;
  }, [fitKey]);
  useLayoutEffect(() => {
    if (!wires.w || interacted.current) return;
    if (lastFitKey.current === fitKey) return;
    lastFitKey.current = fitKey;
    const id = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(id);
  }, [wires.w, wires.h, fitKey, fit]);

  // ---- pan (pointer drag on canvas background only) -----------------------
  const pan = useRef(null);
  const [panning, setPanning] = useState(false);
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    // never start a pan from a node, stage card, link or the controls — those
    // keep their click / inspector behaviour.
    if (e.target.closest('.pb-node, .pb-stage, .pb-controls, a, button')) return;
    interacted.current = true;
    pan.current = { px: e.clientX, py: e.clientY, ox: view.x, oy: view.y, id: e.pointerId };
    setPanning(true);
    canvasRef.current?.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const p = pan.current;
    if (!p) return;
    setView((v) => ({ ...v, x: p.ox + (e.clientX - p.px), y: p.oy + (e.clientY - p.py) }));
  };
  const endPan = (e) => {
    if (!pan.current) return;
    canvasRef.current?.releasePointerCapture?.(e.pointerId);
    pan.current = null;
    setPanning(false);
  };

  // ---- wheel: ctrl/cmd + wheel zooms about the cursor; plain wheel is left to
  // the page (never hijacked). Non-passive so we can preventDefault only when
  // we actually zoom.
  useEffect(() => {
    const vp = canvasRef.current;
    if (!vp) return;
    const onWheel = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return; // plain wheel → page scrolls
      e.preventDefault();
      interacted.current = true;
      const rect = vp.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * 0.0015);
      setView((v) => {
        const k = clamp(v.k * factor, MIN_SCALE, MAX_SCALE);
        const ratio = k / v.k;
        const ax = e.clientX - rect.left;
        const ay = e.clientY - rect.top;
        return { k, x: ax - (ax - v.x) * ratio, y: ay - (ay - v.y) * ratio };
      });
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, []);

  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft') setView((v) => ({ ...v, x: v.x + PAN_STEP }));
    else if (e.key === 'ArrowRight') setView((v) => ({ ...v, x: v.x - PAN_STEP }));
    else if (e.key === 'ArrowUp') setView((v) => ({ ...v, y: v.y + PAN_STEP }));
    else if (e.key === 'ArrowDown') setView((v) => ({ ...v, y: v.y - PAN_STEP }));
    else if (e.key === '+' || e.key === '=') zoomByCenter(1.2);
    else if (e.key === '-' || e.key === '_') zoomByCenter(1 / 1.2);
    else return;
    interacted.current = true;
    e.preventDefault();
  };

  const stageSub = scope ? 'scoped view · engine on stg01' : null;
  const stageBody = {
    auth: (
      <>
        <div className="flex flex-col gap-1.5">
          <Meter label="accepted" value={funnel.accepted.toLocaleString()} />
          <Meter
            label="rejected (earlier)"
            value={funnel.rejected.toLocaleString()}
            tone={funnel.rejected ? 'crit' : undefined}
          />
        </div>
        {funnel.rejected ? (
          <div className="mt-2.5 text-[11px] text-destructive">
            {funnel.rejected.toLocaleString()} events rejected at the edge — auth / replay / schema
          </div>
        ) : null}
      </>
    ),
    normalize: (
      <>
        <div className="flex flex-col gap-1.5">
          <Meter label="ingested" value={funnel.ingested.toLocaleString()} />
          <Meter label="coalesced (flaps)" value={funnel.coalesced.toLocaleString()} />
          <Meter
            label="parse errors"
            value={funnel.parseErrors.toLocaleString()}
            tone={funnel.parseErrors ? 'crit' : undefined}
          />
        </div>
        <hr className="my-3 border-border" />
        <div className="text-[11px] leading-snug text-muted-foreground">
          Per-class breakdown is not exposed by this engine build; the pipeline normalizes to one
          unified schema before correlation.
        </div>
      </>
    ),
    correlate: (
      <>
        {/* The deterministic merge decision — the primary path. Weighted sum
            over the five dimensions vs the attach threshold, both live-tunable
            config, never overridden by any advisory capability. */}
        <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-primary/80">
          Decision · deterministic
        </div>
        <div className="mt-1.5 flex flex-col gap-1.5">
          {correlationDims.dimensions.map((d) => (
            <div
              key={d.key}
              className="grid grid-cols-[1fr_auto] gap-y-1 text-[11.5px] text-muted-foreground"
            >
              <span>{d.label}</span>
              <span className="font-mono font-semibold text-foreground">{d.weight.toFixed(2)}</span>
              <span className="col-span-2 h-[3px] rounded-sm bg-muted">
                <span
                  className="block h-full rounded-sm bg-primary"
                  style={{ width: `${Math.min(100, d.weight * 100)}%` }}
                />
              </span>
            </div>
          ))}
        </div>
        <div
          className="mt-2 flex items-baseline justify-between gap-2.5 text-[11.5px] text-muted-foreground"
          title="An event attaches when the weighted sum reaches this threshold — live-tunable via config, never overridden by advisory confidence"
        >
          <span>attach threshold</span>
          <span className="font-mono text-sm font-bold tabular-nums text-foreground">
            ≥ {attach.value.toFixed(2)}
          </span>
        </div>
        <hr className="my-3 border-border" />
        <div className="flex flex-col gap-1.5">
          <Meter label="correlated groups" value={funnel.correlatedGroups.toLocaleString()} />
          <Meter label="suppressed" value={funnel.suppressed.toLocaleString()} />
          <Meter label="promoted" value={`→ ${funnel.incidents} incidents`} tone="good" />
        </div>
        <hr className="my-3 border-border" />
        {/* Flagged engine capabilities, on/off from live API data presence
            only. All muted = the deterministic core alone — a correct state,
            not a degraded one. */}
        <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Engine capabilities
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1" aria-label="Correlation engine capabilities">
          {capabilities.map((c) => (
            <CapabilityChip key={c.key} chip={c} />
          ))}
        </div>
        {/* W1.3a — WHERE the engine's topology knowledge comes from. Every
            number is computed from the live /topology payload; the block hides
            only when that fetch failed. Zero atlas edges is an honest state. */}
        {knowledge.available ? (
          <>
            <hr className="my-3 border-border" />
            <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-violet-600 dark:text-violet-400">
              Knowledge source · Atlas
            </div>
            {knowledge.atlasCount ? (
              <div className="mt-1.5 flex flex-col gap-1 text-[11.5px] text-muted-foreground">
                <div className="flex items-baseline justify-between gap-2">
                  <span>edges by provenance</span>
                  <span className="font-mono text-foreground">
                    {knowledge.atlasCount} atlas-ratified · {knowledge.pinnedCount} pinned ·{' '}
                    {knowledge.observedCount} observed
                    <span className="text-muted-foreground"> (of {knowledge.total})</span>
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span>avg confidence · atlas edges</span>
                  <span className="font-mono text-foreground">
                    {Math.round(knowledge.avgAtlasConfidence * 100)}%
                  </span>
                </div>
                {knowledge.newestLastSeen ? (
                  <div className="flex items-baseline justify-between gap-2">
                    <span>newest Atlas observation</span>
                    <span className="font-mono text-foreground">
                      {ago(knowledge.newestLastSeen)}
                    </span>
                  </div>
                ) : null}
                {discoveryRefresh?.last_run_at ? (
                  <div className="flex items-baseline justify-between gap-2">
                    <span>last discovery refresh</span>
                    <span className="font-mono text-foreground">
                      {ago(discoveryRefresh.last_run_at)}
                      {typeof discoveryRefresh.last_stored === 'number'
                        ? ` · stored ${discoveryRefresh.last_stored}`
                        : ''}
                    </span>
                  </div>
                ) : null}
                <div className="text-[10px]">
                  confidence decays over the edge-TTL half-life
                  {knowledge.edgeTTLHours ? ` (TTL ${knowledge.edgeTTLHours}h)` : ''}
                </div>
              </div>
            ) : (
              <div className="mt-1.5 text-[11.5px] text-muted-foreground">
                no Atlas-derived edges ratified yet — proposals ratify into the graph via the
                discovery queue
              </div>
            )}
          </>
        ) : null}
      </>
    ),
  };
  const stageMeta = {
    auth: {
      kicker: 'Stage 1',
      title: 'Auth',
      sub: stageSub || 'per-source HMAC / bearer token · 5-min replay window',
      className: '',
    },
    normalize: { kicker: 'Stage 2', title: 'Normalize', sub: 'one schema · class rules' },
    correlate: {
      kicker: 'Stage 3',
      title: 'Correlate',
      sub:
        correlationDims.live || attach.live
          ? `weighted sum ≥ ${attach.value.toFixed(2)} · live config`
          : `weighted sum ≥ ${attach.value.toFixed(2)} · engine defaults`,
    },
  };

  return (
    <div className="pb-layout">
      <div
        ref={canvasRef}
        className={cn('pb-canvas', panning && 'is-panning')}
        role="application"
        aria-label="Pipeline canvas — drag to pan, ctrl/cmd + wheel to zoom, arrow keys to pan"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onKeyDown={onKeyDown}
      >
        <div
          ref={contentRef}
          className="pb-content"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
        >
          <svg
            className="pb-wires"
            viewBox={`0 0 ${wires.w} ${wires.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {wires.paths.map((p, i) => (
              <path key={i} d={p.d} className={p.cls} />
            ))}
            {wires.texts.map((t, i) => (
              <text key={i} x={t.x} y={t.y} textAnchor="middle" className={t.cls}>
                {t.text}
              </text>
            ))}
          </svg>

          {/* ---- senders ---- */}
          <section className="pb-col w-[292px]" aria-label="Senders">
            <h2 className="mb-2.5 ml-0.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              Senders
            </h2>
            <div>
              {GROUPS.map((g) => {
                const members = byGroup.get(g.id) || [];
                const isAws = g.id === 'aws';
                return (
                  <div
                    key={g.id}
                    className="pb-group mb-3.5 rounded-xl border border-border bg-card p-2 last:mb-0"
                  >
                    <div className="flex items-center gap-1.5 px-1.5 pb-1.5 pt-0.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                      <span>{g.label}</span>
                      <span className="font-mono font-semibold normal-case tracking-normal text-muted-foreground/80">
                        · {members.length}
                      </span>
                      {g.note ? (
                        <span className="ml-auto max-w-[150px] truncate text-[10px] font-medium normal-case tracking-normal text-muted-foreground/70">
                          {g.note}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => (isAws ? onOpenAws?.() : onAddSource?.(g.id))}
                        aria-label={isAws ? 'AWS onboarding' : `Add ${g.label} source`}
                        title={isAws ? 'AWS onboarding' : `Add ${g.label} source`}
                        className={cn(
                          'grid h-5 w-5 flex-none place-items-center rounded-md border border-border text-muted-foreground hover:border-primary hover:text-primary',
                          g.note ? '' : 'ml-auto'
                        )}
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    {members.map((node) => (
                      <Node
                        key={node.key}
                        node={node}
                        registerNode={registerNode}
                        onOpen={onOpenSource}
                      />
                    ))}
                    {!members.length ? (
                      <button
                        type="button"
                        onClick={() => (isAws ? onOpenAws?.() : onAddSource?.(g.id))}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-2 py-2 text-[12px] font-semibold text-muted-foreground hover:border-primary hover:text-primary"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add {g.label.toLowerCase()} source
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>

          {/* ---- stages on the centerline (ordered STAGE_IDS) ---- */}
          <div className="pb-stages" aria-label="Pipeline stages">
            {STAGE_IDS.map((id) => (
              <StageCard
                key={id}
                innerRef={registerStage(id)}
                kicker={stageMeta[id].kicker}
                title={stageMeta[id].title}
                sub={stageMeta[id].sub}
                className={stageMeta[id].className}
              >
                {stageBody[id]}
              </StageCard>
            ))}
          </div>
        </div>

        {/* ---- on-screen zoom / pan controls ---- */}
        <div className="pb-controls" role="group" aria-label="Canvas zoom controls">
          <button
            type="button"
            className="pb-ctl"
            aria-label="Zoom out"
            onClick={() => zoomByCenter(1 / 1.2)}
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="pb-readout" aria-live="polite" aria-label="Current zoom">
            {Math.round(view.k * 100)}%
          </span>
          <button
            type="button"
            className="pb-ctl"
            aria-label="Zoom in"
            onClick={() => zoomByCenter(1.2)}
          >
            <Plus className="h-4 w-4" />
          </button>
          <button type="button" className="pb-ctl" aria-label="Fit pipeline to view" onClick={fit}>
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="pb-ctl"
            aria-label="Reset zoom to 100%"
            onClick={() => setScaleCenter(1)}
          >
            100%
          </button>
        </div>
      </div>

      {/* ---- fixed outcomes rail (never moves when the canvas pans / zooms) ---- */}
      <aside className="pb-rail" aria-label="Outcomes">
        <div className="rounded-2xl border border-border bg-muted/20 p-4">
          <h2 className="mb-2.5 ml-0.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            Outcomes
          </h2>

          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2 rounded-xl border border-primary bg-primary/10 p-2.5">
              <div className="text-[10.5px] font-bold uppercase tracking-wide text-primary">
                Noise reduction {scope ? '· engine-wide' : ''}
              </div>
              <div className="font-mono text-[26px] font-bold leading-tight text-primary">
                {funnel.noise === undefined || funnel.noise === null ? '—' : pct(funnel.noise)}
              </div>
            </div>
            {[
              { k: scope ? 'Accepted (scoped)' : 'Accepted', v: funnel.accepted },
              { k: 'Ingested', v: funnel.ingested },
              { k: 'Suppressed', v: funnel.suppressed },
              { k: scope ? 'Incidents (scoped)' : 'Incidents', v: funnel.incidents },
              // Coverage-flag counters (PR-C2): only when the engine emits
              // them — the fields are omitempty, so absence hides the tiles
              // instead of showing a fabricated zero.
              ...(funnel.unclassified === null
                ? []
                : [
                    {
                      k: 'Unclassified',
                      v: funnel.unclassified,
                      warn: true,
                      title:
                        'Events whose class rules matched nothing — visible instead of silently scoring zero',
                    },
                  ]),
              ...(funnel.lowCoverage === null
                ? []
                : [
                    {
                      k: 'Low coverage',
                      v: funnel.lowCoverage,
                      warn: true,
                      title: 'Events with under 40% structurally reachable correlation weight',
                    },
                  ]),
            ].map((tile) => (
              <div
                key={tile.k}
                title={tile.title}
                className="rounded-xl border border-border bg-card p-2.5"
              >
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
                  {tile.k}
                </div>
                <div
                  className={cn(
                    'font-mono text-[19px] font-bold',
                    tile.warn && tile.v > 0 ? 'text-warning' : 'text-foreground'
                  )}
                >
                  {Number(tile.v).toLocaleString()}
                </div>
              </div>
            ))}
          </div>

          {/* learning layer — strictly advisory, so its whole panel renders in
              the secondary/muted treatment (dashed frame, muted heading) in
              deliberate contrast to the primary deterministic tiles above. It
              appears only when the engine actually emits advisory data or the
              discovery queue is reachable — an all-flags-off engine shows
              nothing here. */}
          {advisory || proposalsPending !== null ? (
            <div className="mt-3 rounded-xl border border-dashed border-border bg-card/60 p-3">
              <div className="mb-2 flex items-baseline gap-2">
                <h3 className="text-[12.5px] font-bold text-muted-foreground">Learning layer</h3>
                <span
                  className="ml-auto rounded border border-border bg-muted/60 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-muted-foreground"
                  title="Discovery and calibration never attach, split, or suppress an event — the deterministic weighted sum decides"
                >
                  advisory
                </span>
              </div>

              {advisory ? (
                <div className="mb-2">
                  <div className="mb-1 flex items-baseline justify-between text-[10.5px] text-muted-foreground">
                    <span className="font-bold uppercase tracking-wide">Confidence bands</span>
                    <span className="font-mono tabular-nums">
                      {advisory.scored}/{advisory.sampled} recent events
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    {[
                      { key: 'auto_merge', label: 'auto-merge' },
                      { key: 'suggest', label: 'suggest' },
                      { key: 'low', label: 'low' },
                    ].map((band) => (
                      <div
                        key={band.key}
                        className="flex items-center gap-2 text-[11.5px] text-muted-foreground"
                      >
                        <span className="w-[76px] flex-none">{band.label}</span>
                        <span className="h-[3px] flex-1 rounded-sm bg-muted">
                          <span
                            className="block h-full rounded-sm bg-primary/40"
                            style={{
                              width: `${
                                advisory.scored
                                  ? Math.round((advisory.bands[band.key] / advisory.scored) * 100)
                                  : 0
                              }%`,
                            }}
                          />
                        </span>
                        <span className="w-6 flex-none text-right font-mono font-semibold tabular-nums">
                          {advisory.bands[band.key]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {proposalsPending !== null ? (
                <div
                  className={cn(
                    'flex items-center gap-2 text-[11.5px] text-muted-foreground',
                    advisory && 'border-t border-border/60 pt-2'
                  )}
                >
                  <span>Pending rule proposals</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {proposalsPending}
                  </span>
                  {engine?.proposalsHref ? (
                    <Link
                      to={engine.proposalsHref}
                      className="ml-auto text-[11px] font-semibold text-primary hover:underline"
                    >
                      Review
                    </Link>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-2 text-[10px] leading-snug text-muted-foreground/80">
                Advisory only — merges are decided by the deterministic weighted sum above.
              </div>
            </div>
          ) : null}

          {/* open incidents */}
          <div className="mt-3 rounded-xl border border-border bg-card p-3">
            <div className="mb-2 flex items-baseline gap-2">
              <h3 className="text-[12.5px] font-bold text-foreground">Open incidents</h3>
              <span className="ml-auto font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                {funnel.openIncidents}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {openIncidentList.length ? (
                openIncidentList.map((i) => (
                  <Link
                    key={i.id}
                    to={`/signal/incidents/${i.id}`}
                    title={i.title}
                    className="grid grid-cols-[auto_1fr] items-baseline gap-x-2 rounded-lg border border-border bg-muted/40 px-2 py-1.5 hover:border-primary/60"
                  >
                    <span
                      className={cn(
                        'font-mono text-[10.5px] font-bold',
                        SEV_TONE[i.severity] || 'text-warning'
                      )}
                    >
                      {i.severity}
                    </span>
                    <span
                      className="pb-clamp2 text-[12.5px] font-semibold leading-snug text-foreground"
                      title={i.title || i.id}
                    >
                      {i.title || i.id}
                    </span>
                    <span className="col-start-2 font-mono text-[11px] text-muted-foreground">
                      {i.id} · {i.service}
                    </span>
                  </Link>
                ))
              ) : (
                <div className="py-1 text-[12px] text-muted-foreground">No open incidents.</div>
              )}
            </div>
          </div>

          {/* use-case workstations — compact switcher. Each use case has its own
              dedicated workstation, so the estate-overview rail shows one row per
              workstation (name · wired chip · receiving dot · open incidents) that
              switches to it on click, instead of stacking the full UC wiring
              cards. In a scoped workstation this lists the sibling workstations. */}
          {ucRows.length ? (
            <div className="mt-3 rounded-xl border border-border bg-card p-3">
              <div className="mb-2 flex items-baseline gap-2">
                <h3 className="text-[12.5px] font-bold text-foreground">
                  {scope ? 'Other use-case workstations' : 'Use-case workstations'}
                </h3>
                <span className="ml-auto font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                  {ucRows.length}
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                {ucRows.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onSwitchWorkstation?.(r.id)}
                    title={`Switch to workstation ${r.name} — ${r.receiving}/${r.total} receiving · ${r.incidents} open incident${r.incidents === 1 ? '' : 's'}`}
                    className="flex w-full items-center gap-2 rounded-lg border border-border bg-muted/40 px-2 py-1.5 text-left transition-colors hover:border-primary/60"
                  >
                    <span
                      className={cn('pb-led flex-none', LED_CLASS[r.tone])}
                      aria-label={
                        r.tone === 'good'
                          ? 'all members receiving'
                          : r.tone === 'warn'
                            ? 'some members receiving'
                            : 'no members receiving'
                      }
                    />
                    <span className="truncate text-[12.5px] font-semibold text-foreground">
                      {r.name}
                    </span>
                    <span
                      className={cn(
                        'ml-auto flex-none rounded px-1.5 py-px font-mono text-[10.5px] font-bold tabular-nums',
                        r.total > 0 && r.wired >= r.total
                          ? 'bg-success/15 text-success'
                          : 'bg-muted text-muted-foreground'
                      )}
                    >
                      {r.wired}/{r.total} wired
                    </span>
                    <span
                      className={cn(
                        'flex-none font-mono text-[11px] tabular-nums',
                        r.incidents > 0 ? 'text-warning' : 'text-muted-foreground'
                      )}
                      title="open incidents"
                    >
                      {r.incidents} inc
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
