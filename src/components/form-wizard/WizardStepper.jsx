import { Fragment } from 'react';
import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

const getStepStatus = (index, currentStepIndex) => {
  if (index < currentStepIndex) return 'complete';
  if (index === currentStepIndex) return 'current';
  return 'upcoming';
};

export function WizardStepper({ steps, currentStepIndex, title }) {
  const { t } = useTranslation('agent-wizard');
  const stepCount = steps.length;
  const currentStep = steps[currentStepIndex];
  const stepStates = steps.map((step, index) => {
    const status = getStepStatus(index, currentStepIndex);
    return { step, status, index };
  });

  const circleClassName =
    'flex h-4 w-4 items-center justify-center rounded-full border-[3px] transition-all duration-200 md:h-[18px] md:w-[18px]';

  return (
    <div className="sticky top-0 z-20 border-b border-border/60 bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
        <div className="flex items-center justify-between text-xs font-medium text-muted-foreground sm:text-sm">
          <span>{t('stepOf', { current: currentStepIndex + 1, total: stepCount })}</span>
          <span>{title}</span>
        </div>

        <div className="hidden md:flex md:items-center md:justify-between">
          {stepStates.map(({ step, status, index }) => {
            return (
              <Fragment key={step.id}>
                <div className="flex flex-1 flex-col items-center text-center">
                  <span
                    data-testid={status === 'current' ? 'wizard-current-step-title' : undefined}
                    className={cn(
                      'text-sm font-medium mb-2',
                      status === 'complete' || status === 'current'
                        ? 'text-primary dark:text-primary'
                        : 'text-muted-foreground'
                    )}
                  >
                    {step.titleKey ? t(step.titleKey) : step.title}
                  </span>
                  <span
                    className={cn(
                      circleClassName,
                      status === 'upcoming'
                        ? 'border-border/70 bg-background dark:bg-muted/40'
                        : '',
                      status === 'complete'
                        ? 'border-primary bg-primary'
                        : status === 'current' && 'border-primary'
                    )}
                  />
                </div>
                {index < steps.length - 1 && (
                  <div className="flex flex-1 items-center justify-center px-6">
                    <div
                      className={cn(
                        'h-[2px] w-full rounded-full transition-colors duration-300',
                        index < currentStepIndex ? '' : 'bg-border/70',
                        index < currentStepIndex && 'bg-primary'
                      )}
                    />
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 md:hidden">
          <p
            data-testid="wizard-current-step-title-mobile"
            className="text-sm font-semibold text-primary"
          >
            {currentStep.titleKey ? t(currentStep.titleKey) : currentStep.title}
          </p>
          <div className="flex items-center justify-between gap-2">
            {stepStates.map(({ step, status, index }) => {
              return (
                <Fragment key={step.id}>
                  <span
                    className={cn(
                      circleClassName,
                      'h-3 w-3 md:h-[18px] md:w-[18px]',
                      status === 'upcoming'
                        ? 'border-border/70 bg-background dark:bg-muted/40'
                        : '',
                      status === 'complete'
                        ? 'border-primary bg-primary'
                        : status === 'current' && 'border-primary'
                    )}
                  />
                  {index < steps.length - 1 ? (
                    <div
                      className={cn(
                        'flex-1 h-[2px] rounded-full transition-colors duration-300',
                        index < currentStepIndex ? '' : 'bg-border/60',
                        index < currentStepIndex && 'bg-primary'
                      )}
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

const wizardStepShape = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  title: PropTypes.string,
  titleKey: PropTypes.string,
});

WizardStepper.propTypes = {
  steps: PropTypes.arrayOf(wizardStepShape).isRequired,
  currentStepIndex: PropTypes.number.isRequired,
  title: PropTypes.string.isRequired,
};
