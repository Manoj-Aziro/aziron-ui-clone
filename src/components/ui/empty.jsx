import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';

const refPropType = PropTypes.oneOfType([
  PropTypes.func,
  PropTypes.shape({ current: PropTypes.any }),
]);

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
Empty.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

function EmptyHeader({ ref, className, ...props }) {
  return <div ref={ref} className={cn('flex flex-col items-center gap-3', className)} {...props} />;
}
EmptyHeader.displayName = 'EmptyHeader';
EmptyHeader.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

function EmptyTitle({ ref, className, children, ...props }) {
  return (
    <h2
      ref={ref}
      className={cn('text-xl font-semibold tracking-tight text-foreground md:text-2xl', className)}
      {...props}
    >
      {children}
    </h2>
  );
}
EmptyTitle.displayName = 'EmptyTitle';
EmptyTitle.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
  children: PropTypes.node,
};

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
EmptyDescription.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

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
EmptyMedia.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
  variant: PropTypes.string,
};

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
EmptyContent.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

export { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle };
