import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  DoorOpen,
  Gauge,
  Gavel,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  HelpCircle,
  Link as LinkIcon,
  Link2,
  Lock,
  Quote,
  Rocket,
  Route as RouteIcon,
  ShieldCheck,
  Siren,
  Sparkles,
  Target,
  Ticket,
  Unlink,
  Unlock,
} from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import {
  gateStatus,
  JIRA_KEY_RE,
  TRACE_MODES,
  useTraceabilityLinkMutation,
  useTraceabilityModeMutation,
} from '@/pages/Pulse/hooks/usePulsePrReviewWorkspace';
import { RadialRing } from './workspaceCharts';

const MODE_ICONS = { enforced: Lock, advisory: AlertTriangle, off: Unlock };
const MODE_NOTES = {
  enforced: 'Merges are blocked at the DevOps gate until linkage is satisfied.',
  advisory: 'Unlinked PRs may merge but are flagged — reporting data will have gaps.',
  off: 'Linkage is not enforced — traceability and DORA data are unreliable.',
};
const JTYPE_TONES = {
  Story: 'bg-success/10 text-success',
  Bug: 'bg-destructive/10 text-destructive',
  Task: 'bg-info/10 text-info',
  Improvement: 'bg-warning/10 text-warning',
};
const DORA_TONES = {
  complete: 'bg-success/10 text-success',
  degraded: 'bg-warning/10 text-warning',
  at_risk: 'bg-destructive/10 text-destructive',
};

function ChainNode({ icon: Icon, children, state }) {
  return (
    <span
      className={cn(
        'flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1 text-[11px]',
        state === 'on' && 'border-success/45 bg-success/10 text-success',
        state === 'off' && 'border-dashed border-border bg-muted/50 text-muted-foreground',
        state === 'break' && 'border-destructive/50 bg-destructive/10 text-destructive'
      )}
    >
      <Icon className="h-3 w-3" />
      {children}
    </span>
  );
}

function ChainLink({ state }) {
  return (
    <span
      className={cn('h-0.5 w-5 shrink-0', state === 'on' ? 'bg-success/50' : 'bg-border')}
      style={
        state === 'dead'
          ? {
              background:
                'repeating-linear-gradient(90deg, oklch(var(--destructive)/0.6) 0 4px, transparent 4px 8px)',
            }
          : undefined
      }
      aria-hidden="true"
    />
  );
}

// intent → code → CI → deploy chain for one gate PR.
function TraceChain({ pr, mode }) {
  const linked = Boolean(pr.link?.issue_key);
  return (
    <div className="flex items-center" aria-label="Traceability chain">
      {linked ? (
        <ChainNode icon={Ticket} state="on">
          {pr.link.issue_key}
        </ChainNode>
      ) : (
        <ChainNode icon={Unlink} state="break">
          no issue
        </ChainNode>
      )}
      <ChainLink state={linked ? 'on' : mode === 'enforced' ? 'dead' : 'idle'} />
      <ChainNode icon={GitPullRequest} state={linked ? 'on' : 'off'}>
        PR #{pr.pr_number}
      </ChainNode>
      <ChainLink state={linked ? 'on' : 'idle'} />
      <ChainNode icon={GitCommitHorizontal} state={linked ? 'on' : 'off'}>
        CI
      </ChainNode>
      <ChainLink state={linked ? 'on' : 'idle'} />
      <ChainNode icon={Rocket} state={linked ? 'on' : 'off'}>
        deploy
      </ChainNode>
    </div>
  );
}

function LinkBox({ pr, onClose }) {
  const linkMutation = useTraceabilityLinkMutation();
  const [manualKey, setManualKey] = useState('');
  const [invalid, setInvalid] = useState(false);
  const suggestions = pr.suggestions || [];

  const submit = (payload) => {
    linkMutation.mutate(
      { repo_full_name: pr.repo_full_name, pr_number: pr.pr_number, ...payload },
      {
        onSuccess: () => {
          toast.success(`${pr.repo_full_name} #${pr.pr_number} linked to ${payload.issue_key}`);
          onClose();
        },
        onError: (error) => toast.error(error?.message || 'Failed to link the Jira issue'),
      }
    );
  };

  const submitManual = () => {
    const key = manualKey.trim().toUpperCase();
    if (!JIRA_KEY_RE.test(key)) {
      setInvalid(true);
      return;
    }
    submit({ issue_key: key, method: 'manual' });
  };

  return (
    <div className="mt-3 rounded-lg border border-border bg-muted/40 p-3">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 text-primary" />
        Pulse found likely matches in the backlog
      </div>
      {suggestions.length ? (
        <div className="space-y-1.5">
          {suggestions.map((s) => (
            <button
              key={s.issue_key}
              type="button"
              disabled={linkMutation.isPending}
              onClick={() =>
                submit({
                  issue_key: s.issue_key,
                  issue_summary: s.summary,
                  ticket_id: s.ticket_id || undefined,
                  method: 'suggestion',
                })
              }
              className="flex w-full items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-2 text-left transition-colors hover:border-primary hover:bg-primary/5 disabled:opacity-60"
            >
              <span className="shrink-0 font-mono text-[11px] text-primary">{s.issue_key}</span>
              <span className="truncate text-[12px] text-foreground">{s.summary}</span>
              <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">
                {s.match_pct}% match
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-border px-2.5 py-2 text-[12px] text-muted-foreground">
          No backlog matches found — paste a key below.
        </div>
      )}
      <div className="mt-2.5 flex items-center gap-2">
        <div
          className={cn(
            'flex h-9 flex-1 items-center gap-2 rounded-lg border bg-card px-2.5',
            invalid ? 'border-destructive ring-1 ring-destructive/40' : 'border-border'
          )}
        >
          <Ticket className="h-3.5 w-3.5 text-muted-foreground" />
          <input
            value={manualKey}
            onChange={(e) => {
              setManualKey(e.target.value);
              setInvalid(false);
            }}
            onKeyDown={(e) => e.key === 'Enter' && submitManual()}
            placeholder={
              invalid
                ? 'Enter a valid key like PROJ-123'
                : `or type a key, e.g. ${suggestions[0]?.issue_key || 'PROJ-123'}`
            }
            aria-label="Jira issue key"
            aria-invalid={invalid}
            className="flex-1 bg-transparent font-mono text-[12px] outline-none placeholder:text-muted-foreground"
          />
        </div>
        <button
          type="button"
          onClick={submitManual}
          disabled={linkMutation.isPending}
          className="h-9 rounded-lg bg-primary px-3 text-[12px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {linkMutation.isPending ? 'Linking…' : 'Link'}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="h-9 rounded-lg border border-border px-3 text-[12px] transition-colors hover:bg-accent"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function GateRow({ pr, mode }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const status = gateStatus(pr, mode);
  const linked = Boolean(pr.link?.issue_key);

  const badge = linked ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-success/12 px-2 py-0.5 font-mono text-[11px] text-success">
      <Link2 className="h-3 w-3" />
      {pr.link.issue_key}
    </span>
  ) : status === 'blocked' ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-destructive/12 px-2 py-0.5 text-[11px] font-semibold text-destructive">
      <Ban className="h-3 w-3" />
      Merge blocked
    </span>
  ) : status === 'warned' ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-warning/12 px-2 py-0.5 text-[11px] font-semibold text-warning">
      <AlertTriangle className="h-3 w-3" />
      Unlinked
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
      <Unlink className="h-3 w-3" />
      Unlinked
    </span>
  );

  const sub = linked ? (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {pr.link.issue_type ? (
        <span
          className={cn(
            'rounded px-1.5 py-px text-[10px] font-medium',
            JTYPE_TONES[pr.link.issue_type] || 'bg-muted text-muted-foreground'
          )}
        >
          {pr.link.issue_type}
        </span>
      ) : null}
      <span className="truncate text-muted-foreground">{pr.link.issue_summary}</span>
    </span>
  ) : status === 'blocked' ? (
    <span className="text-destructive">
      Traceability gate failed — no Jira issue linked. Cannot merge until a ticket is attached.
    </span>
  ) : status === 'warned' ? (
    <span className="text-warning">
      Advisory — allowed to merge, but this PR will be missing from Jellyfish flow &amp; DORA data.
    </span>
  ) : (
    <span className="text-muted-foreground">
      Guardrail off — merge permitted, linkage not recorded.
    </span>
  );

  return (
    <article
      className={cn(
        'rounded-xl border bg-card p-3.5 transition-shadow',
        status === 'blocked' &&
          'border-destructive/50 [background:linear-gradient(oklch(var(--destructive)/0.04),transparent)]',
        status === 'warned' &&
          'border-warning/50 [background:linear-gradient(oklch(var(--warning)/0.045),transparent)]',
        status !== 'blocked' && status !== 'warned' && 'border-border'
      )}
      data-testid={`gate-row-${pr.pr_number}`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
            <GitPullRequest className="h-3.5 w-3.5" />
            <span className="text-foreground">{pr.repo_full_name}</span>#{pr.pr_number}
            {pr.author ? (
              <>
                <span>·</span>@{pr.author}
              </>
            ) : null}
          </div>
          <h3 className="mt-1 text-[13.5px] font-semibold leading-snug">{pr.title}</h3>
          <div className="mt-1 flex min-w-0 text-[12px]">{sub}</div>
        </div>
        {badge}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-border pt-3">
        <TraceChain pr={pr} mode={mode} />
        <span className="ml-auto">
          {linked ? (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-success">
              <CheckCircle2 className="h-4 w-4" />
              Traceable end-to-end
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setLinkOpen((open) => !open)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              <LinkIcon className="h-3.5 w-3.5" />
              Link a Jira issue
            </button>
          )}
        </span>
      </div>
      {linkOpen && !linked ? <LinkBox pr={pr} onClose={() => setLinkOpen(false)} /> : null}
    </article>
  );
}

function RationaleSidebar() {
  return (
    <aside className="hidden w-[360px] shrink-0 flex-col overflow-y-auto border-l border-border bg-background lg:flex">
      <div className="space-y-5 p-5">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h3 className="text-[13px] font-semibold">The guardrail</h3>
          </div>
          <div className="space-y-3 rounded-xl border border-border bg-card p-3.5 text-[12.5px]">
            {[
              {
                icon: Target,
                title: 'Rule',
                body: 'A PR must reference a valid Jira issue (key in title or branch, verified via API).',
              },
              {
                icon: GitMerge,
                title: 'Enforcement point',
                body: 'A required status check at the DevOps merge gate — not a lint warning.',
              },
              {
                icon: DoorOpen,
                title: 'Exemptions',
                body: 'Bot / dependabot PRs and tagged hotfixes may carry an EXEMPT label with an audit note.',
              },
            ].map((row) => (
              <div key={row.title} className="flex gap-2.5">
                <row.icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <div className="font-medium">{row.title}</div>
                  <div className="text-muted-foreground">{row.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" />
            <h3 className="text-[13px] font-semibold">Why it&apos;s enforced</h3>
          </div>
          <div className="rounded-xl border-2 border-primary/25 bg-primary/5 p-3.5 text-[12.5px]">
            <div className="mb-1 font-medium">Accurate Jellyfish reporting</div>
            <p className="text-muted-foreground">
              Jellyfish relies on consistent PR↔Jira linkage to attribute engineering effort,
              measure investment categories, and generate reliable flow &amp;{' '}
              <b className="text-foreground">DORA metrics</b>. Without it, portfolio &amp; executive
              reporting is incomplete or misleading.
            </p>
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-center gap-2">
            <RouteIcon className="h-4 w-4 text-primary" />
            <h3 className="text-[13px] font-semibold">End-to-end traceability</h3>
          </div>
          <p className="mb-2.5 text-[12px] text-muted-foreground">
            Linking intent → code → deployment is critical for:
          </p>
          <ul className="space-y-2 text-[12.5px]">
            {[
              [ClipboardCheck, 'Audit readiness & compliance'],
              [Siren, 'Incident root-cause & postmortems'],
              [Rocket, 'Release visibility & change tracking'],
              [Gauge, 'Accurate delivery & throughput metrics'],
              [HelpCircle, 'Understanding exactly what shipped & why'],
            ].map(([Icon, text]) => (
              <li key={text} className="flex items-start gap-2">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex gap-2.5 rounded-xl border border-dashed border-border bg-card/50 p-3.5 text-[12px] text-muted-foreground">
          <Quote className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            A predictable, scalable engineering operating model with trustworthy data needs this
            enforced{' '}
            <span className="font-medium text-foreground">
              systematically as a standard guardrail
            </span>{' '}
            — not left to individual discretion.
          </span>
        </div>
      </div>
    </aside>
  );
}

export default function TraceabilityGatePanel({ traceability, loading }) {
  const [filter, setFilter] = useState('all');
  const modeMutation = useTraceabilityModeMutation();
  const mode = traceability?.settings?.mode || 'enforced';
  const stats = traceability?.stats || {
    total: 0,
    linked: 0,
    blocked: 0,
    linked_pct: 100,
    dora_status: 'complete',
  };
  const prs = traceability?.prs || [];
  const filtered = prs.filter((pr) => {
    if (filter === 'linked') return Boolean(pr.link?.issue_key);
    if (filter === 'blocked') return !pr.link?.issue_key;
    return true;
  });

  const setMode = (nextMode) => {
    if (nextMode === mode || modeMutation.isPending) return;
    modeMutation.mutate(nextMode, {
      onError: (error) => toast.error(error?.message || 'Failed to update guardrail mode'),
    });
  };

  const blockedLabel =
    mode === 'enforced'
      ? 'Blocked by gate'
      : mode === 'advisory'
        ? 'Flagged (advisory)'
        : 'Unlinked (allowed)';

  const filterCard = (key, label, value, valueClass) => (
    <button
      type="button"
      data-filter={key}
      aria-pressed={filter === key}
      onClick={() => setFilter((f) => (f === key ? 'all' : key))}
      className={cn(
        'rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        filter === key ? 'border-primary ring-2 ring-primary' : 'border-border'
      )}
    >
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={cn('font-mono text-2xl font-bold', valueClass)}>{value}</div>
    </button>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-5 text-[12px]">
        <Gavel className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span className="font-medium text-foreground">
          Every pull request must link a valid Jira issue before it can merge.
        </span>
        <span className="hidden text-muted-foreground md:inline">{MODE_NOTES[mode]}</span>
        <div className="ml-auto flex items-center gap-1 rounded-lg bg-muted p-0.5 text-[12px]">
          {TRACE_MODES.map((m) => {
            const Icon = MODE_ICONS[m.id];
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                disabled={modeMutation.isPending}
                onClick={() => setMode(m.id)}
                className={cn(
                  'flex h-7 items-center gap-1.5 rounded-md px-2.5 font-medium transition-colors',
                  active
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <section className="flex min-w-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-border bg-background px-6 py-5">
            <div className="mx-auto flex max-w-[1000px] items-center gap-6">
              <RadialRing
                pct={stats.linked_pct}
                size={120}
                label={`${stats.linked_pct}% of gate PRs linked`}
              />
              <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
                {filterCard('all', 'PRs at the gate', stats.total)}
                {filterCard('linked', 'Linked', stats.linked, 'text-success')}
                {filterCard('blocked', blockedLabel, stats.blocked, 'text-destructive')}
                <div className="rounded-xl border border-border bg-card p-3">
                  <div className="text-[11px] text-muted-foreground">DORA data</div>
                  <div className="mt-1">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide',
                        DORA_TONES[stats.dora_status] || DORA_TONES.degraded
                      )}
                    >
                      {String(stats.dora_status || 'degraded').replace('_', ' ')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            <div className="mx-auto max-w-[1000px]">
              <div className="mb-3 flex items-center gap-2">
                <GitMerge className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-[13px] font-semibold">Merge gate — open pull requests</h2>
                <span className="hidden text-[11px] text-muted-foreground md:inline">
                  intent → code → CI → deploy · the Jira link is what makes the chain traceable
                </span>
              </div>
              {loading ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-28 animate-pulse rounded-xl border border-border bg-card"
                    />
                  ))}
                </div>
              ) : filtered.length ? (
                <div className="space-y-2.5">
                  {filtered.map((pr) => (
                    <GateRow key={`${pr.repo_full_name}#${pr.pr_number}`} pr={pr} mode={mode} />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border bg-card/50 p-8 text-center text-[12px] text-muted-foreground">
                  {prs.length
                    ? `No ${filter === 'linked' ? 'linked' : 'blocked'} pull requests at the gate.`
                    : 'No open pull requests at the merge gate right now.'}
                </div>
              )}
            </div>
          </div>
        </section>

        <RationaleSidebar />
      </div>
    </div>
  );
}
