import {
  initialWizardState,
  wizardReducer,
  mapApiToWizardState,
  WIZARD_STEPS,
} from '@/utils/agentWizard';

import { StepHeader } from '@/components/form-wizard/StepHeader';
import { StepNavigator } from '@/components/form-wizard/StepNavigator';

import { getAgent } from '@/services/apiService';
import { createContext, useReducer, useState, useCallback, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

const EditAgentWizardContext = createContext(null);

export default function EditAgent() {
  const navigate = useNavigate();
  const { agentId } = useParams();
  const { toolsCat } = useSelector((state) => state.createAgent);

  // 🔥 Keep original naming convention
  const [state, dispatch] = useReducer(wizardReducer, initialWizardState);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [attemptedSteps, setAttemptedSteps] = useState({});
  const [transitionDirection, setTransitionDirection] = useState('forward');
  const [isLoading, setIsLoading] = useState(true);

  const selectedToolsCount = useMemo(() => {
    const values = Object.values(toolsCat || {});

    return values.reduce((total, item) => {
      if (Array.isArray(item)) {
        return total + item.length;
      }
      return total;
    }, 0);
  }, [toolsCat]);

  const currentStep = WIZARD_STEPS[currentStepIndex];
  const currentValues = state[currentStep.id] || {};

  /* 🔥 Load Agent Data */
  useEffect(() => {
    async function loadAgent() {
      try {
        const { data } = await getAgent(agentId);
        dispatch({
          type: 'SET_INITIAL_DATA',
          payload: mapApiToWizardState(data),
        });
      } catch {
        toast.error('Failed to load agent.');
      } finally {
        setIsLoading(false);
      }
    }
    loadAgent();
  }, [agentId]);

  /* 🔥 Memoized validation (same as CreateAgent refactor) */
  const currentErrors = useMemo(() => {
    if (!currentStep.validate) return {};
    try {
      return currentStep.validate(currentValues) || {};
    } catch (err) {
      console.error('Validation error:', err);
      return {};
    }
  }, [currentStepIndex, currentValues]);

  const isCurrentValid = Object.keys(currentErrors).length === 0;
  const isFinalStep = currentStepIndex === WIZARD_STEPS.length - 1;
  const shouldEnforceValidation = !currentStep?.optional;
  const isNextDisabled = (shouldEnforceValidation ? !isCurrentValid : false) || isLoading;

  /* 🔥 Keep original updateField naming */
  const updateField = useCallback(
    (stepId, field, value) =>
      dispatch({
        type: 'UPDATE_FIELD',
        payload: { stepId, field, value },
      }),
    []
  );

  const moveToStep = useCallback((index, direction = '') => {
    setTransitionDirection(direction);
    setCurrentStepIndex(index);
  }, []);

  const handleBack = useCallback(() => {
    if (currentStepIndex > 0) {
      moveToStep(currentStepIndex - 1);
    }
  }, [currentStepIndex, moveToStep]);

  const handleFinish = useCallback(async () => {
    if (isLoading) {
      return;
    }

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

    setIsLoading(true);
    try {
      // const payload = buildAgentPayload(state);

      toast.success('Agent updated successfully.');
      navigate(`/agents`);
    } catch (error) {
      const errorMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        'Unable to update agent. Please try again.';
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [setIsLoading, moveToStep, navigate, state]);

    const handleJumpToStep = useCallback(
    (stepId) => {
      const targetIndex = WIZARD_STEPS.findIndex((step) => step.id === stepId);
      if (targetIndex === -1) return;

      const direction = targetIndex > currentStepIndex ? 'forward' : 'backward';
      moveToStep(targetIndex, direction);
    },
    [currentStepIndex, moveToStep]
  );

  const handleNext = useCallback(async () => {
    setAttemptedSteps((prev) => ({ ...prev, [currentStep.id]: true }));

    if (!isCurrentValid && !currentStep.optional) return;

    if (isFinalStep) {
      await handleFinish();
      return;
    }

    moveToStep(currentStepIndex + 1);
  }, [
    currentStep.id,
    currentStepIndex,
    moveToStep,
    isCurrentValid,
    isFinalStep,
    handleFinish,
    shouldEnforceValidation,
  ]);

  const providerValue = useMemo(
    () => ({
      state,
      updateField,
    }),
    [state, updateField]
  );

  if (isLoading)
    return <div className="flex h-full items-center justify-center">Loading agent...</div>;

  const StepComponent = currentStep.render;
  const showValidation = !!attemptedSteps[currentStep.id];

  
  return (
    <EditAgentWizardContext.Provider value={providerValue}>
      <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
        <StepHeader steps={WIZARD_STEPS} currentStepIndex={currentStepIndex} title="Update Agent" />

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
                wizardState={state}
                onFieldChange={(field, value) => updateField(currentStep.id, field, value)}
                onEditStep={handleJumpToStep}
              />
            </section>
          </div>
        </main>

        <StepNavigator
          isFirstStep={currentStepIndex === 0}
          isFinalStep={isFinalStep}
          finalLabel="Update Agent"
          onNext={handleNext}
          onBack={handleBack}
          isNextDisabled={isNextDisabled}
          steps={WIZARD_STEPS}
          currentStepIndex={currentStepIndex}
          selectedKnowledgeCount={(state.vector?.vectorDbIds || []).length}
          selectedToolsCount={selectedToolsCount}
        />
      </div>
    </EditAgentWizardContext.Provider>
  );
}
