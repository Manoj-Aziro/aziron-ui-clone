// IncidentStory — the incident read as chapters on one time spine, ported from
// the approved proto-b prototype (mesh-e2e/artifacts/ux-prototypes/proto-b.html).
//
// The cockpit view answers "what do I do now"; this view answers "what
// happened, and what proved it" — for the responder joining at hour two, the
// manager, and the postmortem reader. Every sentence is written from a recorded
// fact and carries the receipt beside it; nothing here is authored prose.
//
// Chapters: Detected → Correlated → Breathed (only if it reopened) →
// Investigated (agent loop) → Code intelligence (Atlas: citations + what the
// answer cost) → Remediated (only if an action ran) → Your move (the human
// approval gate for remediation).
import PropTypes from 'prop-types';
import { AlertTriangle, Check, Lock, Play, ShieldCheck } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ago, hhmmss } from '@/lib/signal/format';

const mono = 'font-mono tabular-nums';
const micro = 'text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';
const atlasChip =
  'inline-flex items-center gap-1 rounded border border-violet-400/50 px-1.5 py-0.5 font-mono text-[9px] tracking-wide text-violet-600 dark:text-violet-300';
const receipt =
  'inline-flex items-center rounded border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground';

function parseResult(record) {
  if (!record?.result) return null;
  try {
    return JSON.parse(record.result);
  } catch {
    return null;
  }
}

function findingOf(record) {
  return parseResult(record)?.results?.[0] || null;
}

function baseName(path) {
  return String(path || '')
    .split('/')
    .pop();
}

/** One chapter on the spine: timestamp gutter, node, heading, body. */
function Chapter({ at, index, title, tone = 'default', lead, receipts = [], children }) {
  return (
    <section className="relative mb-9 pl-10">
      <span
        aria-hidden
        className={cn(
          'absolute left-[-7px] top-1 h-3.5 w-3.5 rounded-full border-2 bg-background',
          tone === 'warn' && 'border-amber-500',
          tone === 'crit' && 'border-red-500',
          tone === 'good' && 'border-emerald-500',
          tone === 'atlas' && 'border-violet-500',
          tone === 'default' && 'border-blue-500'
        )}
      />
      <div className="mb-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <time className={cn(mono, 'text-[11.5px] font-semibold text-foreground')}>
          {at ? hhmmss(at) : 'NOW'}
        </time>
        <span className={micro}>chapter {index}</span>
      </div>
      <h3 className="text-[15.5px] font-semibold leading-snug tracking-[-0.01em] text-foreground">
        {title}
      </h3>
      {lead ? <p className="mt-1 max-w-[68ch] text-[13px] text-muted-foreground">{lead}</p> : null}
      {children}
      {receipts.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {receipts.map((text) => (
            <span key={text} className={receipt}>
              {text}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}
Chapter.propTypes = {
  at: PropTypes.string,
  index: PropTypes.number.isRequired,
  title: PropTypes.node.isRequired,
  tone: PropTypes.oneOf(['default', 'warn', 'crit', 'good', 'atlas']),
  lead: PropTypes.node,
  receipts: PropTypes.arrayOf(PropTypes.string),
  children: PropTypes.node,
};

/** A numbered agent-loop receipt. */
function Step({ n, title, detail, outcome, tone }) {
  return (
    <div className="grid grid-cols-[26px_1fr_auto] items-start gap-3 border-b border-border/60 py-2 last:border-b-0">
      <span className={cn(mono, 'pt-0.5 text-[10px] text-muted-foreground')}>
        {String(n).padStart(2, '0')}
      </span>
      <div>
        <div className="text-[12.5px] font-semibold text-foreground">{title}</div>
        {detail ? <div className="mt-0.5 text-[11.5px] text-muted-foreground">{detail}</div> : null}
      </div>
      {outcome ? (
        <span
          className={cn(
            mono,
            'mt-0.5 whitespace-nowrap rounded border px-1.5 py-0.5 text-[9px] uppercase tracking-[0.05em]',
            tone === 'good' && 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400',
            tone === 'warn' && 'border-amber-500/50 text-amber-700 dark:text-amber-400',
            tone === 'crit' && 'border-red-500/40 text-red-600 dark:text-red-400',
            (!tone || tone === 'info') && 'border-border text-muted-foreground'
          )}
        >
          {outcome}
        </span>
      ) : null}
    </div>
  );
}
Step.propTypes = {
  n: PropTypes.number.isRequired,
  title: PropTypes.node.isRequired,
  detail: PropTypes.node,
  outcome: PropTypes.string,
  tone: PropTypes.string,
};

export default function IncidentStory({
  incident,
  derived,
  actions,
  canRespond,
  pendingAction,
  onRunAction,
}) {
  if (!incident || !derived) return null;
  const { events, suppressed, incidentImpact, codeContext, logSites, freshness } = derived;
  const rca = incident.rca;
  const reopens = incident.reopen_count || 0;
  const runs = incident.actions || [];
  const ingested = (incident.event_count || 0) + suppressed;
  const noisePct = ingested ? ((suppressed / ingested) * 100).toFixed(1) : null;

  const impact = findingOf(incidentImpact);
  const rawCodeCtx = findingOf(codeContext);
  // A count that is not a number is a bug upstream, not something to render:
  // show "—" rather than NaN, and never claim a token cost we do not have.
  const codeCtx = rawCodeCtx
    ? {
        ...rawCodeCtx,
        estimated_tokens: Number.isFinite(Number(rawCodeCtx.estimated_tokens))
          ? Number(rawCodeCtx.estimated_tokens)
          : null,
        citation_count: Number.isFinite(Number(rawCodeCtx.citation_count))
          ? Number(rawCodeCtx.citation_count)
          : (rawCodeCtx.citations || []).length,
      }
    : null;
  const citations = codeCtx?.citations || [];
  const changedSymbols = impact?.changed_symbols || [];

  // Chapter numbers are positional: conditional chapters (Breathed, Remediated)
  // only exist when they actually happened, and the spine must stay 1..n with
  // no gaps. Derive the order once rather than mutating a counter mid-render.
  const order = [
    'detected',
    'correlated',
    ...(reopens > 0 ? ['breathed'] : []),
    'investigated',
    'code',
    ...(runs.length ? ['remediated'] : []),
    'move',
  ];
  const n = (key) => order.indexOf(key) + 1;

  return (
    <div className="mx-auto max-w-[900px] px-6 py-6">
      <div className="relative border-l border-border pl-0">
        {/* ── Detected ─────────────────────────────────────────────── */}
        <Chapter
          index={n('detected')}
          at={incident.opened_at}
          title="Detected"
          lead={
            <>
              A {events[0]?.event_type || 'monitoring'} event on{' '}
              <b className="text-foreground">{incident.service}</b> matched no open incident, so
              Signal opened this one. The dedup gate searched back for signature{' '}
              <span className={mono}>{String(incident.signature_hash || '').slice(0, 10)}…</span>{' '}
              and found nothing — a genuinely new fault, not a duplicate.
            </>
          }
          receipts={[
            `signature ${String(incident.signature_hash || '').slice(0, 10)}`,
            `severity ${incident.severity}`,
            `environment ${incident.environment}`,
          ]}
        />

        {/* ── Correlated ───────────────────────────────────────────── */}
        <Chapter
          index={n('correlated')}
          at={incident.opened_at}
          title={
            suppressed
              ? `Correlated — ${suppressed} alerts became zero extra pages`
              : 'Correlated — one signal, one page'
          }
          lead={
            <>
              Signal folded <b className="text-foreground">{suppressed}</b> further event(s) into
              this incident instead of paging on each. Every fold is scored on five dimensions
              against the open incident; anything at or above the attach threshold joins silently.
            </>
          }
          receipts={[
            `ingested ${ingested}`,
            `suppressed ${suppressed}`,
            `sources ${(incident.sources || []).join(' · ') || '—'}`,
          ]}
        >
          <div className="mt-2.5 flex items-center gap-5 rounded-lg border border-border bg-muted/30 px-4 py-3">
            <div>
              <div className={cn(mono, 'text-2xl font-bold leading-none text-foreground')}>
                {ingested}
              </div>
              <div className={micro}>events ingested</div>
            </div>
            <span className="text-lg text-muted-foreground">→</span>
            <div>
              <div className={cn(mono, 'text-2xl font-bold leading-none text-foreground')}>1</div>
              <div className={micro}>incident · 0 duplicate tickets</div>
            </div>
            {noisePct ? (
              <div className="ml-auto text-right">
                <div className={cn(mono, 'text-xl font-bold leading-none text-blue-600')}>
                  {noisePct}%
                </div>
                <div className={micro}>noise absorbed</div>
              </div>
            ) : null}
          </div>
        </Chapter>

        {/* ── Breathed (only when it actually reopened) ─────────────── */}
        {reopens > 0 ? (
          <Chapter
            index={n('breathed')}
            at={incident.last_event_at}
            title={`Breathed — went quiet, came back, same ticket (×${reopens})`}
            tone="warn"
            lead={
              <>
                The stream paused and Signal parked the incident as <b>QUIET</b> with the reopen
                guard armed. When the same signature returned it{' '}
                <b className="text-foreground">reopened the same ticket</b>: no duplicate incident,
                no second page, history intact.
              </>
            }
            receipts={[
              `reopen_count ${reopens}`,
              `lifecycle · ${(incident.lifecycle || []).length} transitions`,
            ]}
          />
        ) : null}

        {/* ── Investigated ─────────────────────────────────────────── */}
        <Chapter
          index={n('investigated')}
          at={incident.evidence_at}
          title="Investigated — every step recorded, nothing invented"
          tone={rca?.pending ? 'warn' : 'default'}
          lead={
            <>
              The agent ran its loop and wrote down each step. Providers are read-only and query
              templates are catalog-owned — the loop cannot invent a query, and it refuses to
              over-claim while its evidence is degraded.
            </>
          }
          receipts={[
            `evidence ${derived.corroborating} ok · ${derived.unavailable} unavailable`,
            rca?.model ? `model ${rca.model}` : 'deterministic reasoner',
          ]}
        >
          <div className="mt-2.5 rounded-lg border border-border bg-card px-4 py-1">
            {(incident.agent_loop || []).slice(-7).map((step, i) => (
              <Step
                key={`${step.at}-${step.title}`}
                n={i + 1}
                title={step.title}
                detail={step.result}
                outcome={step.kind}
                tone={step.kind === 'delivery' ? 'good' : 'info'}
              />
            ))}
            {!(incident.agent_loop || []).length ? (
              <div className="py-3 text-[12px] text-muted-foreground">
                No agent steps recorded yet.
              </div>
            ) : null}
          </div>
          {rca ? (
            <div className="mt-3 flex items-center gap-4 border-t border-border pt-3">
              <div>
                <div className={cn(mono, 'text-3xl font-bold leading-none text-foreground')}>
                  {rca.confidence}%
                </div>
                <div className={micro}>RCA confidence</div>
              </div>
              <p className="max-w-[52ch] text-[12.5px] text-muted-foreground">{rca.root_cause}</p>
            </div>
          ) : null}
        </Chapter>

        {/* ── Code intelligence · Atlas ────────────────────────────── */}
        <Chapter
          index={n('code')}
          at={incidentImpact?.observed_at || codeContext?.observed_at}
          tone="atlas"
          title={
            <span className="flex flex-wrap items-center gap-2">
              Code intelligence — the graph answered, and showed its receipts
              <span className={atlasChip}>ATLAS · deterministic</span>
            </span>
          }
          lead={
            <>
              Signal did not read the repository or guess from a similarity search. It asked the
              Atlas code graph, and every claim below is a{' '}
              <b className="text-foreground">file:line citation</b> that can be opened and checked.
            </>
          }
          receipts={[
            freshness?.status === 'ok'
              ? `graph reachable · ${ago(freshness.observed_at)}`
              : 'graph unreachable',
            codeCtx?.snapshot_id
              ? `snapshot ${String(codeCtx.snapshot_id).slice(0, 8)}`
              : 'no snapshot',
          ]}
        >
          {/* What the answer cost — the token story, from the real record */}
          {codeCtx ? (
            <div className="mt-2.5 grid gap-3 rounded-lg border border-violet-400/50 bg-violet-500/[0.07] px-4 py-3 sm:grid-cols-[auto_auto_1fr] sm:items-center">
              <div>
                <div
                  className={cn(
                    mono,
                    'text-2xl font-bold leading-none text-violet-600 dark:text-violet-300'
                  )}
                >
                  {codeCtx.citation_count}
                </div>
                <div className={micro}>cited code spans</div>
              </div>
              <div>
                <div
                  className={cn(
                    mono,
                    'text-2xl font-bold leading-none text-violet-600 dark:text-violet-300'
                  )}
                >
                  {codeCtx.estimated_tokens === null
                    ? '—'
                    : `~${codeCtx.estimated_tokens.toLocaleString()}`}
                </div>
                <div className={micro}>tokens of context</div>
              </div>
              <p className="text-[12px] text-muted-foreground">
                That is the whole diagnostic context — bounded, cited, and reproducible. The
                alternative is reading <b className="text-foreground">{codeCtx.repo}</b> to find the
                same lines, which costs an order of magnitude more and cites nothing.
              </p>
            </div>
          ) : null}

          {/* Where the incident's errors are emitted */}
          {logSites?.length ? (
            <div className="mt-2.5 rounded-lg border border-border bg-card px-4 py-3">
              <div className={micro}>emitting code sites for {incident.service}</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {logSites.slice(0, 8).map((site) => (
                  <span
                    key={`${site.file}:${site.line}`}
                    className={atlasChip}
                    title={site.function}
                  >
                    {baseName(site.file)}:{site.line}
                    {site.function ? ` · ${site.function}` : ''}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {/* The change-anchor verdict: did the deploy actually reach this code? */}
          {impact ? (
            <div className="mt-2.5 rounded-lg border border-violet-400/50 bg-card px-4 py-3">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-foreground">
                {impact.finding === 'change_intersects' ? (
                  <AlertTriangle className="h-4 w-4 text-violet-500" />
                ) : (
                  <Check className="h-4 w-4 text-violet-500" />
                )}
                {impact.finding === 'change_intersects'
                  ? 'The anchored commit reaches this service’s failing path'
                  : 'The anchored commit does not touch this service — argues against rollback'}
                <span className={atlasChip}>{String(impact.commit || '').slice(0, 9)}</span>
              </div>
              {changedSymbols.length ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {changedSymbols.map((symbol) => (
                    <span key={`${symbol.file}:${symbol.line}`} className={atlasChip}>
                      {symbol.symbol} · {baseName(symbol.file)}:{symbol.line}
                      {symbol.owner ? ` · ${symbol.owner}` : ''}
                    </span>
                  ))}
                </div>
              ) : null}
              <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                This is the difference between &ldquo;a deploy happened near the incident&rdquo; and
                &ldquo;
                <b className="text-foreground">this deploy changed code on the failing path</b>
                &rdquo; — the first is a coincidence, the second is a cause.
              </p>
            </div>
          ) : null}

          {citations.length ? (
            <details className="mt-2.5 rounded-lg border border-border bg-card px-4 py-2.5">
              <summary className="cursor-pointer text-[12px] font-semibold text-foreground">
                All {citations.length} citations
              </summary>
              <div className="mt-2 grid gap-1">
                {citations.map((c) => (
                  <div key={`${c.path}:${c.start_line}`} className="flex items-baseline gap-2">
                    <span className={cn(mono, 'text-[11px] text-violet-600 dark:text-violet-300')}>
                      {c.path}:{c.start_line}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {c.symbol} {c.kind ? `· ${c.kind}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </details>
          ) : null}

          {!codeCtx && !impact && !logSites?.length ? (
            <p className="mt-2 text-[12px] text-muted-foreground">
              No code intelligence for this incident — the service has no linked repository, or the
              Atlas graph is unreachable.
            </p>
          ) : null}
        </Chapter>

        {/* ── Remediated (only when an action actually ran) ─────────── */}
        {runs.length ? (
          <Chapter
            index={n('remediated')}
            at={runs[runs.length - 1].at}
            tone={runs.some((r) => r.status === 'verified') ? 'good' : 'warn'}
            title="Remediated — a human approved, Signal executed, then verified"
            lead={
              <>
                Signal never fires a remediation on its own. An operator approved the action below;
                Signal dispatched it to the operator-owned runner, then watched the telemetry for a
                settle window before calling it verified.
              </>
            }
            receipts={[`actions ${runs.length}`]}
          >
            <div className="mt-2.5 rounded-lg border border-border bg-card px-4 py-1">
              {runs.map((run, i) => (
                <Step
                  key={`${run.name}-${run.at}`}
                  n={i + 1}
                  title={
                    <>
                      {run.name} — approved by <b>{run.by}</b>
                    </>
                  }
                  detail={
                    <>
                      {run.detail}
                      {run.status === 'verifying' ? (
                        <> · verifying until {hhmmss(run.verify_by)}</>
                      ) : null}
                    </>
                  }
                  outcome={run.status}
                  tone={
                    run.status === 'verified' ? 'good' : run.status === 'failed' ? 'crit' : 'warn'
                  }
                />
              ))}
            </div>
          </Chapter>
        ) : null}

        {/* ── Your move ────────────────────────────────────────────── */}
        <Chapter
          index={n('move')}
          tone="crit"
          title="Your move"
          lead={
            <>
              Signal is advisory: it correlates, investigates, and cites — but{' '}
              <b className="text-foreground">execution stays human</b>. Each action below carries
              the engine&apos;s own verdict on whether it can run, and why.
            </>
          }
        >
          <RemediationActions
            incident={incident}
            actions={actions}
            canRespond={canRespond}
            pendingAction={pendingAction}
            onRunAction={onRunAction}
          />
        </Chapter>
      </div>
    </div>
  );
}

IncidentStory.propTypes = {
  incident: PropTypes.object,
  derived: PropTypes.object,
  actions: PropTypes.array,
  canRespond: PropTypes.bool,
  pendingAction: PropTypes.string,
  onRunAction: PropTypes.func,
};

/**
 * RemediationActions — the human approval gate. The button's disabled state
 * mirrors the ENGINE's gates so the reason is visible before clicking, but the
 * backend re-checks them and is the authority; a 409 surfaces verbatim.
 */
export function RemediationActions({ incident, canRespond, pendingAction, onRunAction }) {
  // The catalog is the SERVER's: which actions exist, whether each is gated,
  // why it is gated, and whether it would reach infrastructure at all. The UI
  // renders that answer and never restates a threshold or invents an option —
  // an older engine that does not send one simply offers nothing here.
  const catalog = incident.available_actions || [];

  if (!canRespond) {
    return (
      <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-4 py-3 text-[12px] text-muted-foreground">
        <Lock className="mt-0.5 h-3.5 w-3.5" />
        Remediation requires the responder or admin role. You have read access to the full
        investigation and its evidence.
      </div>
    );
  }

  if (!catalog.length) {
    return (
      <p className="mt-2.5 text-[12px] text-muted-foreground">
        This engine offers no remediation actions for {incident.service}.
      </p>
    );
  }

  return (
    <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
      {catalog.map((action) => {
        const pending = pendingAction === `action:${action.name}`;
        const disabled = !action.available || pending;
        return (
          <div
            key={action.name}
            className={cn(
              'flex flex-col gap-2 rounded-lg border border-border bg-card p-3.5',
              disabled && 'opacity-75'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <b className="text-[11.5px] uppercase tracking-[0.06em] text-foreground">
                {action.name}
              </b>
              <span
                className={cn(
                  mono,
                  'rounded border border-border px-1.5 py-0.5 text-[9px] text-muted-foreground'
                )}
              >
                {action.level}
              </span>
            </div>
            <p className="flex-1 text-[12px] text-muted-foreground">{action.summary}</p>
            <Button
              size="sm"
              variant={action.executable ? 'default' : 'outline'}
              disabled={disabled}
              onClick={() => onRunAction?.(action.name)}
              title={action.reason || undefined}
              className="w-full justify-start overflow-hidden"
            >
              {action.executable ? (
                <ShieldCheck className="mr-1.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <Play className="mr-1.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">
                {pending ? 'Dispatching…' : action.executable ? 'Execute' : 'Simulate'}
              </span>
            </Button>
            {action.target ? (
              <span
                className={cn(mono, 'truncate text-[10px] text-muted-foreground')}
                title={action.target}
              >
                {action.target}
              </span>
            ) : null}
            {action.reason ? (
              <span className="flex items-center gap-1 text-[10.5px] text-amber-700 dark:text-amber-400">
                <Lock className="h-3 w-3" />
                {action.reason}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

RemediationActions.propTypes = {
  incident: PropTypes.object.isRequired,
  canRespond: PropTypes.bool,
  pendingAction: PropTypes.string,
  onRunAction: PropTypes.func,
};
