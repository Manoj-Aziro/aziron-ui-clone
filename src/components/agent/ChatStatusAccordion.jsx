// Libraries
import PropTypes from 'prop-types';
import { useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import * as AccordionPrimitive from '@radix-ui/react-accordion';
import { Streamdown } from 'streamdown';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { code } from '@streamdown/code';
import { useTheme } from 'next-themes';

// Local imports
import { EVENT_CONFIG, VITAL_EVENTS_GROUPS } from '../../constants';

function ToolStepTrigger({ title }) {
  const spanRef = useRef(null);
  const [isTruncated, setIsTruncated] = useState(false);

  const handleMouseEnter = () => {
    if (spanRef.current) {
      setIsTruncated(spanRef.current.scrollWidth > spanRef.current.offsetWidth);
    }
  };

  const trigger = (
    <AccordionPrimitive.Trigger
      className={cn(
        'flex items-center gap-2 w-fit max-w-[480px] py-1.5 text-left',
        'bg-transparent hover:no-underline',
        'text-sm font-medium text-foreground',
        '[&[data-state=open]_.chevron-icon]:rotate-180'
      )}
      onMouseEnter={handleMouseEnter}
    >
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 min-w-0">
        <span ref={spanRef} className="truncate">
          {title}
        </span>
        <ChevronDown className="chevron-icon h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 stroke-[2.5]" />
      </div>
    </AccordionPrimitive.Trigger>
  );

  if (!isTruncated) {
    return trigger;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{trigger}</TooltipTrigger>
      <TooltipContent side="top">{title}</TooltipContent>
    </Tooltip>
  );
}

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
        <AccordionPrimitive.Content className="overflow-hidden data-[state=open]:overflow-visible text-sm transition-all duration-500 ease-in-out data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
          <div className="px-0 pt-3 pb-0 animate-in slide-in-from-top-2 duration-500">
            {eventType === VITAL_EVENTS_GROUPS.REASONING ? (
              <div className="ml-9 space-y-0">
                {steps.map((step, index) => (
                  <div key={step.id || index} className="flex gap-3">
                    {/* Timeline column: circle + connecting line */}
                    <div className="flex flex-col items-center flex-shrink-0 self-stretch">
                      <div className="w-5 h-5 rounded-full border border-blue-500 bg-background flex items-center justify-center flex-shrink-0">
                        <div className="w-3.5 h-3.5 rounded-full bg-foreground flex items-center justify-center">
                          <Check className="h-2 w-2 text-background stroke-[3.5]" />
                        </div>
                      </div>
                      {index < steps.length - 1 && (
                        <div className="w-[0.5px] flex-1 min-h-3 bg-blue-500" />
                      )}
                    </div>
                    {/* Step content */}
                    <div className="text-sm leading-relaxed pb-6 min-w-0 flex-1">
                      {step.title && (
                        <div className="font-semibold text-foreground mb-2">{step.title}</div>
                      )}
                      <div className="text-foreground/70 dark:text-foreground/80 min-w-0 overflow-x-auto">
                        <Streamdown
                          plugins={{ code }}
                          shikiTheme={shikiTheme}
                          className="prose prose-sm max-w-none dark:prose-invert"
                        >
                          {step.content}
                        </Streamdown>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ml-9 border-l-2 border-muted-foreground/30 dark:border-muted-foreground/20 pl-4">
                <AccordionPrimitive.Root type="multiple" defaultValue={[]}>
                  {steps.map((step, index) => (
                    <AccordionPrimitive.Item
                      key={step.id || index}
                      value={`tool-step-${index}`}
                      className="border-none"
                    >
                      <AccordionPrimitive.Header className="flex">
                        <ToolStepTrigger title={step.title || `Step ${index + 1}`} />
                      </AccordionPrimitive.Header>
                      <AccordionPrimitive.Content className="overflow-hidden text-sm transition-all duration-300 ease-in-out data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                        <div className="pb-3 text-foreground/70 dark:text-foreground/80 min-w-0 overflow-x-auto">
                          <Streamdown
                            plugins={{ code }}
                            shikiTheme={shikiTheme}
                            className="prose prose-sm max-w-none dark:prose-invert"
                          >
                            {step.content}
                          </Streamdown>
                        </div>
                      </AccordionPrimitive.Content>
                    </AccordionPrimitive.Item>
                  ))}
                </AccordionPrimitive.Root>
              </div>
            )}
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
