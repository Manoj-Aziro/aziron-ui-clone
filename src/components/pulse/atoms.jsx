import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import {
  statusTone,
  deriveSeverity,
  githubAvatarUrl,
  initials,
  inboxOwner,
} from '@/lib/pulse/format';

export function StatusPill({ value, className }) {
  return (
    <span
      className={cn(
        'rounded-full border px-2 py-0.5 text-xs',
        statusTone[value] || statusTone.new,
        className
      )}
    >
      {value || 'new'}
    </span>
  );
}

export function SeverityChip({ item, className }) {
  const severity = deriveSeverity(item);
  if (severity.key === 'Unprioritized') return null;
  return (
    <span
      className={cn(
        'rounded-full border px-2 py-0.5 text-xs font-medium',
        severity.tone,
        className
      )}
    >
      {severity.label}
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
