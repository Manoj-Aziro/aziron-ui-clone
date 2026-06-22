import { useState } from 'react';
import { Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';

// RunRail — building blocks for the sticky right-hand rail on session run pages
// (RCA / PR review), per the aziron-pulse-rca-run / aziron-pulse-pr-review-run
// prototypes: ONE card holding a summary strip (headline + outcome chips +
// expandable detail), a horizontal progress stepper, and a tab strip whose
// panes scroll internally instead of stretching the page.

export function RailCard({ children, className, panelClassName }) {
  return (
    <aside
      className={cn(
        'min-w-0 lg:sticky lg:top-4 lg:h-[calc(100vh-7rem)] lg:max-h-[calc(100vh-7rem)]',
        className
      )}
    >
      <div
        className={cn(
          'flex h-full max-h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-background shadow-sm',
          panelClassName
        )}
      >
        {children}
      </div>
    </aside>
  );
}

// Outcome chip — small bordered tag in the summary strip. tone: ok | warn | err | muted.
const ochipTone = {
  ok: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  warn: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  err: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300',
  muted: 'border-border text-muted-foreground',
};

export function OutcomeChip({ tone = 'muted', children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold',
        ochipTone[tone] || ochipTone.muted
      )}
    >
      {children}
    </span>
  );
}

// Summary strip: headline + outcome chips, with an expandable detail section.
// While the run is active and no output exists yet, renders the working state.
export function RailSummary({ working, workingNote, headline, chips, detail }) {
  const [open, setOpen] = useState(false);
  if (working) {
    return (
      <div className="px-4 pb-3 pt-4">
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
          {workingNote || 'Working… results appear here when the run completes.'}
        </div>
        {chips?.length ? <div className="mt-2.5 flex flex-wrap gap-1.5">{chips}</div> : null}
      </div>
    );
  }
  return (
    <div className="px-4 pb-3 pt-4">
      {headline ? (
        <p className="m-0 text-[13px] font-semibold leading-relaxed text-foreground">{headline}</p>
      ) : null}
      {chips?.length ? <div className="mt-2 flex flex-wrap gap-1.5">{chips}</div> : null}
      {detail ? (
        <>
          {open ? (
            <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-foreground/85">
              {detail}
            </div>
          ) : null}
          <button
            type="button"
            className="mt-2 text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? 'Less ↑' : 'More ↓'}
          </button>
        </>
      ) : null}
    </div>
  );
}

// Horizontal progress stepper. steps: [{ key, label, icon: LucideIcon, state }]
// state: 'done' | 'running' | 'warn' | 'failed' | 'pending'.
const stepDot = {
  done: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-300',
  running: 'border-sky-500/60 text-sky-600 dark:text-sky-300 animate-pulse',
  warn: 'border-amber-500/40 text-amber-600 dark:text-amber-300',
  failed: 'border-red-500/40 text-red-600 dark:text-red-300',
  pending: 'border-border text-muted-foreground/60',
};

export function RailStepper({ label, meta, steps = [] }) {
  return (
    <div className="border-t px-4 pb-3 pt-3">
      <div className="mb-2.5 flex items-center text-[9.5px] font-bold uppercase tracking-[0.13em] text-muted-foreground">
        <span>{label}</span>
        {meta ? (
          <span className="ml-auto font-semibold normal-case tracking-normal">{meta}</span>
        ) : null}
      </div>
      <div className="flex items-center">
        {steps.map((step, i) => {
          const Icon = step.icon;
          const state = step.state || 'pending';
          return (
            <div key={step.key} className="contents">
              {i > 0 ? (
                <span
                  className={cn(
                    'h-0.5 min-w-[6px] flex-1 rounded',
                    state === 'pending' ? 'bg-border' : 'bg-emerald-500/30'
                  )}
                />
              ) : null}
              <div className="flex w-[58px] flex-none flex-col items-center gap-1">
                <span
                  className={cn(
                    'grid h-7 w-7 place-items-center rounded-lg border-[1.5px] bg-background',
                    stepDot[state]
                  )}
                >
                  {state === 'running' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : Icon ? (
                    <Icon className="h-3.5 w-3.5" />
                  ) : null}
                </span>
                <span
                  className={cn(
                    'text-[9px] font-bold',
                    state === 'running'
                      ? 'text-sky-600 dark:text-sky-300'
                      : state === 'failed'
                        ? 'text-red-600 dark:text-red-300'
                        : 'text-muted-foreground'
                  )}
                >
                  {step.label}
                  {state === 'done' ? <span className="text-emerald-500"> ✓</span> : null}
                  {state === 'failed' ? <span> ✕</span> : null}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Tab strip + internally-scrolling panes. tabs: [{ id, label, content }].
export function RailTabs({ tabs = [], initial }) {
  const [active, setActive] = useState(initial || tabs[0]?.id);
  const current = tabs.find((t) => t.id === active) || tabs[0];
  return (
    <>
      <div className="flex-none overflow-x-auto border-t px-2.5 pt-2">
        <div className="flex min-w-max gap-0.5 sm:min-w-0">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActive(t.id)}
              className={cn(
                'flex-1 rounded-t-lg border-b-2 px-1 py-1.5 text-[11px] font-bold transition',
                t.id === (current?.id || active)
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 max-xl:max-h-[320px]">
        {current?.content}
      </div>
    </>
  );
}

// ── small pane primitives shared by the tab contents ──

export function SecHeader({ children, className }) {
  return (
    <div
      className={cn(
        'mb-1.5 mt-3 text-[9.5px] font-bold uppercase tracking-[0.13em] text-muted-foreground first:mt-0',
        className
      )}
    >
      {children}
    </div>
  );
}

export function RailKV({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 text-[11.5px] text-muted-foreground">
      <span>{label}</span>
      <span className="font-semibold text-foreground">{children}</span>
    </div>
  );
}

export function FileRow({ path, meta, dotClassName }) {
  return (
    <div className="flex items-center gap-2 py-0.5 text-[11px]">
      <span className={cn('h-1.5 w-1.5 flex-none rounded-full', dotClassName || 'bg-violet-500')} />
      <span
        className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-sky-600 dark:text-sky-400"
        style={{ direction: 'rtl', textAlign: 'left' }}
        title={path}
      >
        <bdi>{path}</bdi>
      </span>
      {meta ? (
        <span className="flex-none font-mono text-[10px] text-muted-foreground">{meta}</span>
      ) : null}
    </div>
  );
}

export function EvidenceBlock({ children }) {
  return (
    <div className="my-1.5 border-l-2 border-border py-0.5 pl-2.5 text-[11.5px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
      {children}
    </div>
  );
}

export function StatTile({ value, label }) {
  return (
    <div className="rounded-lg border px-2.5 py-2">
      <div className="text-sm font-extrabold text-foreground">{value}</div>
      <div className="text-[9.5px] font-bold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
    </div>
  );
}

// formatTokens — 1234 → "1.2k", 3697697 → "3.7M"
export function formatTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(v);
}

// Session spend priced server-side by the canonical llmcost model
// (metadata.llm_usage.cost_usd). '—' when no priced calls were recorded.
export function formatCostUsd(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  if (v >= 1) return `$${v.toFixed(2)}`;
  if (v >= 0.01) return `$${v.toFixed(3)}`;
  return `$${v.toFixed(4)}`;
}
