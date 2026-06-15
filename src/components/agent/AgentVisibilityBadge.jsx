import { Globe, Lock } from 'lucide-react';
import PropTypes from 'prop-types';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function AgentVisibilityBadge({ visibility }) {
  const isPublic = visibility === 'public';
  const Icon = isPublic ? Globe : Lock;

  return (
    <Badge
      variant="outline"
      className={cn(
        'h-6 gap-1 rounded-full px-2 py-0 text-xs font-semibold',
        isPublic
          ? 'border-primary/35 bg-primary/10 text-primary dark:bg-primary/15'
          : 'border-border bg-muted/80 text-muted-foreground'
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      {isPublic ? 'Public' : 'Private'}
    </Badge>
  );
}

AgentVisibilityBadge.propTypes = {
  visibility: PropTypes.string,
};

export function AgentStatusDot({ status, className }) {
  const isActive = String(status || '').toLowerCase() === 'active';

  return (
    <span
      aria-hidden
      title={isActive ? 'Active' : 'Disabled'}
      className={cn(
        'size-2 shrink-0 rounded-full',
        isActive ? 'bg-emerald-500' : 'bg-muted-foreground/60',
        className
      )}
    />
  );
}

AgentStatusDot.propTypes = {
  status: PropTypes.string,
  className: PropTypes.string,
};
