import PropTypes from 'prop-types';
import { cva } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const refPropType = PropTypes.oneOfType([
  PropTypes.func,
  PropTypes.shape({ current: PropTypes.any }),
]);

const alertVariants = cva(
  'relative w-full rounded-lg border p-4 [&>svg~*]:pl-7 [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 [&>svg]:text-foreground',
  {
    variants: {
      variant: {
        default: 'bg-background text-foreground',
        destructive:
          'border-destructive/50 text-destructive dark:border-destructive [&>svg]:text-destructive',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

function Alert({ ref, className, variant, ...props }) {
  return (
    <div ref={ref} role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
  );
}
Alert.displayName = 'Alert';

function AlertTitle({ ref, className, children, ...props }) {
  return (
    <h5
      ref={ref}
      className={cn('mb-1 font-medium leading-none tracking-tight', className)}
      {...props}
    >
      {children}
    </h5>
  );
}
AlertTitle.displayName = 'AlertTitle';

function AlertDescription({ ref, className, ...props }) {
  return <div ref={ref} className={cn('text-sm [&_p]:leading-relaxed', className)} {...props} />;
}
AlertDescription.displayName = 'AlertDescription';

Alert.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
  variant: PropTypes.oneOf(['default', 'destructive']),
};

AlertTitle.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
  children: PropTypes.node,
};

AlertDescription.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

export { Alert, AlertTitle, AlertDescription };
