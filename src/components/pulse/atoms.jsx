import { useState } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import {
  statusTone,
  severityTone,
  deriveSeverity,
  githubAvatarUrl,
  initials,
  inboxOwner,
  verdictTone,
  verdictLabel,
} from '@/lib/pulse/format';

// Tinted rounded square holding a Lucide icon — the recurring accent used on KPI tiles,
// activity rows, and session headers. Pass tone classes (e.g. "bg-primary/10 text-primary").
export function IconChip({ icon: Icon, className, size = 'h-8 w-8', iconClassName = 'h-4 w-4' }) {
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-lg', size, className)}>
      <Icon className={iconClassName} />
    </span>
  );
}

const RUNNING = new Set(['running', 'in_progress']);

export function StatusPill({ value, className }) {
  const status = value || 'new';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize',
        statusTone[value] || statusTone.new,
        className
      )}
    >
      {RUNNING.has(status) ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : null}
      {status}
    </span>
  );
}

export function SeverityChip({ item, className }) {
  const severity = deriveSeverity(item);
  if (severity.key === 'Unprioritized') return null;
  return (
    <span
      className={cn(
        'rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        severity.tone,
        className
      )}
    >
      {severity.label}
    </span>
  );
}

// Compact review-verdict badge (APPROVE / COMMENT / CHANGES). Renders nothing without a verdict.
export function VerdictBadge({ verdict, className }) {
  if (!verdict) return null;
  return (
    <span
      className={cn(
        'rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide',
        verdictTone[verdict] || 'border-border text-muted-foreground',
        className
      )}
    >
      {verdictLabel[verdict] || verdict.replace('_', ' ')}
    </span>
  );
}

// Author/assignee as a GitHub avatar with initials fallback. `login` may be a handle or a
// free-text name; the avatar URL is only used for plausible single handles.
export function AuthorAvatar({ login, size = 'h-6 w-6', showName = false }) {
  if (!login) return null;
  const url = githubAvatarUrl(login);
  return (
    <span className="inline-flex items-center gap-1.5">
      <Avatar className={cn(size, 'border')}>
        {url ? <AvatarImage src={url} alt={login} /> : null}
        <AvatarFallback className="bg-muted text-[10px] font-medium text-muted-foreground">
          {initials(login)}
        </AvatarFallback>
      </Avatar>
      {showName ? <span className="truncate text-xs text-muted-foreground">{login}</span> : null}
    </span>
  );
}

export function ItemOwnerAvatar({ item, ...props }) {
  return <AuthorAvatar login={inboxOwner(item)} {...props} />;
}

// Pulsing "live" dot (emerald ping halo + solid core). Promoted from the session-detail
// page so the command center, session header, and activity rail share one indicator.
export function LiveDot({ size = 'h-2 w-2', className }) {
  return (
    <span className={cn('relative inline-flex', size, className)} title="Live">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
      <span className={cn('relative inline-flex rounded-full bg-emerald-500', size)} />
    </span>
  );
}

// Rounded meta chip (optional leading icon + content). Used for runner/branch/model strips.
export function Chip({ icon: Icon, children, className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground',
        className
      )}
    >
      {Icon ? <Icon className="h-3.5 w-3.5 text-muted-foreground/70" /> : null}
      {children}
    </span>
  );
}

// Explicit priority badge (P0–P3) for when you already know the level. For inbox items,
// prefer SeverityChip (derives the level from GitHub labels).
export function PriorityBadge({ level, className }) {
  if (!level || level === 'Unprioritized') return null;
  return (
    <span
      className={cn(
        'rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        severityTone[level] || severityTone.P3,
        className
      )}
    >
      {level}
    </span>
  );
}

// Segmented control / tab switcher. options: [{ value, label, count?, icon? }].
export function Segmented({ options, value, onChange, className }) {
  return (
    <div className={cn('inline-flex gap-1 rounded-lg border bg-muted/40 p-1', className)}>
      {options.map((opt) => {
        const Icon = opt.icon;
        const on = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange?.(opt.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition',
              on
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
            {opt.label}
            {opt.count != null ? (
              <span className="font-mono text-[10px] opacity-70">{opt.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

// Designed empty state (icon tile + title + subtext) — replaces bare gray text in the
// session-detail RCA/Context panels and elsewhere.
export function EmptyState({ icon: Icon, title, children, className }) {
  return (
    <div className={cn('flex flex-col items-center gap-2 px-4 py-6 text-center', className)}>
      {Icon ? (
        <span className="grid h-9 w-9 place-items-center rounded-xl border bg-muted/40 text-muted-foreground">
          <Icon className="h-[18px] w-[18px]" />
        </span>
      ) : null}
      {title ? <div className="text-xs font-semibold text-muted-foreground">{title}</div> : null}
      {children ? (
        <div className="max-w-[220px] text-[11px] leading-relaxed text-muted-foreground/80">
          {children}
        </div>
      ) : null}
    </div>
  );
}

// Collapsible tool-call card: a server/tool chip, an optional result badge + timestamp,
// the arguments rendered as a code block (not raw inline JSON), and a structured-result
// body via children. Self-contained open/close.
export function ToolCallCard({
  server,
  tool,
  badge,
  args,
  timestamp,
  children,
  defaultOpen = false,
  className,
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={cn('overflow-hidden rounded-xl border bg-card shadow-sm', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full min-w-0 items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-muted/40"
      >
        <span className="inline-flex min-w-0 items-center overflow-hidden rounded-md border border-primary/30 font-mono text-[11px] font-bold">
          {server ? (
            <span className="shrink-0 bg-primary/10 px-2 py-0.5 text-primary">{server}</span>
          ) : null}
          <span className="truncate bg-muted px-2 py-0.5 text-foreground">{tool}</span>
        </span>
        {badge ? (
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
            {badge}
          </span>
        ) : null}
        {timestamp ? (
          <span className="ml-auto font-mono text-[11px] text-muted-foreground">{timestamp}</span>
        ) : null}
        <ChevronRight
          className={cn(
            'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
            !timestamp && 'ml-auto',
            open && 'rotate-90'
          )}
        />
      </button>
      {open ? (
        <div className="space-y-2.5 border-t p-3.5">
          {args != null ? (
            <div>
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Arguments
              </div>
              <pre className="overflow-x-auto rounded-lg border bg-background px-3 py-2.5 font-mono text-[11px] leading-relaxed text-foreground">
                {typeof args === 'string' ? args : JSON.stringify(args, null, 2)}
              </pre>
            </div>
          ) : null}
          {children}
        </div>
      ) : null}
    </div>
  );
}
