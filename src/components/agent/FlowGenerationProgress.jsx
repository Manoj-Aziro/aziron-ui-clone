import { CheckCircle2, ChevronDown, Circle, Play, XCircle } from 'lucide-react';
import PropTypes from 'prop-types';
import * as AccordionPrimitive from '@radix-ui/react-accordion';
import AgentLoadingSvg from '@/assets/svg/agent-loading.svg';
import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';

const ACTION_LABELS = {
  request_validated: 'Validating request',
  provider_resolved: 'Resolving AI provider',
  prompt_rewrite_started: 'Rewriting prompt',
  prompt_rewrite_completed: 'Prompt rewrite complete',
  required_variables_checked: 'Checking variables',
  node_catalog_built: 'Building node catalog',
  candidate_nodes_selected: 'Selecting node types',
  builder_attempt_started: 'Generating workflow draft',
  builder_output_received: 'Received workflow draft',
  builder_output_nodes_summarized: 'Summarizing nodes',
  draft_connections_summarized: 'Summarizing connections',
  flow_validated: 'Validating workflow',
  flow_normalized: 'Normalizing layout',
  final_json_preparing: 'Preparing response',
  final_connections_ready: 'Finalizing connections',
  final_metadata_ready: 'Finalizing metadata',
  create_flow_request_prepared: 'Preparing flow',
  create_flow_attempt_started: 'Creating flow',
  create_flow_completed: 'Flow created',
};

const MILESTONE_ACTIONS = new Set([
  'request_validated',
  'prompt_rewrite_completed',
  'candidate_nodes_selected',
  'builder_attempt_started',
  'builder_output_nodes_summarized',
  'flow_validated',
  'flow_normalized',
  'create_flow_completed',
]);

const FLOW_GENERATION_ERROR_MESSAGES = {
  PROMPT_INJECTION_DETECTED: {
    title: 'Prompt rejected',
    description:
      'Your prompt was flagged as a prompt injection attempt. Please rephrase it and try again.',
    retryLabel: 'Rephrase the prompt and retry.',
  },
  FLOW_CREATION_ESCALATED: {
    title: 'Flow creation failed',
    description: 'Flow creation could not be completed after multiple internal attempts.',
    retryLabel: 'You can retry with the same prompt or update it and try again.',
  },
  FLOW_GENERATION_FAILED: {
    title: 'Flow generation failed',
    description: 'The workflow draft could not be generated successfully.',
    retryLabel: 'Please retry, or adjust the prompt and try again.',
  },
};

function getFlowGenerationError(ev) {
  const errorCode = ev?.event?.error?.code || ev?.message?.metadata?.error_code || null;
  const eventType = ev?.event?.type || ev?.event_type || ev?.type || '';
  const failedStatus = ev?.status?.flow_status === 'failed';
  const hasErrorSignal = eventType === 'error' || failedStatus || Boolean(errorCode);

  if (hasErrorSignal) {
    const mapped = errorCode ? FLOW_GENERATION_ERROR_MESSAGES[errorCode] : null;
    const fallbackMessage =
      ev?.event?.error?.message ||
      ev?.message?.content ||
      'Flow generation failed. Please update the prompt and try again.';

    return {
      code: errorCode,
      retryable: ev?.event?.error?.retryable === true,
      title: mapped?.title ?? 'Flow generation failed',
      description: mapped?.description ?? fallbackMessage,
      retryLabel: getRetryLabel({ ev, mapped }),
    };
  }

  return null;
}

function getRetryLabel({ ev, mapped }) {
  if (mapped?.retryLabel) {
    return mapped.retryLabel;
  }

  if (ev?.event?.error?.retryable === true) {
    return 'Please try again.';
  }

  return null;
}

const getCandidateNodesSubtitle = (details) =>
  Array.isArray(details?.types) ? details.types.join(', ') : null;

const getBuilderOutputSubtitle = (details) => {
  if (!Array.isArray(details?.nodes)) {
    return null;
  }

  return `${details.count} node${details.count !== 1 ? 's' : ''}: ${details.nodes
    .map((n) => n.name)
    .join(', ')}`;
};

const getFlowNormalizedSubtitle = (details) => `${details?.nodes ?? '?'} nodes`;

const getCreatedFlowSubtitle = (details) => details?.name ?? null;

const MILESTONE_SUBTITLE_RESOLVERS = {
  candidate_nodes_selected: getCandidateNodesSubtitle,
  builder_output_nodes_summarized: getBuilderOutputSubtitle,
  flow_normalized: getFlowNormalizedSubtitle,
  create_flow_completed: getCreatedFlowSubtitle,
};

function getMilestoneSubtitle(action, details) {
  return MILESTONE_SUBTITLE_RESOLVERS[action]?.(details) ?? null;
}

function isMilestoneAction(action) {
  return MILESTONE_ACTIONS.has(action);
}

function isCompletedEvent(ev, type) {
  return type === 'done' || ev?.status?.flow_status === 'completed';
}

function toFlowStep(action, details) {
  return {
    action,
    label: ACTION_LABELS[action] ?? action,
    subtitle: getMilestoneSubtitle(action, details),
    flowId: action === 'create_flow_completed' ? details?.flow_id : null,
  };
}

function getHeaderLabel({ hasFailed, isDone }) {
  if (hasFailed) return 'Flow generation failed';
  if (isDone) return 'Flow generated';
  return 'Generating flow...';
}

function HeaderIcon({ hasFailed, isDone, isStreaming }) {
  if (hasFailed) {
    return <XCircle className="h-5 w-5 text-destructive stroke-[2.5]" />;
  }

  if (isStreaming && !isDone) {
    return <img src={AgentLoadingSvg} alt="" aria-hidden="true" className="h-5 w-5" />;
  }

  return <FlowTileIcon className="h-5 w-5 text-primary" />;
}

HeaderIcon.propTypes = {
  hasFailed: PropTypes.bool,
  isDone: PropTypes.bool,
  isStreaming: PropTypes.bool,
};

function FlowStep({ isDone, isLast, isStreaming, step }) {
  return (
    <div key={step.action} className="flex items-start gap-2 text-sm leading-relaxed">
      <StepIcon isLast={isLast} isDone={isDone} isFailed={false} isStreaming={isStreaming} />
      <div className="min-w-0">
        <span className="text-foreground/80">{step.label}</span>
        {step.subtitle && (
          <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[280px]">
            {step.subtitle}
          </p>
        )}
      </div>
    </div>
  );
}

FlowStep.propTypes = {
  isDone: PropTypes.bool,
  isLast: PropTypes.bool,
  isStreaming: PropTypes.bool,
  step: PropTypes.shape({
    action: PropTypes.string,
    label: PropTypes.string,
    subtitle: PropTypes.string,
  }).isRequired,
};

function FlowStepsList({ hasFailed, isDone, isStreaming, steps }) {
  return (
    <div className="ml-4 border-l-2 border-muted-foreground/30 dark:border-muted-foreground/20 pl-4 space-y-3">
      {steps.map((step, i) => (
        <FlowStep
          key={step.action}
          isLast={i === steps.length - 1}
          isDone={isDone}
          isStreaming={isStreaming}
          step={step}
        />
      ))}

      {isStreaming && steps.length === 0 && !hasFailed && <StreamingPlaceholder />}
    </div>
  );
}

FlowStepsList.propTypes = {
  hasFailed: PropTypes.bool,
  isDone: PropTypes.bool,
  isStreaming: PropTypes.bool,
  steps: PropTypes.arrayOf(FlowStep.propTypes.step).isRequired,
};

function StreamingPlaceholder() {
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <img src={AgentLoadingSvg} alt="" aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span>Starting flow generation...</span>
    </div>
  );
}

function FailurePanel({ failure }) {
  if (!failure) {
    return null;
  }

  return (
    <div className="ml-4 mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
      <div className="flex items-start gap-2">
        <XCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{failure.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{failure.description}</p>
          {failure.retryLabel && (
            <p className="text-xs text-muted-foreground mt-1">{failure.retryLabel}</p>
          )}
        </div>
      </div>
    </div>
  );
}

FailurePanel.propTypes = {
  failure: PropTypes.shape({
    title: PropTypes.string,
    description: PropTypes.string,
    retryLabel: PropTypes.string,
  }),
};

function CreatedFlowPanel({ createdFlow, onExecute }) {
  if (!createdFlow) {
    return null;
  }

  return (
    <div className="mt-4 rounded-lg border border-border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              {createdFlow.subtitle ?? 'Flow created'}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">Rendered on canvas</p>
          </div>
        </div>
        {typeof onExecute === 'function' && (
          <Button
            variant="primary"
            size="sm"
            className="text-xs font-semibold gap-1.5"
            onClick={onExecute}
          >
            <Play className="h-3 w-3" />
            Execute
          </Button>
        )}
      </div>
    </div>
  );
}

CreatedFlowPanel.propTypes = {
  createdFlow: PropTypes.shape({
    subtitle: PropTypes.string,
  }),
  onExecute: PropTypes.func,
};

function buildSteps(events) {
  const steps = [];
  let isDone = false;
  let hasFailed = false;
  let failure = null;

  for (const ev of events) {
    const action = ev?.event?.action;
    const type = ev?.event?.type;
    const nextFailure = getFlowGenerationError(ev);

    if (nextFailure && !failure) {
      failure = nextFailure;
      hasFailed = true;
    }

    if (!hasFailed && isCompletedEvent(ev, type)) {
      isDone = true;
    }

    if (!action || !isMilestoneAction(action)) continue;

    const details = ev?.event?.details;
    steps.push(toFlowStep(action, details));
  }

  return { steps, isDone: isDone && !hasFailed, hasFailed, failure };
}

function StepIcon({ isLast, isDone, isFailed, isStreaming }) {
  if (isFailed) return <XCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />;
  if (isLast && isStreaming)
    return (
      <img src={AgentLoadingSvg} alt="" aria-hidden="true" className="h-4 w-4 shrink-0 mt-0.5" />
    );
  if (isDone || !isLast) return <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />;
  return <Circle className="h-4 w-4 text-muted-foreground/40 shrink-0 mt-0.5" />;
}

StepIcon.propTypes = {
  isLast: PropTypes.bool,
  isDone: PropTypes.bool,
  isFailed: PropTypes.bool,
  isStreaming: PropTypes.bool,
};

export function FlowGenerationProgress({ events = [], isStreaming = false, onExecute }) {
  const { steps, isDone, hasFailed, failure } = buildSteps(events);

  if (events.length === 0) return null;

  const headerLabel = getHeaderLabel({ hasFailed, isDone });
  const createdFlow = steps.find((s) => s.action === 'create_flow_completed');

  return (
    <AccordionPrimitive.Root type="single" collapsible defaultValue="flow-gen">
      <AccordionPrimitive.Item value="flow-gen" className="border-none">
        <AccordionPrimitive.Header className="flex">
          <AccordionPrimitive.Trigger
            className={cn(
              'flex items-center gap-2 w-fit py-0 px-2',
              'bg-transparent hover:no-underline hover:bg-sidebar-accent rounded-xl',
              'text-sm font-medium text-foreground',
              '[&[data-state=open]_.chevron-icon]:rotate-180'
            )}
          >
            <HeaderIcon hasFailed={hasFailed} isDone={isDone} isStreaming={isStreaming} />
            <div className="py-3 rounded-full flex gap-5 items-center bg-transparent">
              <span>{headerLabel}</span>
              <ChevronDown className="chevron-icon h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-500 stroke-[2.5]" />
            </div>
          </AccordionPrimitive.Trigger>
        </AccordionPrimitive.Header>

        <AccordionPrimitive.Content className="overflow-hidden text-sm transition-all duration-500 ease-in-out data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
          <div className="px-0 pt-3 pb-0 animate-in slide-in-from-top-2 duration-500">
            <FlowStepsList
              hasFailed={hasFailed}
              isDone={isDone}
              isStreaming={isStreaming}
              steps={steps}
            />

            {hasFailed && <FailurePanel failure={failure} />}

            {isDone && !hasFailed && (
              <CreatedFlowPanel createdFlow={createdFlow} onExecute={onExecute} />
            )}
          </div>
        </AccordionPrimitive.Content>
      </AccordionPrimitive.Item>
    </AccordionPrimitive.Root>
  );
}

FlowGenerationProgress.propTypes = {
  events: PropTypes.array,
  isStreaming: PropTypes.bool,
  onExecute: PropTypes.func,
};
