// Turns a security-scan session's raw event feed (persisted history + SSE frames) into the
// phase-grouped timeline the Security pages render: prepare → scan → triage → report. Pure data
// (no JSX) so the timeline component, the live hero band, and tests share one classifier —
// mirrors src/lib/pulseTimeline.js, which handles the per-event summarization we reuse.

export const SECURITY_SCAN_PHASES = [
  {
    key: 'prepare',
    label: 'Prepare',
    hint: 'Queue the scan, claim a runner, and check out the repository.',
  },
  {
    key: 'scan',
    label: 'Scan',
    hint: 'Scanners sweep the code, dependencies, and configuration.',
  },
  {
    key: 'triage',
    label: 'AI triage',
    hint: 'Findings are normalized and reviewed for false positives.',
  },
  {
    key: 'report',
    label: 'Report',
    hint: 'Results are persisted, scored, and summarized.',
  },
];

const PHASE_INDEX = Object.fromEntries(SECURITY_SCAN_PHASES.map((phase, i) => [phase.key, i]));

// Known scanner binaries — seeing one in an event pins it to the scan phase regardless of wording.
const SCANNER_NAMES =
  /\b(gitleaks|trufflehog|semgrep|opengrep|trivy|grype|zap|nuclei|bandit|checkov|osv[- ]?scanner|syft|kics)\b/i;

// Ordered later-phase-first so an event that could match two phases lands in the later one
// (e.g. "security.scan.completed" mentions scanning but marks the report phase).
const PHASE_MARKERS = [
  {
    key: 'report',
    type: /^security\.scan\.(completed|partial|failed|persist|persist_failed|summary)/i,
    text: /\b(persist(ed|ing)?|summary|summariz|report (ready|generated)|scan (completed|finished|failed)|sarif (saved|exported)|defectdojo)\b/i,
  },
  {
    key: 'triage',
    type: /^(llm|agent|context|code_index)\./i,
    text: /\b(triage|normaliz|dedup|false.positive|verdict|ai review|analyz|reasoning)\b/i,
  },
  {
    key: 'scan',
    type: /^security\.scan\.(started|progress|clean|secrets_redacted|scanner)/i,
    text: /\b(scann(er|ing)|sweep|secret scan|dependency scan|sast|dast|iac scan|running .*scan)\b/i,
  },
  {
    key: 'prepare',
    type: /^session\./i,
    text: /\b(queue(d)?|claim(ed)?|runner|pod|provision|clone|clon(ed|ing)|checkout|checked out|workspace|starting security scan)\b/i,
  },
];

function eventText(event) {
  return `${event?.title || ''} ${event?.message || ''}`.toLowerCase();
}

export function eventTimestampMs(event) {
  const raw = event?.occurred_at || event?.created_at || event?.updated_at || event?.time || '';
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? null : parsed;
}

// Phase an individual event announces, or '' when it carries no phase signal of its own.
export function classifySecurityScanEvent(event) {
  if (!event) return '';
  const type = String(event.event_type || event.type || '');
  const text = eventText(event);
  if (SCANNER_NAMES.test(text)) {
    // Scanner mentions inside terminal/summary events still belong to the later phase.
    const terminal = PHASE_MARKERS[0];
    if (terminal.type.test(type) || terminal.text.test(text)) return 'report';
    return 'scan';
  }
  for (const marker of PHASE_MARKERS) {
    if (marker.type.test(type) || marker.text.test(text)) return marker.key;
  }
  return '';
}

const WARN_EVENT = /\b(warn|timeout|partial|redact|skipped|retry|requeue|persist_failed)\b/i;
const FAIL_STATUS = new Set(['error', 'failed']);
export const ACTIVE_SCAN_STATUSES = new Set(['queued', 'pending', 'running']);

function isFailEvent(event) {
  return (
    FAIL_STATUS.has(String(event?.status || '').toLowerCase()) ||
    /(^|\.)(failed|error)$/i.test(String(event?.event_type || ''))
  );
}

function isWarnEvent(event) {
  return (
    String(event?.status || '').toLowerCase() === 'warning' ||
    WARN_EVENT.test(String(event?.event_type || '')) ||
    WARN_EVENT.test(eventText(event))
  );
}

// Split the time-ordered event feed into the four phases. The pointer is monotonic: a phase
// marker advances it, unmatched events stay with the current phase, and a stray early marker for
// a later phase never drags following events backwards. Unknown backends degrade gracefully —
// with no recognizable markers everything lands in "prepare" and the phase rail still reads as a
// single live lane.
export function deriveScanPhases(events = [], scan = {}, now = Date.now()) {
  const buckets = SECURITY_SCAN_PHASES.map(() => []);
  let pointer = 0;
  for (const event of events) {
    const key = classifySecurityScanEvent(event);
    const index = key ? PHASE_INDEX[key] : -1;
    if (index > pointer) pointer = index;
    buckets[pointer].push(event);
  }

  const scanStatus = String(scan?.status || '').toLowerCase();
  const active = ACTIVE_SCAN_STATUSES.has(scanStatus);
  const lastIdx = buckets.reduce((last, bucket, i) => (bucket.length ? i : last), -1);

  return SECURITY_SCAN_PHASES.map((phase, i) => {
    const phaseEvents = buckets[i];
    const startedAt = phaseEvents.length ? eventTimestampMs(phaseEvents[0]) : null;
    const nextStart = buckets
      .slice(i + 1)
      .map((bucket) => (bucket.length ? eventTimestampMs(bucket[0]) : null))
      .find((value) => value != null);
    const lastOwn = phaseEvents.length
      ? eventTimestampMs(phaseEvents[phaseEvents.length - 1])
      : null;

    const hasIncident = phaseEvents.some((event) => isFailEvent(event) || isWarnEvent(event));
    let state = 'pending';
    let endedAt = null;
    if (i < lastIdx && phaseEvents.length) {
      state = hasIncident ? 'warn' : 'done';
      endedAt = nextStart ?? lastOwn;
    } else if (i === lastIdx) {
      if (active) {
        state = 'running';
        endedAt = now;
      } else if (scanStatus === 'completed') {
        state = hasIncident ? 'warn' : 'done';
        endedAt = lastOwn;
      } else if (scanStatus === 'partial' || scanStatus === 'cancelled') {
        state = 'warn';
        endedAt = lastOwn;
      } else {
        // failed/error and unknown terminal statuses; a missing status stays honest as done.
        state = scanStatus ? 'failed' : 'done';
        endedAt = lastOwn;
      }
    } else if (!active && scanStatus === 'completed') {
      // A finished-clean scan completes every phase even when a quiet backend never
      // emitted events for it (mirrors runStages' completed-session behavior).
      state = 'done';
    }

    const durationMs =
      startedAt != null && endedAt != null ? Math.max(0, endedAt - startedAt) : null;
    return { ...phase, state, events: phaseEvents, startedAt, endedAt, durationMs };
  });
}

// Big live headline for the hero band — same idea as the PR-review run page's hero, tuned to
// scan vocabulary. Returns { title, subline, phaseKey }.
export function securityHeroState(events = [], scan = {}, phases = null) {
  const scanStatus = String(scan?.status || '').toLowerCase();
  const active = ACTIVE_SCAN_STATUSES.has(scanStatus);
  const resolved = phases || deriveScanPhases(events, scan);
  const running = resolved.find((phase) => phase.state === 'running');
  const lastEvent = events.length ? events[events.length - 1] : null;
  const latestLine = lastEvent ? String(lastEvent.title || lastEvent.event_type || '').trim() : '';

  if (!active) {
    if (scanStatus === 'completed')
      return {
        title: 'Scan complete',
        subline: scan?.summary || 'All scanners finished.',
        phaseKey: 'report',
      };
    if (scanStatus === 'partial')
      return {
        title: 'Scan partially complete',
        subline: 'Some scanners did not finish.',
        phaseKey: 'report',
      };
    if (scanStatus === 'cancelled')
      return {
        title: 'Scan cancelled',
        subline: latestLine || 'The scan was stopped.',
        phaseKey: 'report',
      };
    if (scanStatus)
      return {
        title: 'Scan failed',
        subline: latestLine || 'The scan did not finish.',
        phaseKey: 'report',
      };
    return { title: 'Scan', subline: '', phaseKey: 'report' };
  }

  if (!events.length || !running) {
    return {
      title: 'Starting security scan',
      subline: 'Waiting for the runner to pick up the scan…',
      phaseKey: 'prepare',
    };
  }

  const titles = {
    prepare: 'Preparing workspace',
    scan: 'Scanning repository',
    triage: 'AI triage in progress',
    report: 'Publishing results',
  };
  return {
    title: titles[running.key] || 'Scanning repository',
    subline: latestLine,
    phaseKey: running.key,
  };
}

// Parse one useSSE frame into the array of raw events it carries. The stream sends either
// { events: [...] } batches or a single event object; malformed frames yield [].
export function eventsFromSseFrame(frame) {
  if (!frame?.data) return [];
  let payload;
  try {
    payload = JSON.parse(frame.data);
  } catch {
    return [];
  }
  if (!payload || typeof payload !== 'object') return [];
  if (Array.isArray(payload.events)) return payload.events.filter(Boolean);
  return [
    {
      ...payload,
      event_type: payload.event_type || payload.type || frame.type,
      created_at: payload.created_at || new Date().toISOString(),
    },
  ];
}

export function formatPhaseDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '';
  const totalSecs = Math.round(ms / 1000);
  if (totalSecs < 60) return `${totalSecs}s`;
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  if (mins < 60) return secs ? `${mins}m ${secs}s` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  return `${hours}h ${mins % 60}m`;
}

export function formatElapsedClock(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '0:00';
  const totalSecs = Math.floor(ms / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hours > 0)
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function scanElapsedMs(scan = {}, now = Date.now()) {
  const start = Date.parse(scan?.started_at || scan?.created_at || '');
  if (Number.isNaN(start)) return null;
  const active = ACTIVE_SCAN_STATUSES.has(String(scan?.status || '').toLowerCase());
  const end = active ? now : Date.parse(scan?.finished_at || scan?.updated_at || '');
  if (Number.isNaN(end) || end < start) return active ? Math.max(0, now - start) : null;
  return end - start;
}
