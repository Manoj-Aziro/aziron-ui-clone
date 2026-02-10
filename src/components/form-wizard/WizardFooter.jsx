import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import PropTypes from 'prop-types';
import { Link, useLocation } from 'react-router-dom';

export function WizardFooter({
  isFirstStep,
  isFinalStep,
  onBack,
  onSkip,
  onNext,
  isNextDisabled,
  finalLabel = 'Create Agent',
}) {
  const loc = useLocation();

  return (
    <footer className="sticky bottom-0 border-t border-border/60 bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-row justify-between flex-1 gap-2">
          <Button type="button" variant="outline" asChild>
            <Link to={new URLSearchParams(loc.search).get('back')}>Cancel</Link>
          </Button>

          <div className="flex flex-row gap-2">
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

            <Button
              type="button"
              onClick={onNext}
              disabled={isNextDisabled}
              className="gap-2 bg-[#4468AE] dark:text-[#E0E6FF] hover:bg-[#4468AE]/85 disabled:opacity-60"
            >
              <span>{isFinalStep ? finalLabel : 'Next'}</span>
              <span>{!isFinalStep ? <ChevronRight className="h-4 w-4" /> : null}</span>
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
  finalLabel: PropTypes.string,
};
