import { CheckCircle2, ChevronDown, Circle, LayoutDashboard, XCircle } from 'lucide-react';
import * as AccordionPrimitive from '@radix-ui/react-accordion';
import AgentLoadingSvg from '@/assets/svg/agent-loading.svg';
import { cn } from '@/lib/utils';

// Machine-readable action → human label
const ACTION_LABELS = {
  request_validated:        'Validating request',
  prompt_analyzing:         'Analyzing intent',
  prompt_analyzed:          'Intent understood',
  analysis_discovery:       'Metrics identified',
  analysis_charts:          'Chart types planned',
  source_mapping:           'Data sources mapped',
  source_identifying:       'Identifying data sources',
  source_probing:           'Probing endpoint',
  source_validated:         'Source validated',
  schema_confirming:        'Confirming live fields',
  schema_confirmed:         'Fields confirmed',
  schema_discovering:       'Discovering DB schema',
  schema_discovered:        'Schema discovery complete',
  schema_discovery_failed:  'Schema discovery skipped',
  dashboard_designing:      'Designing layout',
  dashboard_generating:     'Generating dashboard',
  layout_finalizing:        'Layout finalised',
  scripts_generating:       'Generating data scripts',
  scripts_ready:            'Data scripts ready',
  config_validating:        'Validating configuration',
  dashboard_saving:         'Saving dashboard',
  dashboard_created:        'Dashboard created',
  visual_qa_running:        'Analysing rendered output',
  visual_qa_observations:   'Widget inspection',
  visual_qa_fixing:         'Applying corrections',
  visual_qa_passed:         'Visual QA passed',
  visual_qa_failed:         'Visual QA needs correction',
};

// Actions that are allowed to appear more than once (each occurrence is distinct)
const REPEATABLE_ACTIONS = new Set([
  'source_probing',
  'dashboard_generating',
  'visual_qa_running',
  'visual_qa_fixing',
]);

function buildSteps(events) {
  const steps = [];
  let isDone = false;
  let hasFailed = false;
  let failureMsg = null;
  // Key: action for unique actions, action+content for repeatable ones
  const seenKeys = new Set();

  for (const ev of events) {
    const action  = ev?.event?.action;
    const type    = ev?.event?.type ?? ev?.type ?? ev?.event_type;
    const content = ev?.message?.content ?? '';

    if (type === 'error') {
      hasFailed = true;
      failureMsg = content || 'Dashboard generation failed.';
    }
    if (!hasFailed && type === 'done') isDone = true;

    if (!action) continue;

    const key = REPEATABLE_ACTIONS.has(action)
      ? `${action}:${content.slice(0, 60)}`
      : action;

    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    // Subtitle: strip the label prefix for cleaner display
    let subtitle = content || null;
    if (action === 'prompt_analyzed') {
      subtitle = content.replace('Intent understood: ', '') || null;
    } else if (action === 'dashboard_created') {
      subtitle = content.replace('Dashboard created: ', '') || null;
    }

    steps.push({ action, key, label: ACTION_LABELS[action] ?? action, subtitle });
  }

  return { steps, isDone: hasFailed ? false : isDone, hasFailed, failureMsg };
}

function StepIcon({ isLast, isDone, isFailed, isStreaming }) {
  if (isFailed) return <XCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />;
  if (isLast && isStreaming)
    return <img src={AgentLoadingSvg} alt="" aria-hidden="true" className="h-4 w-4 shrink-0 mt-0.5" />;
  if (isDone || !isLast) return <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />;
  return <Circle className="h-4 w-4 text-muted-foreground/40 shrink-0 mt-0.5" />;
}

export function PulseGenerationProgress({ events = [], isStreaming = false, onView }) {
  const { steps, isDone, hasFailed, failureMsg } = buildSteps(events);

  if (events.length === 0) return null;

  const headerLabel = hasFailed
    ? 'Dashboard generation failed'
    : isDone
      ? 'Dashboard generated'
      : 'Generating dashboard...';

  const createdStep = steps.find((s) => s.action === 'dashboard_created');

  return (
    <AccordionPrimitive.Root type="single" collapsible defaultValue="pulse-gen">
      <AccordionPrimitive.Item value="pulse-gen" className="border-none">
        <AccordionPrimitive.Header className="flex">
          <AccordionPrimitive.Trigger
            className={cn(
              'flex items-center gap-2 w-fit py-1.5',
              'bg-transparent hover:no-underline',
              'text-sm font-medium text-foreground',
              '[&[data-state=open]_.chevron-icon]:rotate-180'
            )}
          >
            {hasFailed ? (
              <XCircle className="h-5 w-5 text-destructive stroke-[2.5]" />
            ) : isStreaming && !isDone ? (
              <img src={AgentLoadingSvg} alt="" aria-hidden="true" className="h-5 w-5" />
            ) : (
              <LayoutDashboard className="h-5 w-5 text-primary stroke-[2.5]" />
            )}
            <div className="py-3 rounded-full flex gap-5 items-center bg-transparent hover:bg-black/5 dark:hover:bg-white/10">
              <span>{headerLabel}</span>
              <ChevronDown className="chevron-icon h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-500 stroke-[2.5]" />
            </div>
          </AccordionPrimitive.Trigger>
        </AccordionPrimitive.Header>

        <AccordionPrimitive.Content className="overflow-hidden text-sm transition-all duration-500 ease-in-out data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
          <div className="px-0 pt-3 pb-0 animate-in slide-in-from-top-2 duration-500">
            <div className="ml-9 border-l-2 border-muted-foreground/30 dark:border-muted-foreground/20 pl-4 space-y-3">
              {steps.map((step, i) => {
                const isLast = i === steps.length - 1;
                return (
                  <div key={step.key} className="flex items-start gap-2 text-sm leading-relaxed">
                    <StepIcon isLast={isLast} isDone={isDone} isFailed={false} isStreaming={isStreaming} />
                    <div className="min-w-0">
                      <span className="text-foreground/80">{step.label}</span>
                      {step.subtitle && (
                        <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[260px]">
                          {step.subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}

              {isStreaming && steps.length === 0 && !hasFailed && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <img src={AgentLoadingSvg} alt="" aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>Starting dashboard generation...</span>
                </div>
              )}
            </div>

            {hasFailed && failureMsg && (
              <div className="ml-9 mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                <div className="flex items-start gap-2">
                  <XCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">Dashboard generation failed</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{failureMsg}</p>
                    <p className="text-xs text-muted-foreground mt-1">Please update your prompt and try again.</p>
                  </div>
                </div>
              </div>
            )}

            {isDone && !hasFailed && createdStep && (
              <div className="ml-9 mt-4 rounded-lg border border-primary/20 bg-primary/5 p-3">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">
                      {createdStep.subtitle ?? 'Dashboard created'}
                    </p>
                    {onView && (
                      <button
                        onClick={onView}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                      >
                        <LayoutDashboard className="h-3.5 w-3.5" />
                        View Dashboard
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </AccordionPrimitive.Content>
      </AccordionPrimitive.Item>
    </AccordionPrimitive.Root>
  );
}
