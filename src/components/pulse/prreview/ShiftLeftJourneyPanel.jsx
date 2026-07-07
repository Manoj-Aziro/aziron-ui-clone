import { useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  Ban,
  CheckCircle2,
  Check,
  Clock,
  Code2,
  Feather,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  GitPullRequestArrow,
  Info,
  Link as LinkIcon,
  Link2,
  ShieldCheck,
  ShieldX,
  Sparkles,
  Ticket,
  TrendingUp,
  Unlink,
  X,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { JIRA_KEY_RE } from '@/pages/Pulse/hooks/usePulsePrReviewWorkspace';

// Interactive walkthrough of where the linkage nudge appears before the merge
// gate. The scenarios are illustrative (fixed sample branch/PR); the real
// enforcement console lives on the Traceability tab.

function StageHeader({ step, title, cost, costTone = 'success', costIcon: CostIcon = Feather }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-mono text-[11px] text-muted-foreground">{step}</span>
      <h2 className="text-[14px] font-semibold">{title}</h2>
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium',
          costTone === 'success' && 'bg-success/12 text-success',
          costTone === 'warning' && 'bg-warning/12 text-warning',
          costTone === 'destructive' && 'bg-destructive/12 text-destructive'
        )}
      >
        <CostIcon className="h-3 w-3" />
        cost: {cost}
      </span>
    </div>
  );
}

function Terminal({ title, children }) {
  return (
    <div
      className="overflow-hidden rounded-[10px] border font-mono text-[12.5px] leading-[1.65]"
      style={{ background: 'oklch(0.19 0.03 264)', borderColor: 'oklch(0.32 0.036 257)' }}
    >
      <div
        className="flex items-center gap-1.5 border-b px-3 py-2"
        style={{
          background: 'oklch(0.24 0.032 260)',
          borderColor: 'oklch(0.32 0.036 257)',
          color: 'oklch(0.76 0.03 254)',
        }}
      >
        <span className="h-[11px] w-[11px] rounded-full" style={{ background: '#ff5f57' }} />
        <span className="h-[11px] w-[11px] rounded-full" style={{ background: '#febc2e' }} />
        <span className="h-[11px] w-[11px] rounded-full" style={{ background: '#28c840' }} />
        <span className="ml-2 text-[11px]">{title}</span>
      </div>
      <div className="px-3.5 py-3" style={{ color: 'oklch(0.9 0.01 260)' }}>
        {children}
      </div>
    </div>
  );
}

const T = {
  green: { color: 'oklch(0.72 0.19 150)' },
  blue: { color: 'oklch(0.68 0.14 237)' },
  yellow: { color: 'oklch(0.77 0.16 70)' },
  dim: { color: 'oklch(0.62 0.03 254)' },
  purple: { color: 'oklch(0.71 0.14 290)' },
};

function Stage({ delay = 0, icon: Icon, iconTone, last = false, children }) {
  return (
    <div className="relative flex gap-4 pb-7 last:pb-2">
      {!last ? (
        <span
          className="absolute bottom-[-8px] left-[19px] top-10 w-0.5 bg-border"
          aria-hidden="true"
        />
      ) : null}
      <div
        className={cn(
          'relative z-[1] grid h-10 w-10 shrink-0 place-items-center rounded-xl',
          iconTone
        )}
        style={{ animationDelay: `${delay}ms` }}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function IDEStage() {
  const [popOpen, setPopOpen] = useState(false);
  const [linked, setLinked] = useState(false);
  return (
    <>
      <p className="mb-2.5 mt-0.5 text-[12.5px] text-muted-foreground">
        The IDE status bar carries the linkage state ambiently — one click links, with backlog
        matches suggested.
      </p>
      <div className="overflow-hidden rounded-[10px] border border-border bg-card">
        <div className="flex items-center border-b border-border bg-muted/60 text-[11.5px]">
          <span className="flex items-center gap-1.5 border-r border-border bg-card px-3 py-1.5">
            <FileCode2 className="h-3.5 w-3.5 text-info" />
            RetryBanner.tsx
          </span>
          <span className="flex items-center gap-1.5 border-r border-border px-3 py-1.5 text-muted-foreground">
            <FileCode2 className="h-3.5 w-3.5" />
            useRetry.ts
          </span>
          <span className="ml-auto px-3 text-[11px] text-muted-foreground">UTF-8 · TSX</span>
        </div>
        <div className="bg-muted/30 p-3 font-mono text-[11.5px] leading-relaxed text-muted-foreground">
          <div>
            <span style={T.purple}>export function</span>{' '}
            <span className="text-info">RetryBanner</span>() {'{'}
          </div>
          <div className="pl-4">
            <span style={T.purple}>return</span> show ? <span style={T.green}>&lt;Banner/&gt;</span>{' '}
            : <span style={T.purple}>null</span>;
          </div>
          <div>{'}'}</div>
        </div>
        <div className="flex items-center gap-2.5 bg-primary px-2.5 py-1 text-[11px] text-primary-foreground">
          <span className="flex items-center gap-1">
            <GitBranch className="h-3 w-3" />
            fix-retry-banner
          </span>
          <span className="flex items-center gap-1 opacity-90">
            <GitPullRequest className="h-3 w-3" />
            #874
          </span>
          {linked ? (
            <span
              className="ml-auto flex items-center gap-1 rounded px-1.5 py-0.5"
              style={{ background: 'oklch(0.72 0.19 150)', color: 'oklch(0.15 0.02 260)' }}
            >
              <Link2 className="h-3 w-3" />
              UI-561
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setPopOpen((open) => !open)}
              className="ml-auto flex items-center gap-1 rounded px-1.5 py-0.5"
              style={{ background: 'oklch(var(--warning)/0.9)', color: 'oklch(0.2 0.02 260)' }}
            >
              <Unlink className="h-3 w-3" />
              No Jira issue — link
            </button>
          )}
        </div>
      </div>
      {popOpen && !linked ? (
        <div className="mt-2 w-full max-w-[420px] rounded-lg border border-border bg-card p-2.5 shadow-lg">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] uppercase tracking-wide text-muted-foreground">
            <Sparkles className="h-3 w-3 text-primary" />
            suggested from backlog
          </div>
          <button
            type="button"
            onClick={() => {
              setLinked(true);
              setPopOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-left transition-colors hover:border-primary hover:bg-primary/5"
          >
            <span className="font-mono text-[11px] text-primary">UI-561</span>
            <span className="truncate text-[12px]">Retry banner shows on transient errors</span>
            <ArrowRight className="ml-auto h-3.5 w-3.5 text-muted-foreground" />
          </button>
        </div>
      ) : null}
    </>
  );
}

function PROpenStage() {
  const [passedKey, setPassedKey] = useState('');
  const [manual, setManual] = useState('');
  const [invalid, setInvalid] = useState(false);
  const passing = Boolean(passedKey);

  const passManual = () => {
    const key = manual.trim().toUpperCase();
    if (!JIRA_KEY_RE.test(key)) {
      setInvalid(true);
      return;
    }
    setPassedKey(key);
  };

  return (
    <>
      <p className="mb-2.5 mt-0.5 text-[12.5px] text-muted-foreground">
        On PR open, a <b className="text-foreground">required status check</b> surfaces inline —
        resolvable right here, before review even starts.
      </p>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-[12px] text-muted-foreground">
          <GitPullRequest className="h-4 w-4 text-success" />
          <span className="font-mono text-foreground">aziron-ui #874</span>
          <span>Hotfix: disable retry banner</span>
        </div>
        <div
          className={cn(
            'flex items-center gap-3 border-b border-border px-4 py-3 transition-colors',
            passing ? 'bg-success/5' : 'bg-destructive/5'
          )}
        >
          <span
            className={cn(
              'grid h-6 w-6 shrink-0 place-items-center rounded-full',
              passing ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive'
            )}
          >
            {passing ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-medium">
              traceability / jira-link —{' '}
              {passing ? (
                <span className="text-success">Passing</span>
              ) : (
                <span className="text-destructive">Failing</span>
              )}
            </div>
            <div className="text-[11.5px] text-muted-foreground">
              {passing ? (
                <>
                  Linked to <span className="font-mono text-foreground">{passedKey}</span> ·
                  traceable intent → code → deploy
                </>
              ) : (
                <>Required · this pull request isn&apos;t linked to a Jira issue</>
              )}
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
            Required
          </span>
        </div>
        <div className="p-4">
          {passing ? (
            <div className="flex items-center gap-2 text-[12.5px] text-success">
              <CheckCircle2 className="h-4 w-4" />
              Linked to <span className="font-mono">{passedKey}</span>. The required check now
              passes — review can proceed.
            </div>
          ) : (
            <div className="flex items-start gap-2.5">
              <LinkIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="flex-1">
                <div className="text-[12.5px] font-medium">
                  Link a Jira issue to unblock this PR
                </div>
                <p className="mb-2.5 mt-0.5 text-[11.5px] text-muted-foreground">
                  Pulse matched these from the backlog by branch &amp; author. Picking one links the
                  PR and passes the check.
                </p>
                <div className="space-y-1.5">
                  {[
                    ['UI-561', 'Retry banner shows on transient errors', '92% match'],
                    ['UI-559', 'Edge-case: retry UI polish', '64% match'],
                  ].map(([key, summary, match]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPassedKey(key)}
                      className="flex w-full items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-left transition-colors hover:border-primary hover:bg-primary/5"
                    >
                      <span className="shrink-0 font-mono text-[11px] text-primary">{key}</span>
                      <span className="truncate text-[12px]">{summary}</span>
                      <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">
                        {match}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <div
                    className={cn(
                      'flex h-9 flex-1 items-center gap-2 rounded-lg border bg-background px-2.5',
                      invalid ? 'border-destructive ring-1 ring-destructive/40' : 'border-border'
                    )}
                  >
                    <Ticket className="h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      value={manual}
                      onChange={(e) => {
                        setManual(e.target.value);
                        setInvalid(false);
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && passManual()}
                      placeholder={
                        invalid ? 'Enter a valid key like UI-123' : 'or paste a key — UI-123'
                      }
                      aria-label="Jira issue key"
                      className="flex-1 bg-transparent font-mono text-[12px] outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={passManual}
                    className="h-9 rounded-lg bg-primary px-3 text-[12px] font-medium text-primary-foreground hover:opacity-90"
                  >
                    Link
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-border bg-muted/35 px-4 py-3">
          {passing ? (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              All required checks passed.
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-destructive">
              <Ban className="h-3.5 w-3.5" />
              Merging is blocked — required check failing.
            </span>
          )}
          <button
            type="button"
            disabled={!passing}
            className={cn(
              'ml-auto h-9 rounded-lg px-4 text-[12.5px] font-medium transition-colors',
              passing
                ? 'bg-success text-white hover:opacity-90'
                : 'cursor-not-allowed bg-muted text-muted-foreground'
            )}
          >
            Merge pull request
          </button>
        </div>
      </div>
    </>
  );
}

export default function ShiftLeftJourneyPanel({ onOpenGate }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-3 border-b border-border bg-background px-5 py-2.5 text-[12px]">
        <Info className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span className="font-medium text-foreground">
          Enforce at the gate, but resolve at the point of work.
        </span>
        <span className="hidden text-muted-foreground md:inline">
          The same linkage requirement is surfaced at every earlier step — where fixing it is nearly
          free.
        </span>
        <span className="ml-auto hidden items-center gap-2 text-[11px] text-muted-foreground md:flex">
          <TrendingUp className="h-3.5 w-3.5" />
          cost to fix grows left → right
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-6 md:px-8">
        <div className="mx-auto max-w-[860px] space-y-1">
          <Stage icon={GitBranch} iconTone="bg-info/12 text-info">
            <StageHeader step="STEP 1 · LOCAL" title="Branch created" cost="trivial" />
            <p className="mb-2.5 mt-0.5 text-[12.5px] text-muted-foreground">
              Pulse checks the branch name for a Jira key the moment it&apos;s created and offers to
              bake one in.
            </p>
            <Terminal title="zsh — aziron-ui">
              <div>
                <span style={T.green}>➜</span> <span style={T.blue}>aziron-ui</span> git checkout -b
                fix-retry-banner
              </div>
              <div style={T.dim}>Switched to a new branch &apos;fix-retry-banner&apos;</div>
              <div className="mt-1.5">
                <span style={T.purple}>pulse</span>{' '}
                <span style={T.yellow}>⚠ this branch has no Jira key.</span> Reviews will block at
                merge without one.
              </div>
              <div style={T.dim}>
                {'      '}suggestion — include the key so linkage is automatic:
              </div>
              <div>
                <span style={T.green}>➜</span> git branch -m{' '}
                <span style={T.green}>UI-561/fix-retry-banner</span>{' '}
                <span style={T.dim}># or link later, your call</span>
                <span className="animate-pulse">▊</span>
              </div>
            </Terminal>
          </Stage>

          <Stage icon={GitCommitHorizontal} iconTone="bg-info/12 text-info" delay={50}>
            <StageHeader step="STEP 2 · COMMIT HOOK" title="First commit" cost="seconds" />
            <p className="mb-2.5 mt-0.5 text-[12.5px] text-muted-foreground">
              A <code className="text-[11px]">commit-msg</code> hook validates the trailer locally —
              a nudge, not a hard block, so flow isn&apos;t interrupted.
            </p>
            <Terminal title="zsh — commit-msg hook">
              <div>
                <span style={T.green}>➜</span> git commit -m{' '}
                <span style={T.yellow}>&quot;disable retry banner on transient errors&quot;</span>
              </div>
              <div className="mt-1">
                <span style={T.purple}>pulse › commit-msg</span>{' '}
                <span style={T.yellow}>no Jira reference found in message or branch.</span>
              </div>
              <div style={T.dim}>
                {'      '}add one to keep this commit traceable:{' '}
                <span style={T.green}>Refs: UI-561</span>
              </div>
              <div style={T.dim}>
                {'      '}auto-add with:{' '}
                <span style={T.blue}>git commit --amend --trailer &quot;Refs: UI-561&quot;</span>
              </div>
              <div className="mt-1" style={T.green}>
                ✓ commit created (advisory — will be required at PR)
              </div>
            </Terminal>
          </Stage>

          <Stage icon={Code2} iconTone="bg-info/12 text-info" delay={100}>
            <StageHeader step="STEP 3 · EDITOR" title="While you code" cost="inline" />
            <IDEStage />
          </Stage>

          <Stage icon={GitPullRequestArrow} iconTone="bg-warning/15 text-warning" delay={150}>
            <StageHeader
              step="STEP 4 · PULL REQUEST OPENED"
              title="The required check appears"
              cost="minutes"
              costTone="warning"
              costIcon={Clock}
            />
            <PROpenStage />
          </Stage>

          <Stage icon={ShieldX} iconTone="bg-destructive/12 text-destructive" delay={200} last>
            <StageHeader
              step="STEP 5 · MERGE GATE"
              title="The enforcement point"
              cost="highest"
              costTone="destructive"
              costIcon={AlertOctagon}
            />
            <p className="mb-2.5 mt-0.5 text-[12.5px] text-muted-foreground">
              If it somehow reaches here unlinked, the hard block stops the merge — the last line,
              not the first.
            </p>
            <button
              type="button"
              onClick={onOpenGate}
              className="group flex w-full items-center gap-3 rounded-xl border-2 border-primary/25 bg-primary/5 p-3.5 text-left transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary/12 text-primary">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span className="flex-1">
                <span className="block text-[13px] font-semibold">
                  Open the Traceability Guardrail console
                </span>
                <span className="block text-[11.5px] text-muted-foreground">
                  See the merge gate, compliance rate &amp; enforcement modes.
                </span>
              </span>
              <ArrowRight className="h-4 w-4 text-primary transition-transform group-hover:translate-x-0.5" />
            </button>
          </Stage>
        </div>
      </div>
    </div>
  );
}
