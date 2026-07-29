import { CheckCircle2, CircleAlert, CircleDashed, ShieldAlert } from 'lucide-react';

import { derivePrReviewReadiness } from '@/pages/Pulse/prReviewReadiness';
import { cn } from '@/lib/utils';

const STATUS_META = {
  blocked: {
    icon: ShieldAlert,
    panel: 'border-rose-500/25 bg-rose-500/[0.04]',
    iconClassName: 'text-rose-600 dark:text-rose-300',
    label: 'text-rose-700 dark:text-rose-200',
  },
  review: {
    icon: CircleAlert,
    panel: 'border-amber-500/25 bg-amber-500/[0.04]',
    iconClassName: 'text-amber-700 dark:text-amber-200',
    label: 'text-amber-700 dark:text-amber-200',
  },
  ready: {
    icon: CheckCircle2,
    panel: 'border-emerald-500/25 bg-emerald-500/[0.04]',
    iconClassName: 'text-emerald-700 dark:text-emerald-200',
    label: 'text-emerald-700 dark:text-emerald-200',
  },
  pending: {
    icon: CircleDashed,
    panel: 'border-sky-500/25 bg-sky-500/[0.04]',
    iconClassName: 'text-sky-700 dark:text-sky-200',
    label: 'text-sky-700 dark:text-sky-200',
  },
};

const CHECK_TONE = {
  fail: 'bg-rose-500',
  warn: 'bg-amber-500',
  pass: 'bg-emerald-500',
  pending: 'bg-sky-500 animate-pulse',
};

export default function PrReviewReadinessPanel({ output }) {
  const readiness = derivePrReviewReadiness(output);
  const meta = STATUS_META[readiness.status] || STATUS_META.pending;
  const StatusIcon = meta.icon;

  return (
    <section
      aria-label="Merge readiness"
      className={cn('rounded-xl border p-4 shadow-sm dark:shadow-none', meta.panel)}
    >
      <div className="flex items-start gap-3">
        <StatusIcon
          className={cn('mt-0.5 h-5 w-5 shrink-0', meta.iconClassName)}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h2 className={cn('text-sm font-black', meta.label)}>{readiness.title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{readiness.summary}</p>
        </div>
      </div>

      <ul className="mt-4 divide-y border-t border-border/70 text-xs dark:border-white/10">
        {readiness.checks.map((check) => (
          <li key={check.id} className="flex gap-2.5 py-2.5 last:pb-0">
            <span
              className={cn('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', CHECK_TONE[check.status])}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="font-semibold text-foreground">{check.label}</div>
              <div className="mt-0.5 leading-relaxed text-muted-foreground">{check.detail}</div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
