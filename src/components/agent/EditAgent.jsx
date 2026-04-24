import {
  initialWizardState,
  wizardReducer,
  mapApiToWizardState,
  buildAgentUpdatePayload,
  WIZARD_STEPS,
} from '@/utils/agentWizard';

import { StepHeader } from '@/components/form-wizard/StepHeader';
import { StepNavigator } from '@/components/form-wizard/StepNavigator';

import { getAgent, updateAgent } from '@/services/apiService';
import {
  createContext,
  useReducer,
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { queryClient } from '@/lib/queryUtils';
import { AGNTS_KEY } from '@/constants/agents-constants';

const EditAgentWizardContext = createContext(null);

export default function EditAgent() {
  const { t } = useTranslation(['agents', 'agent-wizard', 'agent-validation']);
  const navigate = useNavigate();
  const { agentId } = useParams();
  const [searchParams] = useSearchParams();
  const backPath = searchParams.get('back') || '/agents';
  const initialStateRef = useRef(initialWizardState);

  // 🔥 Keep original naming convention
  const [state, dispatch] = useReducer(wizardReducer, initialWizardState);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [attemptedSteps, setAttemptedSteps] = useState({});
  const [transitionDirection, setTransitionDirection] = useState('forward');
  const [isLoading, setIsLoading] = useState(true);

  const currentStep = WIZARD_STEPS[currentStepIndex];
  const currentValues = useMemo(() => state[currentStep.id] || {}, [currentStep.id, state]);

  /* 🔥 Load Agent Data */
  useEffect(() => {
    async function loadAgent() {
      try {
        const { data } = await getAgent(agentId);
        const mappedState = mapApiToWizardState(data);
        initialStateRef.current = mappedState;
        dispatch({
          type: 'SET_INITIAL_DATA',
          payload: mappedState,
        });
      } catch {
        toast.error(t('agents:loadAgentError'));
      } finally {
        setIsLoading(false);
      }
    }
    loadAgent();
  }, [agentId, t]);

  /* 🔥 Memoized validation (same as CreateAgent refactor) */
  const currentErrors = useMemo(() => {
    if (!currentStep.validate) return {};
    try {
      return currentStep.validate(currentValues, t) || {};
    } catch (err) {
      console.error('Validation error:', err);
      return {};
    }
  }, [currentStep, currentValues, t]);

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

    setIsLoading(true);
    try {
      const payload = buildAgentUpdatePayload(state, initialStateRef.current);

      await updateAgent(agentId, payload);
      queryClient.invalidateQueries({ queryKey: [AGNTS_KEY], refetchType: 'all' });
      toast.success(t('agents:editSuccess'));
      navigate(backPath);
    } catch (error) {
      const errorMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        t('agents:editError');
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [agentId, backPath, isLoading, moveToStep, navigate, state, t]);

  const handleNext = useCallback(async () => {
    setAttemptedSteps((prev) => ({ ...prev, [currentStep.id]: true }));

    if (!isCurrentValid && !currentStep.optional) return;

    if (isFinalStep) {
      await handleFinish();
      return;
    }

    moveToStep(currentStepIndex + 1);
  }, [currentStep, currentStepIndex, moveToStep, isCurrentValid, isFinalStep, handleFinish]);

  const providerValue = useMemo(
    () => ({
      state,
      updateField,
    }),
    [state, updateField]
  );

  if (isLoading)
    return (
      <div data-testid="edit-agent-loading" className="flex h-full items-center justify-center">
        {t('agents:loadingAgent')}
      </div>
    );

  const StepComponent = currentStep.render;
  const showValidation = !!attemptedSteps[currentStep.id];
  return (
    <EditAgentWizardContext.Provider value={providerValue}>
      <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
        <StepHeader
          steps={WIZARD_STEPS}
          currentStepIndex={currentStepIndex}
          title={t('agents:editTitle')}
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
                onFieldChange={(field, value) => updateField(currentStep.id, field, value)}
              />
            </section>
          </div>
        </main>

        <StepNavigator
          isFirstStep={currentStepIndex === 0}
          isFinalStep={isFinalStep}
          finalLabel={t('agent-wizard:updateAgent')}
          onNext={handleNext}
          onBack={handleBack}
          isNextDisabled={isNextDisabled}
        />
      </div>
    </EditAgentWizardContext.Provider>
  );
}
