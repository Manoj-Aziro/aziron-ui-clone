import { Fragment } from 'react';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

// const ACTIVE_COLOR = '#4468AE';

export function WizardStepper({ steps, currentStepIndex, title }) {
  const { t } = useTranslation('agent-wizard');
  const stepCount = steps.length;
  const currentStep = steps[currentStepIndex];
  const stepStates = steps.map((step, index) => {
    const status =
      index < currentStepIndex ? 'complete' : index === currentStepIndex ? 'current' : 'upcoming';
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
            // const circleStyle =
            //   status === 'complete'
            //     ? { borderColor: ACTIVE_COLOR, backgroundColor: ACTIVE_COLOR }
            //     : status === 'current'
            //       ? { borderColor: ACTIVE_COLOR }
            //       : undefined;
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
                    // style={circleStyle}
                  />
                </div>
                {/* Connector line between steps */}
                {index < steps.length - 1 && (
                  <div className="flex flex-1 items-center justify-center px-6">
                    <div
                      className={cn(
                        'h-[2px] w-full rounded-full transition-colors duration-300',
                        index < currentStepIndex ? '' : 'bg-border/70',
                        index < currentStepIndex && 'bg-primary'
                      )}
                      // style={
                      //   index < currentStepIndex ? { backgroundColor: ACTIVE_COLOR } : undefined
                      // }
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
              // const circleStyle =
              //   status === 'complete'
              //     ? { borderColor: ACTIVE_COLOR, backgroundColor: ACTIVE_COLOR }
              //     : status === 'current'
              //       ? { borderColor: ACTIVE_COLOR }
              //       : undefined;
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
                    // style={circleStyle}
                  />
                  {index < steps.length - 1 ? (
                    <div
                      className={cn(
                        'flex-1 h-[2px] rounded-full transition-colors duration-300',
                        index < currentStepIndex ? '' : 'bg-border/60',
                        index < currentStepIndex && 'bg-primary'
                      )}
                      // style={
                      //   index < currentStepIndex ? { backgroundColor: ACTIVE_COLOR } : undefined
                      // }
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
