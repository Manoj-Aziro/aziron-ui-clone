// pipelineModel — shared, non-component logic for the live pipeline board,
// ported from the proto's GROUPS / CATALOG grouping and node status/wire
// semantics (ux-option-d-combined.html renderSenders + draw). Kept out of the
// component file so Fast Refresh stays happy and the scoped board can reuse it.

export const GROUPS = [
  { id: 'obs', label: 'Observability' },
  {
    id: 'aws',
    label: 'AWS',
    note: 'one shared token per workstation · CloudFormation per region',
  },
  { id: 'k8s', label: 'Kubernetes' },
  { id: 'cicd', label: 'CI / CD' },
  { id: 'intake', label: 'Intake', note: 'declares incidents — not telemetry' },
];

// Source-key → sender group, mirroring the proto CATALOG `group` field.
export const SOURCE_GROUP = {
  grafana: 'obs',
  prometheus: 'obs',
  datadog: 'obs',
  cloudwatch: 'aws',
  cloudtrail: 'aws',
  eventbridge: 'aws',
  fluentbit: 'k8s',
  eks: 'k8s',
  jenkins: 'cicd',
  slack: 'intake',
  teams: 'intake',
  jira: 'intake',
};

const INTAKE_KEYS = new Set(['slack', 'teams', 'jira']);

export function isIntakeSource(source) {
  return source?.kind === 'intake' || INTAKE_KEYS.has(source?.key);
}

export function groupOf(source) {
  if (isIntakeSource(source)) return 'intake';
  return SOURCE_GROUP[source?.key] || 'obs';
}

// One board node's live state. status drives the LED + text chip; wire drives
// the SVG flow line. Never color-only — both are always present.
//   receiving  → good  / live (or live-low for low volume)
//   waiting    → warn  / wait
//   no-cred    → crit  / nocred
//   not enabled/idle → idle / idle
export function deriveNode(source, stats, instances) {
  const accepted = source?.accepted || 0;
  const rejected = source?.rejected || 0;
  const intake = isIntakeSource(source);
  const lastSeen = stats?.last_seen || source?.last_accepted || null;
  // Non-default instance ids for the sender node's instance chips (multi-workspace,
  // PR5). Prefer a fetched instance list; fall back to the additive instance_count.
  const extraInstances = Array.isArray(instances)
    ? instances.map((i) => i.instance_id || i.instance).filter((id) => id && id !== 'default')
    : [];
  const instanceCount = Number(
    source?.instance_count || (extraInstances.length ? extraInstances.length + 1 : 1)
  );

  let status = 'idle';
  let statusText = 'idle';
  let wire = 'idle';

  if (!source?.enabled) {
    status = 'idle';
    statusText = 'disabled';
    wire = 'idle';
  } else if (stats) {
    status = 'good';
    statusText = 'receiving';
    wire = accepted > 0 && accepted < 100 ? 'live-low' : 'live';
  } else if (source?.has_secret || source?.has_token) {
    status = 'warn';
    statusText = 'waiting for first event';
    wire = 'wait';
  } else {
    status = 'crit';
    statusText = 'no credential';
    wire = 'nocred';
  }

  // Intake sources are the declare/adopt bypass lane — no telemetry wire.
  if (intake) wire = null;

  return {
    key: source.key,
    name: source.name || source.key,
    group: groupOf(source),
    intake,
    enabled: source?.enabled !== false,
    accepted,
    rejected,
    lastSeen,
    status,
    statusText,
    wire,
    hasCredential: Boolean(source?.has_secret || source?.has_token),
    configurationUnavailable: Boolean(source?.configurationUnavailable),
    instances: extraInstances,
    instanceCount,
  };
}

export function buildGroups(sources, sourceStats, scopeKeys, instancesBySource) {
  const scope = scopeKeys ? new Set(scopeKeys) : null;
  const nodes = (sources || [])
    .filter((s) => !scope || scope.has(s.key))
    .map((s) => deriveNode(s, sourceStats?.[s.key], instancesBySource?.[s.key]));
  const byGroup = new Map(GROUPS.map((g) => [g.id, []]));
  nodes.forEach((n) => {
    if (!byGroup.has(n.group)) byGroup.set(n.group, []);
    byGroup.get(n.group).push(n);
  });
  return { nodes, byGroup };
}

// Ordered pipeline stages, placed left→right on the canvas centerline. Future
// stages (e.g. 'enrich', 'dedup') just append here and the board — nodes, trunk
// wires and the outcomes stub — scales to them with no layout changes.
export const STAGE_IDS = ['auth', 'normalize', 'correlate'];

// The engine's five correlation dimensions, in canonical order, using the
// engine's own vocabulary (root-cause signature, topology, causal chain,
// change anchor, temporal proximity — internal/correlate/engine.go). The board
// renders LIVE weights from GET /api/v1/signal/config whenever available;
// ENGINE_DEFAULT_WEIGHTS is only the fallback while config is loading or
// unavailable, and it mirrors the engine's real shipped defaults — the display
// must never invent dimension names or numbers.
export const ENGINE_DIMENSION_ORDER = [
  { key: 'signature', label: 'root-cause signature' },
  { key: 'topology', label: 'topology / dependency' },
  { key: 'causal', label: 'causal chain' },
  { key: 'change', label: 'change anchor' },
  { key: 'temporal', label: 'temporal proximity' },
];

export const ENGINE_DEFAULT_WEIGHTS = {
  signature: 0.4,
  topology: 0.25,
  causal: 0.2,
  change: 0.1,
  temporal: 0.05,
};

// correlationDimensions merges live config weights over the engine defaults.
// `live` reports whether ANY live weight was applied so the board can label
// the panel honestly ("live config" vs "engine defaults").
export function correlationDimensions(weights) {
  const liveValue = (key) => {
    const value = Number(weights?.[key]);
    return Number.isFinite(value) && value >= 0 ? value : null;
  };
  const live = ENGINE_DIMENSION_ORDER.some((d) => liveValue(d.key) !== null);
  return {
    live,
    dimensions: ENGINE_DIMENSION_ORDER.map((d) => ({
      ...d,
      weight: liveValue(d.key) ?? ENGINE_DEFAULT_WEIGHTS[d.key],
    })),
  };
}

// ---- Stage 3 · Correlate — live engine model --------------------------------
// The merge DECISION is, by locked product decision (L1 — deterministic core),
// the explainable weighted sum over the five dimensions above compared against
// the attach threshold; both are live-tunable via PUT /api/v1/config. The
// upgraded engine's capabilities (coverage, ordered chains, graded topology
// proximity, calibrated confidence, O(k) indexing, template signatures) all
// ship behind default-off SIGNAL_CORRELATION_* flags and are either scale-only
// or ADVISORY — they never change which incident an event attaches to.
//
// Chip-state sources, in order of authority:
//   1. GET /api/v1/signal/meta `correlation_capabilities` — the engine's own
//      latched flag states (+ signature mode). Authoritative when present,
//      including over contradicting event fields (older persisted events keep
//      their stamped fields after a flag is turned off).
//   2. Fallback for engine builds that predate that surface: presence of the
//      fields each capability emits (all omitempty — absent when off). In this
//      mode ordered chains and the O(k) index can never light (they are
//      decision-invariant and emit no field), and "on" is asserted only on
//      positive evidence — which is exactly correct for a flags-off engine.

// The engine's shipped attach-threshold default (config.go: AttachThreshold
// falls back to 0.60). Display-only fallback while config is unavailable.
export const ENGINE_DEFAULT_ATTACH = 0.6;

const hasNumber = (value) => typeof value === 'number' && Number.isFinite(value);

// engineWeights digs the weights object out of a GET /api/v1/signal/config
// response (tolerating an envelope), for correlationDimensions above.
export function engineWeights(config) {
  return config?.weights || config?.config?.weights || null;
}

// attachThreshold returns the live attach threshold from config, or the
// engine's real shipped default with live=false so the card labels itself
// honestly. Legal engine range is 0.20–0.95, so 0/absent means "not loaded".
export function attachThreshold(config) {
  const value = Number(config?.attach_threshold ?? config?.config?.attach_threshold);
  if (Number.isFinite(value) && value > 0) return { value, live: true };
  return { value: ENGINE_DEFAULT_ATTACH, live: false };
}

// correlationCapabilities extracts the engine-reported flag latches from a
// GET /api/v1/signal/meta response: {index, coverage, ordered_chains,
// proximity, calibration: bool, signature_mode: "exact"|"template"}. Null on
// older engine builds without the surface (⇒ presence-detection fallback).
export function correlationCapabilities(meta) {
  const caps = meta?.correlation_capabilities;
  return caps && typeof caps === 'object' ? caps : null;
}

// engineCapabilities derives the Stage 3 capability-chip row. With an
// engine-reported `correlation_capabilities` object (via `meta`) the booleans
// drive every chip — including ordered chains and the O(k) index, which emit
// no event-visible field — and override contradicting event evidence (stale
// stamped fields survive a flag turning off). Without it, detection falls back
// to strict field presence:
//   coverage     — overview `unclassified`/`low_coverage` counters or event
//                  `coverage`/`low_coverage` fields (omitempty when off).
//   proximity    — event `dimensions.topology_unknown`, or a graded
//                  `dimensions.topology` value: the flag-off scorer only ever
//                  emits exactly 1 (same service) or 0.9 (related).
//   calibration  — event `confidence`/`confidence_band` (advisory only).
//   signature    — event `template_id`/`template_phrase` ⇒ template mode;
//                  otherwise the exact-signature default (a mode, not a gap).
//   ordered chains, O(k) index — no observable field (decision-invariant), so
//                  their chips can only ever show the muted state;
//                  `observable:false` marks that fallback-mode limit.
export function engineCapabilities({ overview, events, config, meta } = {}) {
  const reported = correlationCapabilities(meta);
  const evs = Array.isArray(events) ? events : [];
  const coverageOn = reported
    ? reported.coverage === true
    : hasNumber(overview?.unclassified) ||
      hasNumber(overview?.low_coverage) ||
      evs.some((e) => hasNumber(e?.coverage) || e?.low_coverage === true);
  const orderedChainsOn = reported ? reported.ordered_chains === true : false;
  const proximityOn = reported
    ? reported.proximity === true
    : evs.some((e) => {
        const dims = e?.dimensions;
        if (!dims || typeof dims !== 'object') return false;
        if (hasNumber(dims.topology_unknown)) return true;
        return hasNumber(dims.topology) && dims.topology !== 1 && dims.topology !== 0.9;
      });
  const calibrationOn = reported
    ? reported.calibration === true
    : evs.some((e) => hasNumber(e?.confidence) || Boolean(e?.confidence_band));
  const indexOn = reported ? reported.index === true : false;
  const templateMode = reported
    ? reported.signature_mode === 'template'
    : evs.some((e) => Boolean(e?.template_id || e?.template_phrase));
  const chainWindowSec = Number(
    config?.windows?.chain_window_sec ?? config?.config?.windows?.chain_window_sec
  );
  const chainWindow =
    Number.isFinite(chainWindowSec) && chainWindowSec > 0 ? `${chainWindowSec}s` : 'live-tunable';
  const source = reported ? 'reported' : 'observed';
  const sourceNote = reported
    ? 'Engine-reported flag state (GET /meta).'
    : 'Derived from live data presence — this engine build does not report flag state.';

  return [
    {
      key: 'coverage',
      label: 'coverage',
      on: coverageOn,
      source,
      observable: true,
      detail: `${
        coverageOn
          ? 'On — events carry structural coverage (0–1 reachable weight) and low-coverage marking; silent-zero events are visible.'
          : reported
            ? 'Off — SIGNAL_CORRELATION_COVERAGE is disabled on this engine.'
            : 'Off / not observed — no coverage fields in live data (SIGNAL_CORRELATION_COVERAGE off, or no events yet).'
      } ${sourceNote}`,
    },
    {
      key: 'ordered_chains',
      label: 'ordered chains',
      on: orderedChainsOn,
      source,
      observable: Boolean(reported),
      detail: `${
        orderedChainsOn
          ? `On — causal credit requires an ordered class subsequence inside the live chain window (${chainWindow}).`
          : reported
            ? `Off — SIGNAL_CORRELATION_ORDERED_CHAINS is disabled; causal credit is the classic unordered class match (chain window ${chainWindow}).`
            : `When enabled, causal credit requires an ordered class subsequence inside the live chain window (${chainWindow}). Decision-shape only — this flag emits no API field, so the chip cannot light from data.`
      } ${sourceNote}`,
    },
    {
      key: 'proximity',
      label: 'graded proximity',
      on: proximityOn,
      source,
      observable: true,
      detail: `${
        proximityOn
          ? 'On — topology credit is graded by hop distance and edge freshness; unknown services score on a co-occurrence prior instead of zero.'
          : reported
            ? 'Off — SIGNAL_CORRELATION_PROXIMITY is disabled; topology credit is the classic related/same-service step.'
            : 'Off / not observed — topology credit is the classic related/same-service step (SIGNAL_CORRELATION_PROXIMITY off, or no graded values seen).'
      } ${sourceNote}`,
    },
    {
      key: 'calibration',
      label: 'calibration',
      on: calibrationOn,
      source,
      observable: true,
      advisory: true,
      detail: `${
        calibrationOn
          ? 'On, advisory only — events carry a calibrated P(same-incident) and band. It never attaches, splits, or suppresses; the deterministic sum decides.'
          : reported
            ? 'Off — SIGNAL_CORRELATION_CALIBRATION is disabled; no advisory confidence is emitted.'
            : 'Off / not observed — no advisory confidence fields in live data (SIGNAL_CORRELATION_CALIBRATION off, or no events yet).'
      } ${sourceNote}`,
    },
    {
      key: 'index',
      label: 'O(k) index',
      on: indexOn,
      source,
      observable: Boolean(reported),
      detail: `${
        indexOn
          ? 'On — candidate lookup is an inverted index proven byte-identical to the full scan (scale-only, decision-invariant).'
          : reported
            ? 'Off — SIGNAL_CORRELATION_INDEX is disabled; candidates come from the full scan.'
            : 'When enabled, candidate lookup is an inverted index proven byte-identical to the full scan. Scale-only — no API field exists, so the chip cannot light from data.'
      } ${sourceNote}`,
    },
    {
      key: 'signature',
      label: templateMode ? 'signature · template' : 'signature · exact',
      on: templateMode,
      source,
      observable: true,
      detail: `${
        templateMode
          ? 'Template signature mode — tenant-isolated log templates with deterministic near-match (SIGNAL_SIGNATURE_MODE=template).'
          : 'Exact signature mode — the default, byte-exact root-cause signature (SIGNAL_SIGNATURE_MODE=exact).'
      } ${sourceNote}`,
    },
  ];
}

// advisoryBands summarizes the calibrated confidence bands across a recent
// event sample. Returns null when NO event carries advisory confidence (flag
// off) so the panel disappears instead of implying missing data. Current
// engines emit the explicit closed vocabulary auto_merge|suggest|low; older
// builds omitted the band below the suggest threshold, so a scored event
// without a band still buckets as low (back-compat).
export function advisoryBands(events) {
  const evs = Array.isArray(events) ? events : [];
  const scored = evs.filter((e) => hasNumber(e?.confidence) || Boolean(e?.confidence_band));
  if (!scored.length) return null;
  const bands = { auto_merge: 0, suggest: 0, low: 0 };
  scored.forEach((e) => {
    const band =
      e.confidence_band === 'auto_merge' || e.confidence_band === 'suggest'
        ? e.confidence_band
        : 'low';
    bands[band] += 1;
  });
  return { sampled: evs.length, scored: scored.length, bands };
}

// atlasKnowledge summarizes WHERE the correlation engine's topology knowledge
// comes from, over the live GET /topology payload. `source === 'atlas'` marks
// edges written by the ratified-proposals pipeline (the engine stamps that
// source on dispatch); pinned/observed are the operator/provider provenances.
// Returns { available: false } when topology was not fetched or failed — the
// board then hides the block entirely. A loaded graph with zero atlas edges is
// an HONEST ZERO (`atlasCount: 0`), rendered as such, never hidden.
export function atlasKnowledge(topology) {
  const edges = topology?.edges;
  if (!Array.isArray(edges)) return { available: false };
  let atlasCount = 0;
  let pinnedCount = 0;
  let observedCount = 0;
  let atlasConfidenceSum = 0;
  let newestLastSeen = null;
  for (const edge of edges) {
    if (edge?.pinned) pinnedCount += 1;
    else if (edge?.observed) observedCount += 1;
    if (edge?.source === 'atlas') {
      atlasCount += 1;
      const confidence = Number(edge.confidence);
      if (Number.isFinite(confidence)) atlasConfidenceSum += confidence;
      const seen = Date.parse(edge.last_seen || '');
      if (Number.isFinite(seen) && (newestLastSeen === null || seen > newestLastSeen)) {
        newestLastSeen = seen;
      }
    }
  }
  return {
    available: true,
    total: edges.length,
    atlasCount,
    pinnedCount,
    observedCount,
    avgAtlasConfidence: atlasCount ? atlasConfidenceSum / atlasCount : null,
    newestLastSeen: newestLastSeen === null ? null : new Date(newestLastSeen).toISOString(),
    edgeTTLHours: Number.isFinite(Number(topology?.edge_ttl_hours))
      ? Number(topology.edge_ttl_hours)
      : null,
  };
}
