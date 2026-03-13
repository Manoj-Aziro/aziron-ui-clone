import { cn } from '@/lib/utils';

function Empty({ ref, className, ...props }) {
  return (
    <div
      ref={ref}
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-background/50 p-12 text-center',
        className
      )}
      {...props}
    />
  );
}
Empty.displayName = 'Empty';

function EmptyHeader({ ref, className, ...props }) {
  return <div ref={ref} className={cn('flex flex-col items-center gap-3', className)} {...props} />;
}
EmptyHeader.displayName = 'EmptyHeader';

function EmptyTitle({ ref, className, ...props }) {
  return (
    <h2
      ref={ref}
      className={cn('text-xl font-semibold tracking-tight text-foreground md:text-2xl', className)}
      {...props}
    />
  );
}
EmptyTitle.displayName = 'EmptyTitle';

function EmptyDescription({ ref, className, ...props }) {
  return (
    <p
      ref={ref}
      className={cn('max-w-md text-sm text-muted-foreground md:text-base', className)}
      {...props}
    />
  );
}
EmptyDescription.displayName = 'EmptyDescription';

function EmptyMedia({ ref, className, variant = 'default', ...props }) {
  return (
    <div
      ref={ref}
      className={cn(
        'flex items-center justify-center rounded-full border border-border/60 bg-muted/40 text-muted-foreground',
        variant === 'icon' ? 'size-16' : 'min-h-[6rem] min-w-[6rem]',
        className
      )}
      {...props}
    />
  );
}
EmptyMedia.displayName = 'EmptyMedia';

function EmptyContent({ ref, className, ...props }) {
  return (
    <div
      ref={ref}
      className={cn('mt-6 flex flex-col items-center justify-center gap-3', className)}
      {...props}
    />
  );
}
EmptyContent.displayName = 'EmptyContent';

export { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle };
