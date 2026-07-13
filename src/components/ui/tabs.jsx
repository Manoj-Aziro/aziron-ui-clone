import PropTypes from 'prop-types';
import * as TabsPrimitive from '@radix-ui/react-tabs';

import { cn } from '@/lib/utils';

const Tabs = TabsPrimitive.Root;
const refPropType = PropTypes.oneOfType([
  PropTypes.func,
  PropTypes.shape({ current: PropTypes.any }),
]);

function TabsList({ ref, className, variant = 'pill', ...props }) {
  const baseClasses =
    variant === 'line'
      ? 'inline-flex h-9 items-center justify-start border-b border-border text-muted-foreground gap-2'
      : 'inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground';

  return <TabsPrimitive.List ref={ref} className={cn(baseClasses, className)} {...props} />;
}

TabsList.displayName = TabsPrimitive.List.displayName;
TabsList.propTypes = {
  className: PropTypes.string,
  ref: refPropType,
  variant: PropTypes.oneOf(['pill', 'line']),
};

function TabsTrigger({ ref, className, ...props }) {
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow',
        className
      )}
      {...props}
    />
  );
}

TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;
TabsTrigger.propTypes = {
  className: PropTypes.string,
  ref: refPropType,
};

function TabsContent({ ref, className, ...props }) {
  return (
    <TabsPrimitive.Content
      ref={ref}
      className={cn(
        'mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className
      )}
      {...props}
    />
  );
}

TabsContent.displayName = TabsPrimitive.Content.displayName;
TabsContent.propTypes = {
  className: PropTypes.string,
  ref: refPropType,
};

export { Tabs, TabsList, TabsTrigger, TabsContent };
