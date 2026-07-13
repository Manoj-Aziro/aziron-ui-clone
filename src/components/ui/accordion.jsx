import * as AccordionPrimitive from '@radix-ui/react-accordion';
import { ChevronDown } from 'lucide-react';
import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';

const Accordion = AccordionPrimitive.Root;

const refPropType = PropTypes.oneOfType([
  PropTypes.func,
  PropTypes.shape({ current: PropTypes.any }),
]);

function AccordionItem({ ref, className, ...props }) {
  return <AccordionPrimitive.Item ref={ref} className={cn('border-b', className)} {...props} />;
}
AccordionItem.displayName = 'AccordionItem';

function AccordionTrigger({ ref, className, children, ...props }) {
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        ref={ref}
        className={cn(
          'flex flex-1 items-center justify-between py-4 text-sm font-medium transition-all hover:underline text-left [&[data-state=open]>svg]:rotate-180',
          className
        )}
        {...props}
      >
        {children}
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200" />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}
AccordionTrigger.displayName = AccordionPrimitive.Trigger.displayName;

function AccordionContent({ ref, className, children, ...props }) {
  return (
    <AccordionPrimitive.Content
      ref={ref}
      className="overflow-hidden text-sm data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down"
      {...props}
    >
      <div className={cn('pb-4 pt-0', className)}>{children}</div>
    </AccordionPrimitive.Content>
  );
}
AccordionContent.displayName = AccordionPrimitive.Content.displayName;

AccordionItem.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
};

AccordionTrigger.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
  children: PropTypes.node,
};

AccordionContent.propTypes = {
  ref: refPropType,
  className: PropTypes.string,
  children: PropTypes.node,
};

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent };
