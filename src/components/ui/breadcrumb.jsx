import { Slot } from '@radix-ui/react-slot';
import { ChevronRight, MoreHorizontal } from 'lucide-react';
import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';

const refPropType = PropTypes.oneOfType([
  PropTypes.func,
  PropTypes.shape({ current: PropTypes.any }),
]);

function Breadcrumb({ ref, ...props }) {
  return <nav ref={ref} aria-label="breadcrumb" {...props} />;
}
Breadcrumb.displayName = 'Breadcrumb';
Breadcrumb.propTypes = {
  ref: refPropType,
};

function BreadcrumbList({ ref, className, ...props }) {
  return (
    <ol
      ref={ref}
      className={cn(
        'flex flex-wrap items-center gap-1.5 break-words text-sm text-muted-foreground sm:gap-2.5',
        className
      )}
      {...props}
    />
  );
}
BreadcrumbList.displayName = 'BreadcrumbList';
BreadcrumbList.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

function BreadcrumbItem({ ref, className, ...props }) {
  return <li ref={ref} className={cn('inline-flex items-center gap-1.5', className)} {...props} />;
}
BreadcrumbItem.displayName = 'BreadcrumbItem';
BreadcrumbItem.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

function BreadcrumbLink({ ref, asChild, className, ...props }) {
  const Comp = asChild ? Slot : 'a';
  return (
    <Comp
      ref={ref}
      className={cn('transition-colors hover:text-foreground', className)}
      {...props}
    />
  );
}
BreadcrumbLink.displayName = 'BreadcrumbLink';
BreadcrumbLink.propTypes = {
  ref: refPropType,
  asChild: PropTypes.bool,
  className: PropTypes.string,
};

function BreadcrumbPage({ ref, className, ...props }) {
  return (
    <span
      ref={ref}
      aria-disabled="true"
      aria-current="page"
      className={cn('font-normal text-foreground', className)}
      {...props}
    />
  );
}
BreadcrumbPage.displayName = 'BreadcrumbPage';
BreadcrumbPage.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

const BreadcrumbSeparator = ({ children, className, ...props }) => (
  <li aria-hidden="true" className={cn('[&>svg]:w-3.5 [&>svg]:h-3.5', className)} {...props}>
    {children ?? <ChevronRight />}
  </li>
);
BreadcrumbSeparator.displayName = 'BreadcrumbSeparator';
BreadcrumbSeparator.propTypes = {
  children: PropTypes.node,
  className: PropTypes.string,
};

const BreadcrumbEllipsis = ({ className, ...props }) => (
  <span
    aria-hidden="true"
    className={cn('flex h-9 w-9 items-center justify-center', className)}
    {...props}
  >
    <MoreHorizontal className="h-4 w-4" />
    <span className="sr-only">More</span>
  </span>
);
BreadcrumbEllipsis.displayName = 'BreadcrumbElipssis';
BreadcrumbEllipsis.propTypes = {
  className: PropTypes.string,
};

export {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
  BreadcrumbEllipsis,
};
