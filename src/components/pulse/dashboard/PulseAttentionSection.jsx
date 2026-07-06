import { AlertOctagon, ChevronRight, CircleDot } from 'lucide-react';
import { Link } from 'react-router-dom';

import { EmptyState } from '@/components/pulse/atoms';
import { cn } from '@/lib/utils';

import { AttentionSkeleton } from './PulseDashboardSkeletons';

const ATTENTION_TONES = {
  warning: {
    rail: 'bg-warning',
    chip: 'bg-warning/15 text-warning',
    badge: 'bg-warning/15 text-warning',
  },
  destructive: {
    rail: 'bg-destructive',
    chip: 'bg-destructive/15 text-destructive',
    badge: 'bg-destructive/15 text-destructive',
  },
  info: {
    rail: 'bg-info',
    chip: 'bg-info/15 text-info',
    badge: 'bg-info/15 text-info',
  },
  muted: {
    rail: 'bg-muted-foreground',
    chip: 'bg-muted text-muted-foreground',
    badge: 'bg-muted text-muted-foreground',
  },
  success: {
    rail: 'bg-success',
    chip: 'bg-success/15 text-success',
    badge: 'bg-success/15 text-success',
  },
};

function AttentionRow({ item }) {
  const tone = ATTENTION_TONES[item.tone] || ATTENTION_TONES.muted;
  const Icon = item.icon;
  const Action = item.to ? Link : 'button';
  const actionProps = item.to
    ? { to: item.to }
    : { type: 'button', onClick: item.onAction, disabled: item.actionDisabled };

  return (
    <li className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40">
      <span className={cn('w-1 self-stretch rounded-full', tone.rail)} />
      <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg', tone.chip)}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              tone.badge
            )}
          >
            {item.badge}
          </span>
          <span className="truncate text-sm font-medium">{item.title}</span>
        </div>
        <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
          {item.detail}
        </div>
      </div>
      {item.actionLabel ? (
        <Action
          {...actionProps}
          className={cn(
            'hidden h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors sm:inline-flex',
            item.primary
              ? 'bg-primary text-primary-foreground hover:opacity-90'
              : 'border border-border bg-card hover:bg-accent',
            item.actionDisabled && 'pointer-events-none opacity-60'
          )}
        >
          {item.actionLabel}
          <ChevronRight className="h-3.5 w-3.5" />
        </Action>
      ) : null}
    </li>
  );
}

export default function PulseAttentionSection({
  error,
  items,
  loading,
  onOpenInboxDrilldown,
  viewportRef,
}) {
  return (
    <section
      ref={viewportRef}
      aria-label="Needs attention"
      className="pulse-grid overflow-hidden rounded-xl border border-border bg-card"
    >
      {loading ? (
        <AttentionSkeleton />
      ) : (
        <>
          <div className="flex items-center justify-between border-b border-border bg-card/60 px-4 py-3 backdrop-blur">
            <div className="flex items-center gap-2.5">
              <CircleDot className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">Needs attention</h2>
              <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[11px] text-primary">
                {items.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenInboxDrilldown}
              className="hidden rounded-md px-2 py-1 text-[11px] font-medium hover:bg-accent sm:inline-flex"
            >
              severity
            </button>
          </div>

          {error ? (
            <div className="p-4">
              <EmptyState icon={AlertOctagon} title="Attention feed unavailable" className="py-10">
                {error.message || 'Pulse could not assemble dashboard alerts right now.'}
              </EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <AttentionRow key={item.key} item={item} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
