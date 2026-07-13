// Derive the horizontal progress stepper for RCA / PR-review run pages from the
// session's event feed. The backend has no explicit stage field — stages are an
// event-driven pipeline (code_index.* → context.* → llm.* → output → posted), so
// we scan event types. Returns [{ key, label, state }] with state:
// 'done' | 'running' | 'warn' | 'failed' | 'pending'.

const ACTIVE = new Set(['running', 'queued', 'pending']);

function eventTypes(events = []) {
  return events.map((e) => e?.event_type || '').filter(Boolean);
}

function anyMatch(types, re) {
  return types.some((t) => re.test(t));
}

// Walk an ordered stage spec: each stage is done when its terminal regex matched
// (or its `done` predicate is true). The first not-done stage is 'running' while
// the session is active, 'failed' if the session failed, else 'pending'.
function walkStages(spec, events, session) {
  const types = eventTypes(events);
  const active = ACTIVE.has(session?.status);
  const failed = session?.status === 'failed';
  const completed = session?.status === 'completed';
  let blocked = false;
  return spec.map((stage) => {
    if (blocked) return { key: stage.key, label: stage.label, state: 'pending' };
    const isDone =
      completed || (stage.done ? stage.done(types) : stage.doneRe && anyMatch(types, stage.doneRe));
    if (isDone) {
      const warn = stage.warnRe && anyMatch(types, stage.warnRe) && !completed;
      return { key: stage.key, label: stage.label, state: warn ? 'warn' : 'done' };
    }
    blocked = true;
    if (failed) return { key: stage.key, label: stage.label, state: 'failed' };
    return { key: stage.key, label: stage.label, state: active ? 'running' : 'pending' };
  });
}

export function deriveRcaStages(events, session, output) {
  return walkStages(
    [
      {
        key: 'index',
        label: 'Index',
        doneRe: /^code_index\.(ready|timeout|failed)$/,
        warnRe: /^code_index\.(timeout|failed)$/,
        // Indexing can be skipped entirely — count it done once context/LLM moved on.
        done: (types) =>
          anyMatch(types, /^code_index\.(ready|timeout|failed)$/) ||
          anyMatch(types, /^(context|llm)\./),
      },
      {
        key: 'context',
        label: 'Context',
        doneRe: /^context\.(ready|failed|timeout)$/,
        warnRe: /^context\.(failed|timeout)$/,
        done: (types) =>
          anyMatch(types, /^context\.(ready|failed|timeout)$/) || anyMatch(types, /^llm\./),
      },
      {
        key: 'investigate',
        label: 'Investigate',
        doneRe: /^llm\.(completed|failed|invalid_output|missing)$/,
        warnRe: /^llm\.(failed|invalid_output|missing)$/,
      },
      {
        key: 'rootcause',
        label: 'Root cause',
        done: () => Boolean(output?.root_cause),
      },
      {
        key: 'report',
        label: 'Report',
        doneRe: /^github\.rca_comment_(posted|skipped|failed)$/,
        warnRe: /^github\.rca_comment_failed$/,
      },
    ],
    events,
    session
  );
}

export function derivePrReviewStages(events, session, output) {
  // The Security leg is additive: it appears only when the backend actually ran
  // the PR-review security scan (security.* events or a findings.security report).
  // Sessions from before the feature — or with it disabled — keep the 5-leg view.
  const types = eventTypes(events);
  const securityLegPresent = anyMatch(types, /^security\./) || Boolean(output?.findings?.security);
  const spec = [
    {
      key: 'metadata',
      label: 'Metadata',
      // Done the moment any downstream signal exists — metadata load has no event of its own.
      done: (types) => types.length > 1 || anyMatch(types, /^(evidence|code_index|context|llm)\./),
    },
    {
      key: 'context',
      label: 'Context',
      doneRe: /^(context\.(ready|failed|timeout)|code_index\.(ready|timeout|failed))$/,
      warnRe: /^(context\.(failed|timeout)|code_index\.(timeout|failed))$/,
      done: (types) =>
        anyMatch(types, /^(context\.(ready|failed|timeout)|code_index\.(ready|timeout|failed))$/) ||
        anyMatch(types, /^llm\./),
    },
  ];
  if (securityLegPresent) {
    spec.push({
      key: 'security',
      label: 'Security',
      // The scan runs in parallel with Context; its terminal events land at the
      // join, right before the Analyze (LLM) leg starts.
      doneRe: /^security\.scan\.(completed|failed)$/,
      warnRe: /^security\.scan\.(secrets_redacted|partial|failed|persist_failed)$/,
      done: (types) =>
        anyMatch(types, /^security\.scan\.(completed|failed)$/) ||
        anyMatch(types, /^llm\./) ||
        Boolean(output?.findings?.security),
    });
  }
  spec.push(
    {
      key: 'analyze',
      label: 'Analyze',
      doneRe: /^llm\.(completed|failed|invalid_output|missing)$/,
      warnRe: /^llm\.(failed|invalid_output|missing)$/,
    },
    {
      key: 'findings',
      label: 'Findings',
      done: (types) =>
        anyMatch(types, /^review\.comments_mapped$/) || Boolean(output?.findings?.comments?.length),
    },
    {
      key: 'post',
      label: 'Post',
      doneRe:
        /^github\.review_(posted|downgraded_comment|deduped|stale|post_failed|closed|post_skipped)$/,
      warnRe: /^github\.review_(post_failed|stale|closed)$/,
      done: (types) =>
        anyMatch(
          types,
          /^github\.review_(posted|downgraded_comment|deduped|stale|post_failed|closed|post_skipped)$/
        ) || Boolean(output?.posted_at),
    }
  );
  return walkStages(spec, events, session);
}
