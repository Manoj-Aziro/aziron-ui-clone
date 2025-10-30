import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, SkipForward } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const CreateAgentWizardContext = createContext(null);
const ACTIVE_COLOR = '#4468AE';

export function useCreateAgentWizard() {
  const context = useContext(CreateAgentWizardContext);

  if (!context) {
    if (import.meta.env?.DEV) {
      // eslint-disable-next-line no-console
      console.warn('useCreateAgentWizard must be used within CreateAgentWizardProvider.');
    }
  }

  return context;
}

const initialWizardState = {
  general: {
    name: '',
    tagline: '',
    description: '',
  },
  persona: {
    tone: 'balanced',
    language: 'en',
    responseLength: 'medium',
    audience: '',
  },
  knowledge: {
    enableKnowledge: false,
    primaryDataSource: 'none',
    knowledgeNotes: '',
  },
  workflow: {
    enableTools: true,
    goal: '',
    handoff: '',
    escalationContact: '',
  },
  launch: {
    notifyTeam: true,
    requireHumanReview: false,
    confirmLaunch: false,
    launchNotes: '',
  },
};

function wizardReducer(state, action) {
  switch (action.type) {
    case 'UPDATE_FIELD': {
      const { stepId, field, value } = action.payload;

      return {
        ...state,
        [stepId]: {
          ...state[stepId],
          [field]: value,
        },
      };
    }
    case 'RESET':
      return initialWizardState;
    default:
      return state;
  }
}

function validateGeneral(values) {
  const errors = {};

  if (!values.name?.trim()) {
    errors.name = 'Agent name is required.';
  } else if (values.name.trim().length < 3) {
    errors.name = 'Use at least three characters.';
  }

  if (!values.tagline?.trim()) {
    errors.tagline = 'Tagline helps teammates understand the agent at a glance.';
  } else if (values.tagline.trim().length < 5) {
    errors.tagline = 'Tagline should be five characters or longer.';
  }

  if (!values.description?.trim()) {
    errors.description = 'Add a short description of what this agent does.';
  } else if (values.description.trim().length < 20) {
    errors.description = 'Help us out with at least twenty characters.';
  }

  return errors;
}

function validatePersona(values) {
  const errors = {};

  if (!values.audience?.trim()) {
    errors.audience = 'Share who will interact with this agent.';
  } else if (values.audience.trim().length < 12) {
    errors.audience = 'Audience description should be at least twelve characters.';
  }

  if (!values.tone) {
    errors.tone = 'Select a conversation tone.';
  }

  if (!values.language) {
    errors.language = 'Select a default language.';
  }

  if (!values.responseLength) {
    errors.responseLength = 'Choose a preferred response length.';
  }

  return errors;
}

function validateKnowledge(values) {
  const errors = {};

  if (values.primaryDataSource === 'none' && !values.enableKnowledge) {
    errors.primaryDataSource = 'Choose a data source or enable knowledge base.';
  }

  if (values.enableKnowledge && !values.knowledgeNotes?.trim()) {
    errors.knowledgeNotes = 'Share how knowledge sources should be used.';
  } else if (values.knowledgeNotes?.trim() && values.knowledgeNotes.trim().length < 15) {
    errors.knowledgeNotes = 'Add at least fifteen characters of guidance.';
  }

  return errors;
}

function validateWorkflow(values) {
  const errors = {};

  if (!values.goal?.trim()) {
    errors.goal = 'Outline the primary goal for this agent.';
  } else if (values.goal.trim().length < 20) {
    errors.goal = 'Goal should be about twenty characters or more.';
  }

  if (!values.handoff?.trim()) {
    errors.handoff = 'Explain how conversations should be handed off.';
  } else if (values.handoff.trim().length < 12) {
    errors.handoff = 'Please add a bit more detail for hand-off.';
  }

  if (!values.escalationContact?.trim()) {
    errors.escalationContact = 'Provide an escalation contact.';
  }

  return errors;
}

function validateLaunch(values) {
  const errors = {};

  if (!values.confirmLaunch) {
    errors.confirmLaunch = 'Confirm everything looks good before launching.';
  }

  if (values.launchNotes?.trim() && values.launchNotes.trim().length < 10) {
    errors.launchNotes = 'Add at least ten characters or clear the notes.';
  }

  return errors;
}

function GeneralInfoStep({ values, errors, showValidation, onFieldChange }) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="agent-name">Agent name</Label>
        <Input
          id="agent-name"
          value={values.name}
          onChange={(event) => onFieldChange('name', event.target.value)}
          placeholder="Acme Support Concierge"
          aria-invalid={Boolean(showValidation && errors.name)}
        />
        <StepFieldHint
          message={errors.name}
          showValidation={showValidation}
          fallback="Give your agent a memorable, action-oriented name."
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="agent-tagline">Tagline</Label>
        <Input
          id="agent-tagline"
          value={values.tagline}
          onChange={(event) => onFieldChange('tagline', event.target.value)}
          placeholder="Answers product questions instantly"
          aria-invalid={Boolean(showValidation && errors.tagline)}
        />
        <StepFieldHint
          message={errors.tagline}
          showValidation={showValidation}
          fallback="Summarize how this agent helps teammates or customers."
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="agent-description">Description</Label>
        <Textarea
          id="agent-description"
          value={values.description}
          onChange={(event) => onFieldChange('description', event.target.value)}
          placeholder="Describe key responsibilities, workflows, and anything unique about this agent."
          rows={6}
          aria-invalid={Boolean(showValidation && errors.description)}
        />
        <StepFieldHint
          message={errors.description}
          showValidation={showValidation}
          fallback="Include enough detail so collaborators can quickly understand scope and guardrails."
        />
      </div>
    </div>
  );
}

function PersonaStep({ values, errors, showValidation, onFieldChange }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3 lg:gap-8">
        <div className="space-y-2">
          <Label htmlFor="persona-tone">Tone</Label>
          <select
            id="persona-tone"
            value={values.tone}
            onChange={(event) => onFieldChange('tone', event.target.value)}
            className={cn(
              'h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              showValidation && errors.tone
                ? 'border-destructive focus-visible:ring-destructive'
                : undefined
            )}
            aria-invalid={Boolean(showValidation && errors.tone)}
          >
            <option value="balanced">Balanced</option>
            <option value="friendly">Friendly</option>
            <option value="professional">Professional</option>
            <option value="confident">Confident</option>
            <option value="technical">Technical</option>
          </select>
          <StepFieldHint
            message={errors.tone}
            showValidation={showValidation}
            fallback="Controls how formal or casual responses should be."
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="persona-language">Default language</Label>
          <select
            id="persona-language"
            value={values.language}
            onChange={(event) => onFieldChange('language', event.target.value)}
            className={cn(
              'h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              showValidation && errors.language
                ? 'border-destructive focus-visible:ring-destructive'
                : undefined
            )}
            aria-invalid={Boolean(showValidation && errors.language)}
          >
            <option value="en">English (EN)</option>
            <option value="es">Español (ES)</option>
            <option value="de">Deutsch (DE)</option>
            <option value="fr">Français (FR)</option>
            <option value="ja">日本語 (JA)</option>
          </select>
          <StepFieldHint
            message={errors.language}
            showValidation={showValidation}
            fallback="Choose the default language for automated replies."
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="persona-response-length">Response length</Label>
          <select
            id="persona-response-length"
            value={values.responseLength}
            onChange={(event) => onFieldChange('responseLength', event.target.value)}
            className={cn(
              'h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              showValidation && errors.responseLength
                ? 'border-destructive focus-visible:ring-destructive'
                : undefined
            )}
            aria-invalid={Boolean(showValidation && errors.responseLength)}
          >
            <option value="concise">Concise</option>
            <option value="medium">Balanced</option>
            <option value="detailed">Detailed</option>
          </select>
          <StepFieldHint
            message={errors.responseLength}
            showValidation={showValidation}
            fallback="Decide how much detail replies should include by default."
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="persona-audience">Intended audience</Label>
        <Textarea
          id="persona-audience"
          value={values.audience}
          onChange={(event) => onFieldChange('audience', event.target.value)}
          placeholder="Outline who engages with this agent and what they need from it."
          rows={5}
          aria-invalid={Boolean(showValidation && errors.audience)}
        />
        <StepFieldHint
          message={errors.audience}
          showValidation={showValidation}
          fallback="Knowing the audience helps tailor responses, permissions, and task guidance."
        />
      </div>
    </div>
  );
}

function KnowledgeStep({ values, errors, showValidation, onFieldChange }) {
  return (
    <div className="space-y-6">
      <fieldset className="space-y-4 rounded-xl border border-border/60 bg-card/50 p-5 shadow-sm">
        <legend className="text-sm font-medium text-muted-foreground">Knowledge & data</legend>
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 rounded border-border text-primary"
            checked={values.enableKnowledge}
            onChange={(event) => onFieldChange('enableKnowledge', event.target.checked)}
          />
          <span>
            <span className="font-medium text-foreground">Enable knowledge base access</span>
            <span className="block text-muted-foreground">
              Allow the agent to ground responses using connected knowledge sources.
            </span>
          </span>
        </label>

        <div className="space-y-2">
          <Label htmlFor="knowledge-data-source">Primary data source</Label>
          <select
            id="knowledge-data-source"
            value={values.primaryDataSource}
            onChange={(event) => onFieldChange('primaryDataSource', event.target.value)}
            className={cn(
              'h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              showValidation && errors.primaryDataSource
                ? 'border-destructive focus-visible:ring-destructive'
                : undefined
            )}
            aria-invalid={Boolean(showValidation && errors.primaryDataSource)}
          >
            <option value="none">Select a data source</option>
            <option value="knowledge-base">Knowledge Base</option>
            <option value="crm">CRM Records</option>
            <option value="product-catalog">Product Catalog</option>
            <option value="documents">Document Workspace</option>
            <option value="custom">Custom API feed</option>
          </select>
          <StepFieldHint
            message={errors.primaryDataSource}
            showValidation={showValidation}
            fallback="Pick the primary resource the agent should consult for answers."
          />
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="knowledge-notes">Guidance & guardrails</Label>
        <Textarea
          id="knowledge-notes"
          value={values.knowledgeNotes}
          onChange={(event) => onFieldChange('knowledgeNotes', event.target.value)}
          placeholder="Explain which scenarios require knowledge grounding or when to fall back to a human."
          rows={5}
          aria-invalid={Boolean(showValidation && errors.knowledgeNotes)}
        />
        <StepFieldHint
          message={errors.knowledgeNotes}
          showValidation={showValidation}
          fallback="Share instructions so the agent knows when to reference specific sources."
        />
      </div>
    </div>
  );
}

function WorkflowStep({ values, errors, showValidation, onFieldChange }) {
  return (
    <div className="space-y-6">
      <fieldset className="space-y-4 rounded-xl border border-border/60 bg-card/50 p-5 shadow-sm">
        <legend className="text-sm font-medium text-muted-foreground">Automation & routing</legend>

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 rounded border-border text-primary"
            checked={values.enableTools}
            onChange={(event) => onFieldChange('enableTools', event.target.checked)}
          />
          <span>
            <span className="font-medium text-foreground">Allow tool execution</span>
            <span className="block text-muted-foreground">
              Enable workflows, API calls, or scripted actions when the agent has enough context.
            </span>
          </span>
        </label>

        <div className="space-y-2">
          <Label htmlFor="workflow-escalation">Escalation contact</Label>
          <Input
            id="workflow-escalation"
            value={values.escalationContact}
            onChange={(event) => onFieldChange('escalationContact', event.target.value)}
            placeholder="billing@acme.co"
            aria-invalid={Boolean(showValidation && errors.escalationContact)}
          />
          <StepFieldHint
            message={errors.escalationContact}
            showValidation={showValidation}
            fallback="Who should step in when the conversation needs a human?"
          />
        </div>
      </fieldset>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="workflow-goal">Primary goal</Label>
          <Textarea
            id="workflow-goal"
            value={values.goal}
            onChange={(event) => onFieldChange('goal', event.target.value)}
            placeholder="Resolve billing questions, coordinate escalations, and capture feedback to improve future automations."
            rows={5}
            aria-invalid={Boolean(showValidation && errors.goal)}
          />
          <StepFieldHint
            message={errors.goal}
            showValidation={showValidation}
            fallback="A clear goal keeps automations aligned with business outcomes."
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="workflow-handoff">Human hand-off instructions</Label>
          <Textarea
            id="workflow-handoff"
            value={values.handoff}
            onChange={(event) => onFieldChange('handoff', event.target.value)}
            placeholder="Hand off to the finance queue when customer sentiment drops or after two unanswered follow-ups."
            rows={5}
            aria-invalid={Boolean(showValidation && errors.handoff)}
          />
          <StepFieldHint
            message={errors.handoff}
            showValidation={showValidation}
            fallback="Clarify what should happen when the agent needs help or reaches the edge of scope."
          />
        </div>
      </div>
    </div>
  );
}

function LaunchChecklistStep({ values, errors, showValidation, onFieldChange }) {
  return (
    <div className="space-y-6">
      <fieldset className="space-y-4 rounded-xl border border-border/60 bg-card/50 p-5 shadow-sm">
        <legend className="text-sm font-medium text-muted-foreground">Launch preferences</legend>

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 rounded border-border text-primary"
            checked={values.notifyTeam}
            onChange={(event) => onFieldChange('notifyTeam', event.target.checked)}
          />
          <span>
            <span className="font-medium text-foreground">Notify workspace members</span>
            <span className="block text-muted-foreground">
              Send an announcement when this agent becomes active.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 rounded border-border text-primary"
            checked={values.requireHumanReview}
            onChange={(event) => onFieldChange('requireHumanReview', event.target.checked)}
          />
          <span>
            <span className="font-medium text-foreground">Require human review for first week</span>
            <span className="block text-muted-foreground">
              Flag all conversations for manual review until you disable this setting.
            </span>
          </span>
        </label>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="launch-notes">Launch notes</Label>
        <Textarea
          id="launch-notes"
          value={values.launchNotes}
          onChange={(event) => onFieldChange('launchNotes', event.target.value)}
          placeholder="Share training resources, scripts, or reminders for the team."
          rows={5}
          aria-invalid={Boolean(showValidation && errors.launchNotes)}
        />
        <StepFieldHint
          message={errors.launchNotes}
          showValidation={showValidation}
          fallback="Optional, but helpful for building context with collaborators."
        />
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-border/70 bg-muted/20 p-4 text-sm">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 rounded border-border text-primary"
          checked={values.confirmLaunch}
          onChange={(event) => onFieldChange('confirmLaunch', event.target.checked)}
        />
        <span>
          <span className="font-medium text-foreground">
            Everything looks good — launch this agent.
          </span>
          <StepFieldHint
            message={errors.confirmLaunch}
            showValidation={showValidation}
            fallback="Double-check details before activating in production."
          />
        </span>
      </label>
    </div>
  );
}

const WIZARD_STEPS = [
  {
    id: 'general',
    title: 'General Info.',
    description: 'Name and describe your new agent.',
    validate: validateGeneral,
    render: GeneralInfoStep,
  },
  {
    id: 'persona',
    title: 'Persona',
    description: 'Tailor tone, language, and audience fit.',
    validate: validatePersona,
    render: PersonaStep,
  },
  {
    id: 'knowledge',
    title: 'Knowledge',
    description: 'Connect data sources and guardrails.',
    validate: validateKnowledge,
    render: KnowledgeStep,
  },
  {
    id: 'workflow',
    title: 'Workflow',
    description: 'Define automations and hand-offs.',
    validate: validateWorkflow,
    render: WorkflowStep,
  },
  {
    id: 'launch',
    title: 'Launch',
    description: 'Confirm launch settings and rollout.',
    validate: validateLaunch,
    render: LaunchChecklistStep,
  },
];

function StepFieldHint({ message, showValidation, fallback }) {
  if (showValidation && message) {
    return <p className="text-sm text-destructive">{message}</p>;
  }

  return <p className="text-xs text-muted-foreground">{fallback}</p>;
}

export default function CreateAgent() {
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(wizardReducer, initialWizardState);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [attemptedSteps, setAttemptedSteps] = useState({});
  const [transitionDirection, setTransitionDirection] = useState('forward');

  const updateField = useCallback((stepId, field, value) => {
    dispatch({ type: 'UPDATE_FIELD', payload: { stepId, field, value } });
  }, []);

  const currentStep = WIZARD_STEPS[currentStepIndex];
  const currentValues = state[currentStep.id];
  const currentErrors = useMemo(
    () => (currentStep.validate ? currentStep.validate(currentValues) : {}),
    [currentStep, currentValues]
  );
  const isFinalStep = currentStepIndex === WIZARD_STEPS.length - 1;
  const isCurrentValid = Object.keys(currentErrors).length === 0;

  const moveToStep = useCallback((index, direction = 'forward') => {
    setTransitionDirection(direction);
    setCurrentStepIndex(index);
  }, []);

  const handleBack = useCallback(() => {
    if (currentStepIndex === 0) {
      return;
    }

    moveToStep(currentStepIndex - 1, 'backward');
  }, [currentStepIndex, moveToStep]);

  const handleSkip = useCallback(() => {
    if (isFinalStep) {
      return;
    }

    moveToStep(currentStepIndex + 1, 'forward');
  }, [currentStepIndex, isFinalStep, moveToStep]);

  const handleFinish = useCallback(() => {
    const stepErrors = WIZARD_STEPS.reduce((accumulator, step) => {
      const stepValues = state[step.id];
      const validation = step.validate ? step.validate(stepValues) : {};

      if (Object.keys(validation).length > 0) {
        accumulator[step.id] = validation;
      }

      return accumulator;
    }, {});

    if (Object.keys(stepErrors).length > 0) {
      const firstInvalidIndex = WIZARD_STEPS.findIndex((step) => stepErrors[step.id]);

      setAttemptedSteps((previous) => ({
        ...previous,
        ...Object.fromEntries(WIZARD_STEPS.map((step) => [step.id, true])),
      }));
      if (firstInvalidIndex >= 0) {
        moveToStep(firstInvalidIndex, 'backward');
      }

      return;
    }

    toast.success('Agent blueprint saved.');
    navigate('/agents');
  }, [moveToStep, navigate, state]);

  const handleNext = useCallback(() => {
    setAttemptedSteps((previous) => ({
      ...previous,
      [currentStep.id]: true,
    }));

    if (!isCurrentValid) {
      return;
    }

    if (isFinalStep) {
      handleFinish();
      return;
    }

    moveToStep(currentStepIndex + 1, 'forward');
  }, [currentStep.id, currentStepIndex, handleFinish, isCurrentValid, isFinalStep, moveToStep]);

  const providerValue = useMemo(
    () => ({
      state,
      updateField,
    }),
    [state, updateField]
  );

  const StepComponent = currentStep.render;
  const showValidation = Boolean(attemptedSteps[currentStep.id]);

  return (
    <CreateAgentWizardContext.Provider value={providerValue}>
      <div className="flex h-full min-h-0 flex-col bg-background">
        <WizardStepper steps={WIZARD_STEPS} currentStepIndex={currentStepIndex} />
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div
            key={currentStep.id}
            data-direction={transitionDirection}
            className="wizard-step mx-auto flex max-w-5xl flex-col gap-6"
          >
            <section className="rounded-xl bg-card/50 p-6 shadow-sm backdrop-blur">
              <StepComponent
                values={currentValues}
                errors={currentErrors}
                showValidation={showValidation}
                onFieldChange={(field, value) => updateField(currentStep.id, field, value)}
              />
            </section>
          </div>
        </main>
        <WizardFooter
          isFirstStep={currentStepIndex === 0}
          isFinalStep={isFinalStep}
          onBack={handleBack}
          onSkip={handleSkip}
          onNext={handleNext}
          isNextDisabled={!isCurrentValid}
        />
      </div>
    </CreateAgentWizardContext.Provider>
  );
}

function WizardStepper({ steps, currentStepIndex }) {
  const stepCount = steps.length;
  const currentStep = steps[currentStepIndex];

  const circleClassName =
    'flex h-4 w-4 items-center justify-center rounded-full border-[3px] transition-all duration-200 md:h-[18px] md:w-[18px]';

  return (
    <div className="sticky top-0 z-20 border-b border-border/60 bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
        <div className="flex items-center justify-between text-xs font-medium text-muted-foreground sm:text-sm">
          <span>
            Step {currentStepIndex + 1} of {stepCount}
          </span>
        </div>

        <div className="hidden md:flex md:flex-col md:gap-4">
          <div className="flex items-center justify-between gap-2">
            {steps.map((step, index) => {
              const status =
                index < currentStepIndex
                  ? 'complete'
                  : index === currentStepIndex
                    ? 'current'
                    : 'upcoming';
              const circleStyle =
                status === 'complete'
                  ? { borderColor: ACTIVE_COLOR, backgroundColor: ACTIVE_COLOR }
                  : status === 'current'
                    ? { borderColor: ACTIVE_COLOR }
                    : undefined;

              return (
                <Fragment key={step.id}>
                  <div className="flex min-w-[120px] max-w-[160px] flex-col items-center gap-3 text-center">
                    <span
                      className={cn(
                        'text-sm font-medium transition-colors',
                        status === 'complete' || status === 'current'
                          ? 'text-[#4468AE] dark:text-[#E0E6FF]'
                          : 'text-muted-foreground'
                      )}
                    >
                      {step.title}
                    </span>
                    <span
                      className={cn(
                        circleClassName,
                        status === 'upcoming'
                          ? 'border-border/70 bg-background dark:bg-muted/40'
                          : ''
                      )}
                      style={circleStyle}
                    />
                  </div>
                  {index < steps.length - 1 ? (
                    <div
                      className={cn(
                        'flex-1 h-[2px] rounded-full transition-colors duration-300',
                        index < currentStepIndex ? '' : 'bg-border/70'
                      )}
                      style={
                        index < currentStepIndex ? { backgroundColor: ACTIVE_COLOR } : undefined
                      }
                    />
                  ) : null}
                </Fragment>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3 md:hidden">
          <p className="text-sm font-semibold text-[#4468AE] dark:text-[#E0E6FF]">
            {currentStep.title}
          </p>
          <div className="flex items-center justify-between gap-2">
            {steps.map((step, index) => {
              const status =
                index < currentStepIndex
                  ? 'complete'
                  : index === currentStepIndex
                    ? 'current'
                    : 'upcoming';
              const circleStyle =
                status === 'complete'
                  ? { borderColor: ACTIVE_COLOR, backgroundColor: ACTIVE_COLOR }
                  : status === 'current'
                    ? { borderColor: ACTIVE_COLOR }
                    : undefined;

              return (
                <Fragment key={step.id}>
                  <span
                    className={cn(
                      circleClassName,
                      'h-3 w-3 md:h-[18px] md:w-[18px]',
                      status === 'upcoming' ? 'border-border/70 bg-background dark:bg-muted/40' : ''
                    )}
                    style={circleStyle}
                  />
                  {index < steps.length - 1 ? (
                    <div
                      className={cn(
                        'flex-1 h-[2px] rounded-full transition-colors duration-300',
                        index < currentStepIndex ? '' : 'bg-border/60'
                      )}
                      style={
                        index < currentStepIndex ? { backgroundColor: ACTIVE_COLOR } : undefined
                      }
                    />
                  ) : null}
                </Fragment>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function WizardFooter({ isFirstStep, isFinalStep, onBack, onSkip, onNext, isNextDisabled }) {
  return (
    <footer className="sticky bottom-0 border-t border-border/60 bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-row justify-between flex-1">
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
            disabled={isFirstStep}
            className="gap-2"
          >
            <ChevronLeft className="h-4 w-4" />
            Back
          </Button>
          <div className='flex flex-row'>
            <Button
              type="button"
              onClick={onNext}
              disabled={isNextDisabled}
              className="gap-2 bg-[#4468AE] dark:text-[#E0E6FF] hover:bg-[#4468AE]/85 disabled:opacity-60"
            >
              {isFinalStep ? 'Finish' : 'Next'}
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </footer>
  );
}
