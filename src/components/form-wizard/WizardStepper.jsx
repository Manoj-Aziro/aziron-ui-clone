import { cn } from '@/lib/utils';

export function WizardStepper({ steps, currentStepIndex: currentStep }) {
  return (
    <div className="w-full mx-auto px-6 z-20 border-b border-border/60 bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between">
        {steps.map((step, index) => {
          const isActive = index === currentStep;
          const isCompleted = index < currentStep;

          return (
            <div
              key={step.id ?? index}
              className={cn('flex items-center gap-4', index < steps.length - 1 ? 'flex-1' : '')}
            >
              {/* Step */}
              <div className="flex flex-col items-center text-center">
                <div
                  className={cn(
                    'flex h-7 w-7  items-center justify-center rounded-full border border-border text-sm font-medium transition-all',
                    isActive && 'text-primary',
                    isCompleted && 'bg-primary border-primary text-white',
                    !isActive && !isCompleted && 'bg-muted-foreground text-primary-foreground'
                  )}
                >
                  {index + 1}
                </div>
              </div>
              <div className="flex flex-col items-center text-muted-foreground font-medium text-base">
                <p className={cn('w-full', (isActive || isCompleted) && 'font-bold text-primary')}>
                  Step {index + 1}
                </p>
                <p className={`${(isActive || isCompleted) && 'text-foreground font-medium'}`}>
                  {step.title}
                </p>
              </div>

              {/* Connector */}
              {index < steps.length - 1 && (
                <div className="flex-1 mr-2 h-[2px]">
                  <div className="border border-border" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
