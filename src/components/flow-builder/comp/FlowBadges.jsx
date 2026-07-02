import PropTypes from 'prop-types';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { isFlowFailed } from './flowStatus';

export function FlowVisibilityBadge({ visibility }) {
  const isPublic = visibility === 'public';
  const tone = isPublic
    ? 'bg-primary/10 text-primary ring-1 ring-inset ring-primary/25 dark:bg-primary/15'
    : 'bg-muted text-muted-foreground ring-1 ring-inset ring-border';

  return (
    <Badge
      variant="outline"
      className={cn(
        'h-5 gap-1.5 rounded-full border-transparent px-2 py-0 text-[11px] font-semibold',
        tone
      )}
    >
      <span
        className={cn(
          'size-1.5 shrink-0 rounded-full',
          isPublic ? 'bg-primary' : 'bg-muted-foreground'
        )}
      />
      {isPublic ? 'Public' : 'Private'}
    </Badge>
  );
}

export function FlowAccessBadge({ flow }) {
  if (isFlowFailed(flow)) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge
          variant="outline"
          className="h-5 gap-1.5 rounded-full border-transparent bg-destructive/10 px-2 py-0 text-[11px] font-semibold text-destructive ring-1 ring-inset ring-destructive/25"
        >
          <span className="size-1.5 shrink-0 rounded-full bg-destructive motion-safe:animate-flow-pulse-ring" />
          {'Error'}
        </Badge>
        <FlowVisibilityBadge visibility={flow.visibility} />
      </div>
    );
  }

  return <FlowVisibilityBadge visibility={flow.visibility} />;
}

FlowVisibilityBadge.propTypes = {
  visibility: PropTypes.string,
};

FlowAccessBadge.propTypes = {
  flow: PropTypes.shape({
    visibility: PropTypes.string,
    status: PropTypes.string,
    last_execution: PropTypes.shape({
      status: PropTypes.string,
    }),
  }),
};
