import * as React from 'react';

import { cn } from '@/lib/utils';

const Empty = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-background/50 p-12 text-center',
      className
    )}
    {...props}
  />
));
Empty.displayName = 'Empty';

const EmptyHeader = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('flex flex-col items-center gap-3', className)} {...props} />
));
EmptyHeader.displayName = 'EmptyHeader';

const EmptyTitle = React.forwardRef(({ className, ...props }, ref) => (
  <h2
    ref={ref}
    className={cn('text-xl font-semibold tracking-tight text-foreground md:text-2xl', className)}
    {...props}
  />
));
EmptyTitle.displayName = 'EmptyTitle';

const EmptyDescription = React.forwardRef(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn('max-w-md text-sm text-muted-foreground md:text-base', className)}
    {...props}
  />
));
EmptyDescription.displayName = 'EmptyDescription';

const EmptyMedia = React.forwardRef(({ className, variant = 'default', ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'flex items-center justify-center rounded-full border border-border/60 bg-muted/40 text-muted-foreground',
      variant === 'icon' ? 'size-16' : 'min-h-[6rem] min-w-[6rem]',
      className
    )}
    {...props}
  />
));
EmptyMedia.displayName = 'EmptyMedia';

const EmptyContent = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('mt-6 flex flex-col items-center justify-center gap-3', className)}
    {...props}
  />
));
EmptyContent.displayName = 'EmptyContent';

export { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle };
