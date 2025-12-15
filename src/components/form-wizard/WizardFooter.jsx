import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function WizardFooter({
  isFirstStep,
  isFinalStep,
  onBack,
  onSkip,
  onNext,
  isNextDisabled,
  finalLabel = 'Create Agent',
}) {
  return (
    <footer className="sticky bottom-0 border-t border-border/60 bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-row justify-end flex-1 gap-2">
          {!isFirstStep && (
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
          )}

          <div className="flex flex-row">
            <Button
              type="button"
              onClick={onNext}
              disabled={isNextDisabled}
              className="gap-2 bg-[#4468AE] dark:text-[#E0E6FF] hover:bg-[#4468AE]/85 disabled:opacity-60"
            >
              {isFinalStep ? finalLabel : 'Next'}
              {!isFinalStep ? <ChevronRight className="h-4 w-4" /> : null}
            </Button>
          </div>
        </div>
      </div>
    </footer>
  );
}
