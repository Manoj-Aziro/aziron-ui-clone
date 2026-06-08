import { Loader2 } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import {
  statusTone,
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
