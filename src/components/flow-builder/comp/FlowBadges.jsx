import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function FlowVisibilityBadge({ visibility }) {
  const isPublic = visibility === 'public';
  const outline = isPublic
    ? 'border-primary/35 bg-primary/10 text-primary dark:bg-primary/15'
    : 'border-border bg-muted/80 text-muted-foreground';

  return (
    <Badge
      variant="outline"
      className={cn('h-6 gap-1 rounded-full px-2 py-0 text-xs font-semibold', outline)}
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
  if (flow?.last_execution?.status === 'failed') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="destructive"
          className="h-6 gap-1 rounded-full px-2 py-0 text-xs font-semibold"
        >
          <span className="size-1.5 shrink-0 rounded-full bg-destructive-foreground" />
          Error
        </Badge>
        <FlowVisibilityBadge visibility={flow.visibility} />
      </div>
    );
  }

  return <FlowVisibilityBadge visibility={flow.visibility} />;
}
