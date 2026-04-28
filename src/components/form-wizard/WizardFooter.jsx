import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import PropTypes from 'prop-types';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { clearToolsCat } from '@/redux/slices/createAgentSlice';

export function WizardFooter({
  isFirstStep,
  isFinalStep,
  onBack,
  onNext,
  isNextDisabled,
  finalLabel,
}) {
  const { t } = useTranslation('agent-wizard');
  const loc = useLocation();
  const finalButtonLabel = finalLabel || t('createAgent');
  const navigate = useNavigate();
  const dispatch = useDispatch();

  return (
    <footer className="sticky bottom-0 border-t border-border/60 bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-row justify-between flex-1 gap-2">
          <Button
            data-testid="wizard-cancel"
            onClick={() => {
              dispatch(clearToolsCat());
              navigate(new URLSearchParams(loc.search).get('back'));
            }}
            type="button"
            variant="outline"
          >
            {t('cancel')}
          </Button>

          <div className="flex flex-row gap-2">
            {!isFirstStep && (
              <Button
                data-testid="wizard-back"
                type="button"
                variant="outline"
                onClick={onBack}
                disabled={isFirstStep}
                className="gap-2"
              >
                <ChevronLeft className="h-4 w-4" />
                {t('back')}
              </Button>
            )}

            <Button
              data-testid="wizard-next"
              type="button"
              onClick={onNext}
              disabled={isNextDisabled}
              className="gap-2"
            >
              <span>{isFinalStep ? finalButtonLabel : t('next')}</span>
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
