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

import { StepHeader } from '@/components/form-wizard/StepHeader';
import { StepNavigator } from '@/components/form-wizard/StepNavigator';
import { AgentDetailsStep } from '@/components/form-wizard/AgentDetailsStep';
import { ToolConfigurationStep } from '@/components/form-wizard/ToolConfigurationStep';
import { VectorDatabaseStep } from '@/components/form-wizard/VectorDatabaseStep';
import { SummaryStep } from '@/components/form-wizard/SummaryStep';

const CreateAgentWizardContext = createContext(null);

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
  'agent-details': {
    name: '',
    description: '',
    systemPrompt: '',
    llmProvider: '',
    llmModel: '',
  },
  tools: {
    tone: 'balanced',
    language: 'en',
    responseLength: 'medium',
    audience: '',
  },
  vector: {
    enableKnowledge: false,
    primaryDataSource: 'none',
    knowledgeNotes: '',
  },
  configurations: {
    enableTools: true,
    goal: '',
    handoff: '',
    escalationContact: '',
  },
  parameters: {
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

  if (!values.description?.trim()) {
    errors.description = 'Add a short description of what this agent does.';
  } else if (values.description.trim().length < 20) {
    errors.description = 'Help us out with at least twenty characters.';
  }

  if (!values.systemPrompt?.trim()) {
    errors.systemPrompt = 'System prompt is required.';
  } else if (values.systemPrompt.trim().length < 20) {
    errors.systemPrompt = 'Add at least twenty characters.';
  }

  if (!values.llmProvider) {
    errors.llmProvider = 'Select an LLM provider.';
  }
  if (!values.llmModel) {
    errors.llmModel = 'Select an LLM model.';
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

const WIZARD_STEPS = [
  {
    id: 'agent-details',
    title: 'Agent Details',
    description:
      'Provide the basic information for your agent, including name, description, and purpose.',
    validate: validateGeneral,
    render: AgentDetailsStep,
  },
  {
    id: 'vector',
    title: 'Attach Vector DB',
    description:
      'Connect to a vector database and configure knowledge sources for better grounding.',
    validate: validateKnowledge,
    render: VectorDatabaseStep,
  },
  {
    id: 'tools',
    title: 'Tool Configuration',
    description:
      'Select and configure the tools your agent will use, such as integrations and utilities.',
    validate: validatePersona,
    render: ToolConfigurationStep,
  },
  {
    id: 'parameters',
    title: 'Summary',
    description:
      'Review and finalize launch preferences before creating your agent.',
    validate: validateLaunch,
    render: SummaryStep,
  },
];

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
      <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
        <StepHeader steps={WIZARD_STEPS} currentStepIndex={currentStepIndex} />
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div
            key={currentStep.id}
            data-direction={transitionDirection}
            className="wizard-step mx-auto flex max-w-5xl flex-col gap-6 transition-all duration-300 data-[direction=forward]:animate-in data-[direction=backward]:animate-in"
          >
            <section className="rounded-xl shadow-none">
              <StepComponent
                values={currentValues}
                errors={currentErrors}
                showValidation={showValidation}
                onFieldChange={(field, value) => updateField(currentStep.id, field, value)}
              />
            </section>
          </div>
        </main>
        <StepNavigator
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
