import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, ArrowRight, X } from 'lucide-react';
import PropTypes from 'prop-types';
import { Link, useLocation } from 'react-router-dom';

export function WizardFooter({
  isFirstStep,
  isFinalStep,
  onBack,
  onNext,
  isNextDisabled,
  steps = [],
  currentStepIndex = 0,
  selectedKnowledgeCount = 0,
  selectedToolsCount = 0,
  finalLabel = 'Create Agent',
}) {
  const loc = useLocation();
  const nextStepTitle = !isFinalStep && steps[currentStepIndex + 1]?.title;
  const currentStep = steps[currentStepIndex];
  const currentStepId = currentStep?.id;

  let statusMessage = null;

  if (currentStepId === 'vector') {
    statusMessage =
      selectedKnowledgeCount > 0
        ? `${selectedKnowledgeCount} Knowledge hub${selectedKnowledgeCount > 1 ? 's' : ''} selected`
        : '';
  } else if (currentStepId === 'tools') {
    const count = selectedToolsCount;
    statusMessage = count > 0 ? `${count} tool${count > 1 ? 's' : ''} selected` : '';
  }

  return (
    <footer className="sticky bottom-0 border-t border-border/60 bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6 lg:px-8">
      <div className="mx-auto flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-row justify-between flex-1 gap-2">
          <div className="text-sm text-secondary-foreground font-medium self-center">
            {statusMessage}
          </div>
          <div className="flex flex-row gap-4">
            <Button type="button" variant="secondary" asChild>
              <Link to={new URLSearchParams(loc.search).get('back')}>
                <X className="h-4 w-4" />
                Cancel
              </Link>
            </Button>
            {!isFirstStep && (
              <Button
                type="button"
                variant="secondary"
                onClick={onBack}
                disabled={isFirstStep}
                className="gap-2"
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </Button>
            )}

            <Button type="button" onClick={onNext} disabled={isNextDisabled} className="gap-2">
              <span>
                {isFinalStep ? finalLabel : nextStepTitle ? `Next: ${nextStepTitle}` : 'Next'}
              </span>
              <span>{!isFinalStep ? <ArrowRight className="h-4 w-4" /> : null}</span>
            </Button>
          </div>
        </div>
      </div>
    </footer>
  );
}

WizardFooter.propTypes = {
  isFirstStep: PropTypes.bool,
  isFinalStep: PropTypes.bool,
  onBack: PropTypes.func,
  onSkip: PropTypes.func,
  onNext: PropTypes.func,
  isNextDisabled: PropTypes.bool,
  steps: PropTypes.arrayOf(
    PropTypes.shape({
      title: PropTypes.string,
    })
  ),
  currentStepIndex: PropTypes.number,
  selectedKnowledgeCount: PropTypes.number,
  selectedToolsCount: PropTypes.number,
  finalLabel: PropTypes.string,
};
