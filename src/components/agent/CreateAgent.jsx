import {
  wizardReducer,
  buildAgentPayload,
  WIZARD_STEPS,
  initialWizardState,
} from '@/utils/agentWizard';

import { StepHeader } from '@/components/form-wizard/StepHeader';
import { StepNavigator } from '@/components/form-wizard/StepNavigator';
import { createAgent } from '@/services/apiService';

import { createContext, useReducer, useState, useCallback, useMemo, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { clearToolsCat } from '@/redux/slices/createAgentSlice';
import { queryClient } from '@/lib/queryUtils';
import { AGNTS_KEY } from '@/constants/agents-constants';

const CreateAgentWizardContext = createContext(null);

export function useCreateAgentWizard() {
  const context = useContext(CreateAgentWizardContext);

  if (!context && import.meta.env?.DEV) {
    console.warn('useCreateAgentWizard must be used within CreateAgentWizardProvider.');
  }

  return context;
}

export default function CreateAgent() {
  const { t } = useTranslation(['agents', 'agent-validation']);
  const reduxdispatch = useDispatch();
  const { toolsCat } = useSelector((state) => state.createAgent);
  const navigate = useNavigate();

  // 🌟 Keep original variable names
  const [state, dispatch] = useReducer(wizardReducer, initialWizardState);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [attemptedSteps, setAttemptedSteps] = useState({});
  const [transitionDirection, setTransitionDirection] = useState('forward');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Keep original signature
  const updateField = useCallback((stepId, field, value) => {
    dispatch({ type: 'UPDATE_FIELD', payload: { stepId, field, value } });
  }, []);

  const currentStep = WIZARD_STEPS[currentStepIndex];
  const currentValues = state[currentStep.id] || {};

  // keep useMemo for computing errors
  const currentErrors = useMemo(() => {
    const values = state[currentStep.id] || {};
    if (!currentStep.validate) return {};

    try {
      return currentStep.validate(values, t) || {};
    } catch (err) {
      console.error('Validation error:', err);
      return {};
    }
  }, [currentStepIndex, currentValues, t]);

  const isFinalStep = currentStepIndex === WIZARD_STEPS.length - 1;
  const isCurrentValid = Object.keys(currentErrors).length === 0;
  const shouldEnforceValidation = !currentStep?.optional;
  const isNextDisabled = (shouldEnforceValidation ? !isCurrentValid : false) || isSubmitting;

  const moveToStep = useCallback((index, direction = 'forward') => {
    setTransitionDirection(direction);
    setCurrentStepIndex(index);
  }, []);

  const handleBack = useCallback(() => {
    if (currentStepIndex > 0) {
      moveToStep(currentStepIndex - 1);
    }
  }, [currentStepIndex, moveToStep]);

  const handleSkip = useCallback(() => {
    if (isFinalStep) {
      return;
    }

    moveToStep(currentStepIndex + 1, 'forward');
  }, [currentStepIndex, isFinalStep, moveToStep]);

  const handleFinish = useCallback(async () => {
    if (isSubmitting) {
      return;
    }

    const stepErrors = WIZARD_STEPS.reduce((accumulator, step) => {
      const stepValues = state[step.id];
      const validation = step.validate ? step.validate(stepValues, t) : {};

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

    const payload = buildAgentPayload(state, toolsCat);

    setIsSubmitting(true);
    try {
      await createAgent(payload);
      queryClient.invalidateQueries({ queryKey: [AGNTS_KEY], refetchType: 'all' });
      navigate('/agents');
      toast.success(t('createSuccess'));
    } catch (error) {
      const errorMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        t('createError');
      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
      reduxdispatch(clearToolsCat());
    }
  }, [isSubmitting, moveToStep, navigate, state, toolsCat]);

  const handleNext = useCallback(() => {
    setAttemptedSteps((prev) => ({ ...prev, [currentStep.id]: true }));

    if (!isCurrentValid && !currentStep.optional) return;

    if (isFinalStep) {
      handleFinish();
      return;
    }

    moveToStep(currentStepIndex + 1);
  }, [
    currentStep.id,
    currentStepIndex,
    handleFinish,
    isCurrentValid,
    isFinalStep,
    moveToStep,
    shouldEnforceValidation,
  ]);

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
        <StepHeader
          steps={WIZARD_STEPS}
          currentStepIndex={currentStepIndex}
          title={t('createTitle')}
        />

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
                onFieldChange={(f, v) => updateField(currentStep.id, f, v)}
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
          isNextDisabled={isNextDisabled}
        />
      </div>
    </CreateAgentWizardContext.Provider>
  );
}
