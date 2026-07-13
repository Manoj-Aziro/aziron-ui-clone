import { describe, expect, it } from 'vitest';

import {
  computeStageStats,
  flowContextPeak,
  flowTokenTotals,
  flowUsageStatsByStage,
} from '../flowStats';

const usage = (tokensIn, tokensOut, cost) =>
  JSON.stringify({ apiProtocol: 'anthropic', tokensIn, tokensOut, cost });

const ev = (i, type, message, metadata) => ({
  id: String(i),
  occurred_at: `2026-06-17T00:00:${String(i).padStart(2, '0')}Z`,
  event_type: type,
  message,
  metadata,
});

describe('flowStats — flowUsageStatsByStage', () => {
  // Canvas one-runner mode: EVERY stage of the run streams on one pinned session, so session-keyed
  // stats collapse the whole build into a single entry (the Usage panel showed "1 stage" for an
  // 8-stage flow). The usage markers must be re-bucketed at the agent.flowStage node boundaries.
  it('slices a shared one-runner session into per-node usage buckets', () => {
    const events = [
      ev(0, 'agent.message', usage(100, 10, 0.01)), // before any boundary → entry stage
      ev(1, 'agent.flowStage', '▸ canvas_datasource', { node_id: 'canvas_datasource' }),
      ev(2, 'agent.message', usage(200, 20, 0.02)),
      ev(3, 'agent.flowStage', '▸ canvas_coder', { node_id: 'canvas_coder' }),
      ev(4, 'agent.message', usage(300, 30, 0.03)),
      ev(5, 'agent.message', usage(400, 40, 0.04)),
    ];
    const stages = [
      {
        id: 'r1',
        node_id: 'canvas_intent',
        session_id: 'shared',
        started_at: '2026-06-17T00:00:00Z',
      },
      {
        id: 'r2',
        node_id: 'canvas_datasource',
        session_id: 'shared',
        started_at: '2026-06-17T00:00:01Z',
      },
      {
        id: 'r3',
        node_id: 'canvas_coder',
        session_id: 'shared',
        started_at: '2026-06-17T00:00:03Z',
      },
    ];
    const byStage = flowUsageStatsByStage(stages, { shared: events });

    expect(Object.keys(byStage).sort()).toEqual([
      'canvas_coder',
      'canvas_datasource',
      'canvas_intent',
    ]);
    expect(byStage.canvas_intent.tokensIn).toBe(100);
    expect(byStage.canvas_datasource.tokensIn).toBe(200);
    expect(byStage.canvas_coder.tokensIn).toBe(700); // 300 + 400
    expect(byStage.canvas_coder.peakContext).toBe(400);

    const totals = flowTokenTotals(byStage);
    expect(totals.stages).toBe(3); // was 1 when keyed by session_id
    expect(totals.tokensIn).toBe(1000);
    expect(totals.tokensOut).toBe(100);
    expect(totals.cost).toBeCloseTo(0.1);

    const peak = flowContextPeak(byStage);
    expect(peak.perStage.map((s) => s.stage)).toEqual([
      'canvas_intent',
      'canvas_datasource',
      'canvas_coder',
    ]);
    expect(peak.maxPeak).toBe(400);
  });

  it('keeps legacy one-session-per-stage runs keyed by session with unchanged totals', () => {
    const eventsByStage = {
      's-coder': [ev(0, 'agent.message', usage(500, 50, 0.05))],
      's-qa': [ev(1, 'agent.message', usage(60, 6, 0.006))],
    };
    const stages = [
      { id: 'r1', node_id: 'coder', session_id: 's-coder' },
      { id: 'r2', node_id: 'qa', session_id: 's-qa' },
    ];
    const byStage = flowUsageStatsByStage(stages, eventsByStage);
    expect(Object.keys(byStage).sort()).toEqual(['s-coder', 's-qa']);
    // Identical to computing directly from each session's events (the pre-slice behavior).
    expect(byStage['s-coder']).toEqual(computeStageStats(eventsByStage['s-coder']));
    expect(flowTokenTotals(byStage).stages).toBe(2);
    expect(flowTokenTotals(byStage).tokensIn).toBe(560);
  });

  it('falls back to a single whole-session bucket when a shared session has no boundaries yet', () => {
    const events = [ev(0, 'agent.message', usage(100, 10, 0.01))];
    const stages = [
      {
        id: 'r1',
        node_id: 'canvas_intent',
        session_id: 'shared',
        started_at: '2026-06-17T00:00:00Z',
      },
      {
        id: 'r2',
        node_id: 'canvas_datasource',
        session_id: 'shared',
        started_at: '2026-06-17T00:00:01Z',
      },
    ];
    const byStage = flowUsageStatsByStage(stages, { shared: events });
    // partitionEventsByStageNode assigns pre-boundary events to the entry node.
    expect(Object.keys(byStage)).toEqual(['canvas_intent']);
    expect(flowTokenTotals(byStage).stages).toBe(1);
  });

  it('returns {} for no stages / no events', () => {
    expect(flowUsageStatsByStage([], {})).toEqual({});
    expect(flowUsageStatsByStage([{ id: 'r1', node_id: 'coder', session_id: 's1' }], {})).toEqual(
      {}
    );
  });
});
