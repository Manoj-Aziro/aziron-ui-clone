import { describe, expect, it } from 'vitest';

import {
  classifySecurityScanEvent,
  deriveScanPhases,
  eventsFromSseFrame,
  formatElapsedClock,
  formatPhaseDuration,
  scanElapsedMs,
  securityHeroState,
} from '@/pages/Security/securityTimeline';

const at = (seconds) => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString();

const RUN_EVENTS = [
  { id: '1', event_type: 'session.created', title: 'Session created', created_at: at(0) },
  { id: '2', title: 'Runner claimed the job', created_at: at(4) },
  { id: '3', event_type: 'security.scan.started', title: 'Scan started', created_at: at(10) },
  { id: '4', title: 'Running gitleaks secret sweep', created_at: at(20) },
  { id: '5', event_type: 'llm.started', title: 'AI triage started', created_at: at(40) },
  { id: '6', event_type: 'security.scan.completed', title: 'Scan completed', created_at: at(70) },
];

describe('classifySecurityScanEvent', () => {
  it('maps namespaced event types onto phases', () => {
    expect(classifySecurityScanEvent({ event_type: 'session.created' })).toBe('prepare');
    expect(classifySecurityScanEvent({ event_type: 'security.scan.started' })).toBe('scan');
    expect(classifySecurityScanEvent({ event_type: 'llm.completed' })).toBe('triage');
    expect(classifySecurityScanEvent({ event_type: 'security.scan.completed' })).toBe('report');
  });

  it('recognizes scanner names in free-text events', () => {
    expect(classifySecurityScanEvent({ title: 'Running trivy dependency scan' })).toBe('scan');
  });

  it('keeps scanner mentions inside terminal events in the report phase', () => {
    expect(
      classifySecurityScanEvent({
        event_type: 'security.scan.completed',
        message: 'gitleaks + trivy finished',
      })
    ).toBe('report');
  });

  it('returns empty for events with no phase signal', () => {
    expect(classifySecurityScanEvent({ event_type: 'custom', title: 'Something odd' })).toBe('');
  });
});

describe('deriveScanPhases', () => {
  it('groups a full run into the four phases with done states', () => {
    const phases = deriveScanPhases(RUN_EVENTS, { status: 'completed' });
    expect(phases.map((phase) => phase.key)).toEqual(['prepare', 'scan', 'triage', 'report']);
    expect(phases.map((phase) => phase.events.length)).toEqual([2, 2, 1, 1]);
    expect(phases.every((phase) => phase.state === 'done')).toBe(true);
  });

  it('marks the last populated phase running while the scan is active', () => {
    const phases = deriveScanPhases(RUN_EVENTS.slice(0, 4), { status: 'running' });
    expect(phases.find((phase) => phase.key === 'scan').state).toBe('running');
    expect(phases.find((phase) => phase.key === 'triage').state).toBe('pending');
    expect(phases.find((phase) => phase.key === 'report').state).toBe('pending');
  });

  it('keeps unmatched events with the currently open phase', () => {
    const phases = deriveScanPhases(
      [
        { event_type: 'security.scan.started', created_at: at(0) },
        { title: 'chatter with no phase signal', created_at: at(1) },
      ],
      { status: 'running' }
    );
    expect(phases.find((phase) => phase.key === 'scan').events).toHaveLength(2);
  });

  it('marks the failing phase failed on a failed scan', () => {
    const phases = deriveScanPhases(RUN_EVENTS.slice(0, 4), { status: 'failed' });
    expect(phases.find((phase) => phase.key === 'scan').state).toBe('failed');
  });

  it('completes every phase for a finished scan that emitted no late events', () => {
    const phases = deriveScanPhases(RUN_EVENTS.slice(0, 3), { status: 'completed' });
    expect(phases.find((phase) => phase.key === 'report').state).toBe('done');
  });

  it('computes phase durations from event timestamps', () => {
    const phases = deriveScanPhases(RUN_EVENTS, { status: 'completed' });
    const prepare = phases.find((phase) => phase.key === 'prepare');
    // prepare runs from its first event until the scan phase opens (0s → 10s).
    expect(prepare.durationMs).toBe(10_000);
  });
});

describe('securityHeroState', () => {
  it('describes the running phase while a scan is active', () => {
    const hero = securityHeroState(RUN_EVENTS.slice(0, 4), { status: 'running' });
    expect(hero.title).toBe('Scanning repository');
    expect(hero.phaseKey).toBe('scan');
  });

  it('reports completion once the scan finishes', () => {
    const hero = securityHeroState(RUN_EVENTS, { status: 'completed', summary: 'All clear' });
    expect(hero.title).toBe('Scan complete');
    expect(hero.subline).toBe('All clear');
  });

  it('shows a waiting state before the first event arrives', () => {
    const hero = securityHeroState([], { status: 'queued' });
    expect(hero.title).toBe('Starting security scan');
  });
});

describe('eventsFromSseFrame', () => {
  it('unwraps batched frames', () => {
    const frame = { data: JSON.stringify({ events: [{ id: 'a' }, { id: 'b' }] }) };
    expect(eventsFromSseFrame(frame)).toHaveLength(2);
  });

  it('wraps single-event frames and stamps a timestamp', () => {
    const [event] = eventsFromSseFrame({
      type: 'flow_event',
      data: JSON.stringify({ title: 'Scan started' }),
    });
    expect(event.title).toBe('Scan started');
    expect(event.event_type).toBe('flow_event');
    expect(event.created_at).toBeTruthy();
  });

  it('returns empty for malformed frames', () => {
    expect(eventsFromSseFrame({ data: 'not json{' })).toEqual([]);
    expect(eventsFromSseFrame(null)).toEqual([]);
  });
});

describe('duration formatting', () => {
  it('formats phase durations at second/minute/hour granularity', () => {
    expect(formatPhaseDuration(9_000)).toBe('9s');
    expect(formatPhaseDuration(95_000)).toBe('1m 35s');
    expect(formatPhaseDuration(3_660_000)).toBe('1h 1m');
  });

  it('formats the elapsed clock', () => {
    expect(formatElapsedClock(65_000)).toBe('1:05');
    expect(formatElapsedClock(3_725_000)).toBe('1:02:05');
  });

  it('derives elapsed ms from scan timestamps', () => {
    expect(scanElapsedMs({ status: 'completed', started_at: at(0), finished_at: at(90) })).toBe(
      90_000
    );
    expect(scanElapsedMs({ status: 'running', started_at: at(0) }, Date.parse(at(30)))).toBe(
      30_000
    );
  });
});
