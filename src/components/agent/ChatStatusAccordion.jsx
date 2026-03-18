// Libraries
import PropTypes from 'prop-types';
import { ChevronDown } from 'lucide-react';
import * as AccordionPrimitive from '@radix-ui/react-accordion';
import { Streamdown } from 'streamdown';
import { cn } from '@/lib/utils';
import { code } from '@streamdown/code';
import { useTheme } from 'next-themes';

// Local imports
import { EVENT_CONFIG, VITAL_EVENTS_GROUPS } from '../../constants';

export function ChatStatusAccordion({
  steps,
  eventType = VITAL_EVENTS_GROUPS.REASONING,
  defaultOpen,
  isStreaming = false,
}) {
  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];
  const config = EVENT_CONFIG[eventType] || EVENT_CONFIG.REASONING;
  const IconComponent = config.icon;

  const isOpenByDefault = defaultOpen ?? false;

  if (!steps || steps.length === 0) {
    return null;
  }

  return (
    <AccordionPrimitive.Root
      key={isStreaming ? 'event-accordion-streaming' : 'event-accordion-idle'}
      type="single"
      collapsible
      defaultValue={isStreaming || isOpenByDefault ? 'event-accordion' : undefined}
    >
      <AccordionPrimitive.Item value="event-accordion" className="border-none">
        <AccordionPrimitive.Header className="flex">
          <AccordionPrimitive.Trigger
            className={cn(
              'flex items-center gap-2 w-fit py-1.5',
              'bg-transparent hover:no-underline',
              'text-sm font-medium text-foreground',
              '[&[data-state=open]_.chevron-icon]:rotate-180'
            )}
          >
            <IconComponent className={cn('h-5 w-5 stroke-[2.5]', config.iconColor)} />
            <div className="px-4 py-3 rounded-full flex gap-5 items-center bg-transparent hover:bg-black/5 dark:hover:bg-white/10">
              <span>{config.label}</span>
              <ChevronDown className="chevron-icon h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-500 stroke-[2.5]" />
            </div>
          </AccordionPrimitive.Trigger>
        </AccordionPrimitive.Header>
        <AccordionPrimitive.Content className="overflow-hidden text-sm transition-all duration-500 ease-in-out data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
          <div className="px-0 pt-3 pb-0 animate-in slide-in-from-top-2 duration-500">
            <div className="ml-9 border-l-2 border-muted-foreground/30 dark:border-muted-foreground/20 pl-4 space-y-4">
              {steps.map((step, index) => (
                <div key={step.id || index} className="text-sm leading-relaxed">
                  {step.title && (
                    <div className="font-semibold text-foreground mb-2">{step.title}</div>
                  )}
                  <div className="text-foreground/70 dark:text-foreground/80 min-w-0 overflow-x-auto">
                    <Streamdown
                      plugins={{
                        code,
                      }}
                      shikiTheme={shikiTheme}
                      className="prose prose-sm max-w-none dark:prose-invert"
                    >
                      {step.content}
                    </Streamdown>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </AccordionPrimitive.Content>
      </AccordionPrimitive.Item>
    </AccordionPrimitive.Root>
  );
}

ChatStatusAccordion.propTypes = {
  steps: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      content: PropTypes.string.isRequired,
      title: PropTypes.string,
    })
  ).isRequired,
  eventType: PropTypes.oneOf(['REASONING', 'TOOL_CALL']),
  defaultOpen: PropTypes.bool,
  isStreaming: PropTypes.bool,
};
