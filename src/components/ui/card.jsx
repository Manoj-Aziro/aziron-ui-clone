import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';

const refPropType = PropTypes.oneOfType([
  PropTypes.func,
  PropTypes.shape({ current: PropTypes.any }),
]);

function Card({ ref, className, hoverable = true, ...props }) {
  return (
    <div
      ref={ref}
      className={cn(
        'rounded-xl border bg-card text-card-foreground shadow',
        hoverable && 'hover:shadow-lg hover:bg-sidebar',
        className
      )}
      {...props}
    />
  );
}
Card.displayName = 'Card';
Card.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
  hoverable: PropTypes.bool,
};

function CardHeader({ ref, className, ...props }) {
  return <div ref={ref} className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />;
}
CardHeader.displayName = 'CardHeader';
CardHeader.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

function CardTitle({ ref, className, ...props }) {
  return (
    <div
      ref={ref}
      className={cn('font-semibold leading-none tracking-tight', className)}
      {...props}
    />
  );
}
CardTitle.displayName = 'CardTitle';
CardTitle.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

function CardDescription({ ref, className, ...props }) {
  return <div ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />;
}
CardDescription.displayName = 'CardDescription';
CardDescription.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

function CardContent({ ref, className, ...props }) {
  return <div ref={ref} className={cn('p-6 pt-0', className)} {...props} />;
}
CardContent.displayName = 'CardContent';
CardContent.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

function CardFooter({ ref, className, ...props }) {
  return <div ref={ref} className={cn('flex items-center p-6 pt-0', className)} {...props} />;
}
CardFooter.displayName = 'CardFooter';
CardFooter.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent };
