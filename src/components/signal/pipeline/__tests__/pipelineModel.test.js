// The Stage 3 panel must render the ENGINE's correlation model, never an
// invented one: real dimension keys, live weights when config is available,
// and the engine's true shipped defaults otherwise. Capability chips likewise:
// "on" only from positive field presence (all new engine fields are omitempty
// and absent when the SIGNAL_CORRELATION_* flags are off).
import { describe, expect, it } from 'vitest';

import {
  ENGINE_DEFAULT_ATTACH,
  ENGINE_DEFAULT_WEIGHTS,
  ENGINE_DIMENSION_ORDER,
  advisoryBands,
  attachThreshold,
  correlationCapabilities,
  correlationDimensions,
  engineCapabilities,
  engineWeights,
} from '../pipelineModel';

describe('correlationDimensions', () => {
  it('uses the engine dimension vocabulary in canonical order', () => {
    expect(ENGINE_DIMENSION_ORDER.map((d) => d.key)).toEqual([
      'signature',
      'topology',
      'causal',
      'change',
      'temporal',
    ]);
  });

  it('falls back to the engine true defaults when config is unavailable', () => {
    const { live, dimensions } = correlationDimensions(null);
    expect(live).toBe(false);
    expect(dimensions.map((d) => d.weight)).toEqual([0.4, 0.25, 0.2, 0.1, 0.05]);
    expect(dimensions.map((d) => d.weight)).toEqual(
      ENGINE_DIMENSION_ORDER.map((d) => ENGINE_DEFAULT_WEIGHTS[d.key])
    );
  });

  it('renders live config weights when present (tuned engine)', () => {
    const { live, dimensions } = correlationDimensions({
      signature: 0.5,
      topology: 0.2,
      causal: 0.15,
      change: 0.1,
      temporal: 0.05,
    });
    expect(live).toBe(true);
    expect(dimensions.find((d) => d.key === 'signature').weight).toBe(0.5);
    expect(dimensions.find((d) => d.key === 'topology').weight).toBe(0.2);
  });

  it('merges partial/malformed live weights over defaults without inventing values', () => {
    const { live, dimensions } = correlationDimensions({ signature: 0.45, temporal: 'oops' });
    expect(live).toBe(true);
    expect(dimensions.find((d) => d.key === 'signature').weight).toBe(0.45);
    // Malformed entry falls back to the true default, not zero or garbage.
    expect(dimensions.find((d) => d.key === 'temporal').weight).toBe(0.05);
    expect(dimensions.find((d) => d.key === 'causal').weight).toBe(0.2);
  });
});

describe('engineWeights / attachThreshold', () => {
  it('digs weights out of a plain or enveloped config response', () => {
    const weights = { signature: 0.5 };
    expect(engineWeights({ weights })).toBe(weights);
    expect(engineWeights({ config: { weights } })).toBe(weights);
    expect(engineWeights(null)).toBeNull();
  });

  it('reports the live attach threshold when config carries it', () => {
    expect(attachThreshold({ attach_threshold: 0.72 })).toEqual({ value: 0.72, live: true });
    expect(attachThreshold({ config: { attach_threshold: 0.35 } })).toEqual({
      value: 0.35,
      live: true,
    });
  });

  it('falls back to the engine shipped default (0.60) when config is unavailable', () => {
    expect(attachThreshold(null)).toEqual({ value: ENGINE_DEFAULT_ATTACH, live: false });
    // 0 / garbage means "not loaded" — the legal engine range is 0.20–0.95.
    expect(attachThreshold({ attach_threshold: 0 })).toEqual({
      value: ENGINE_DEFAULT_ATTACH,
      live: false,
    });
    expect(attachThreshold({ attach_threshold: 'oops' }).live).toBe(false);
  });
});

describe('engineCapabilities', () => {
  const keys = (chips) => chips.map((c) => c.key);

  it('renders the full chip row all-off (flags-off engine: fields absent everywhere)', () => {
    const chips = engineCapabilities({ overview: {}, events: [], config: null });
    expect(keys(chips)).toEqual([
      'coverage',
      'ordered_chains',
      'proximity',
      'calibration',
      'index',
      'signature',
    ]);
    chips.forEach((chip) => expect(chip.on).toBe(false));
    // Exact-signature is the default MODE, not a missing capability.
    expect(chips.find((c) => c.key === 'signature').label).toBe('signature · exact');
  });

  it('detects coverage from overview counters or event fields', () => {
    expect(
      engineCapabilities({ overview: { unclassified: 4 } }).find((c) => c.key === 'coverage').on
    ).toBe(true);
    expect(
      engineCapabilities({ overview: { low_coverage: 1 } }).find((c) => c.key === 'coverage').on
    ).toBe(true);
    expect(
      engineCapabilities({ events: [{ coverage: 0.65 }] }).find((c) => c.key === 'coverage').on
    ).toBe(true);
    expect(
      engineCapabilities({ events: [{ low_coverage: true }] }).find((c) => c.key === 'coverage').on
    ).toBe(true);
  });

  it('detects graded proximity only from values the legacy scorer cannot emit', () => {
    const proximity = (events) =>
      engineCapabilities({ events }).find((c) => c.key === 'proximity').on;
    // Flag-off topology credit is exactly 1 (same service) or 0.9 (related).
    expect(proximity([{ dimensions: { topology: 1 } }, { dimensions: { topology: 0.9 } }])).toBe(
      false
    );
    expect(proximity([{ dimensions: { topology: 0.45 } }])).toBe(true);
    expect(proximity([{ dimensions: { topology_unknown: 1 } }])).toBe(true);
  });

  it('detects advisory calibration and template signature mode from event fields', () => {
    const chips = engineCapabilities({
      events: [{ confidence: 0.93, confidence_band: 'auto_merge', template_id: 'tpl-9' }],
    });
    const calibration = chips.find((c) => c.key === 'calibration');
    expect(calibration.on).toBe(true);
    expect(calibration.advisory).toBe(true);
    const signature = chips.find((c) => c.key === 'signature');
    expect(signature.on).toBe(true);
    expect(signature.label).toBe('signature · template');
  });

  it('never lights ordered chains or the O(k) index in fallback mode — they emit no API field', () => {
    const chips = engineCapabilities({
      overview: { unclassified: 9, low_coverage: 3 },
      events: [
        {
          coverage: 0.2,
          confidence: 0.8,
          confidence_band: 'suggest',
          template_id: 't',
          dimensions: { topology: 0.3, topology_unknown: 1 },
        },
      ],
      config: { windows: { chain_window_sec: 300 } },
    });
    const ordered = chips.find((c) => c.key === 'ordered_chains');
    const index = chips.find((c) => c.key === 'index');
    expect(ordered.on).toBe(false);
    expect(ordered.observable).toBe(false);
    // The live chain window still grounds the chip's explanation.
    expect(ordered.detail).toContain('300s');
    expect(index.on).toBe(false);
    expect(index.observable).toBe(false);
    chips.forEach((chip) => expect(chip.source).toBe('observed'));
  });

  it('treats /meta correlation_capabilities as authoritative — ordered chains and index can light', () => {
    const chips = engineCapabilities({
      meta: {
        correlation_capabilities: {
          index: true,
          coverage: true,
          ordered_chains: true,
          proximity: true,
          calibration: true,
          signature_mode: 'template',
        },
      },
      events: [],
      config: { windows: { chain_window_sec: 300 } },
    });
    chips.forEach((chip) => {
      expect(chip.on).toBe(true);
      expect(chip.source).toBe('reported');
      expect(chip.observable).toBe(true);
    });
    expect(chips.find((c) => c.key === 'ordered_chains').detail).toContain('300s');
    expect(chips.find((c) => c.key === 'signature').label).toBe('signature · template');
  });

  it('lets reported-off flags override stale event evidence', () => {
    // Persisted events keep stamped fields after a flag is turned off — the
    // engine's reported state wins over field presence.
    const chips = engineCapabilities({
      meta: {
        correlation_capabilities: {
          index: false,
          coverage: false,
          ordered_chains: false,
          proximity: false,
          calibration: false,
          signature_mode: 'exact',
        },
      },
      overview: { unclassified: 9 },
      events: [
        {
          coverage: 0.2,
          confidence: 0.8,
          confidence_band: 'suggest',
          template_id: 't',
          dimensions: { topology: 0.3, topology_unknown: 1 },
        },
      ],
    });
    chips.forEach((chip) => {
      expect(chip.on).toBe(false);
      expect(chip.source).toBe('reported');
    });
    expect(chips.find((c) => c.key === 'signature').label).toBe('signature · exact');
  });

  it('falls back to presence detection when meta lacks correlation_capabilities', () => {
    expect(correlationCapabilities(null)).toBeNull();
    expect(correlationCapabilities({ instance_id: 'stg01' })).toBeNull();
    const chips = engineCapabilities({
      meta: { instance_id: 'stg01' },
      events: [{ coverage: 0.65 }],
    });
    expect(chips.find((c) => c.key === 'coverage').on).toBe(true);
    expect(chips.find((c) => c.key === 'coverage').source).toBe('observed');
  });
});

describe('advisoryBands', () => {
  it('is null when no event carries advisory confidence (calibration off)', () => {
    expect(advisoryBands(null)).toBeNull();
    expect(advisoryBands([])).toBeNull();
    expect(advisoryBands([{ event_id: 'e1', score: 0.8 }])).toBeNull();
  });

  it('buckets scored events into auto_merge / suggest / low', () => {
    const summary = advisoryBands([
      { confidence: 0.95, confidence_band: 'auto_merge' },
      { confidence: 0.6, confidence_band: 'suggest' },
      // Current engines emit the explicit low band…
      { confidence: 0.3, confidence_band: 'low' },
      // …older builds omitted it below the suggest threshold — still low.
      { confidence: 0.2 },
      { event_id: 'unscored' },
    ]);
    expect(summary.sampled).toBe(5);
    expect(summary.scored).toBe(4);
    expect(summary.bands).toEqual({ auto_merge: 1, suggest: 1, low: 2 });
  });
});

// ── atlasKnowledge — the Correlate card's "Knowledge source · Atlas" numbers ──
import { atlasKnowledge } from '../pipelineModel';

describe('atlasKnowledge', () => {
  const edge = (overrides) => ({
    service: 'a',
    depends_on: 'b',
    source: 'atlas',
    observed: true,
    pinned: false,
    confidence: 0.8,
    last_seen: '2026-07-21T09:00:00Z',
    ...overrides,
  });

  it('is unavailable when topology was not fetched or failed', () => {
    expect(atlasKnowledge(null)).toEqual({ available: false });
    expect(atlasKnowledge({})).toEqual({ available: false });
  });

  it('counts provenance and averages confidence over atlas edges only', () => {
    const result = atlasKnowledge({
      edges: [
        edge({ confidence: 0.9, last_seen: '2026-07-21T09:00:00Z' }),
        edge({ confidence: 0.7, last_seen: '2026-07-21T10:00:00Z' }),
        edge({ source: 'config', pinned: true, observed: false, confidence: 1 }),
        edge({ source: 'runtime', confidence: 0.4 }),
      ],
    });
    expect(result.available).toBe(true);
    expect(result.total).toBe(4);
    expect(result.atlasCount).toBe(2);
    expect(result.pinnedCount).toBe(1);
    expect(result.observedCount).toBe(3);
    expect(result.avgAtlasConfidence).toBeCloseTo(0.8);
    expect(result.newestLastSeen).toBe('2026-07-21T10:00:00.000Z');
  });

  it('reports an honest zero when the graph has no atlas edges', () => {
    const result = atlasKnowledge({ edges: [edge({ source: 'runtime' })] });
    expect(result.available).toBe(true);
    expect(result.atlasCount).toBe(0);
    expect(result.avgAtlasConfidence).toBeNull();
    expect(result.newestLastSeen).toBeNull();
  });

  it('passes edge_ttl_hours through only when serialized (G2)', () => {
    expect(atlasKnowledge({ edges: [] }).edgeTTLHours).toBeNull();
    expect(atlasKnowledge({ edges: [], edge_ttl_hours: 720 }).edgeTTLHours).toBe(720);
  });
});
