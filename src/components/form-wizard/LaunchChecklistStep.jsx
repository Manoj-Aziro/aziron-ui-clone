import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import PropTypes from 'prop-types';
import { StepFieldHint } from './StepFieldHint';

export function LaunchChecklistStep({ values, errors, showValidation, onFieldChange }) {
  return (
    <div className="space-y-6">
      <fieldset className="space-y-4 rounded-xl border border-border/60 bg-card/50 p-5 shadow-sm">
        <legend className="text-sm font-medium text-muted-foreground">Launch preferences</legend>

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            aria-label="Notify workspace members"
            className="mt-1 h-4 w-4 rounded border-border text-primary"
            checked={values.notifyTeam}
            onChange={(event) => onFieldChange('notifyTeam', event.target.checked)}
          />
          <span>
            <span className="font-medium text-foreground">Notify workspace members</span>
            <span className="block text-muted-foreground">
              Send an announcement when this agent becomes active.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            aria-label="Require human review for first week"
            className="mt-1 h-4 w-4 rounded border-border text-primary"
            checked={values.requireHumanReview}
            onChange={(event) => onFieldChange('requireHumanReview', event.target.checked)}
          />
          <span>
            <span className="font-medium text-foreground">Require human review for first week</span>
            <span className="block text-muted-foreground">
              Flag all conversations for manual review until you disable this setting.
            </span>
          </span>
        </label>
      </fieldset>
      <div className="space-y-2">
        <Label htmlFor="launch-notes">Launch notes</Label>
        <Textarea
          id="launch-notes"
          value={values.launchNotes}
          onChange={(event) => onFieldChange('launchNotes', event.target.value)}
          placeholder="Share training resources, scripts, or reminders for the team."
          rows={5}
          aria-invalid={Boolean(showValidation && errors.launchNotes)}
        />
        <StepFieldHint
          message={errors.launchNotes}
          showValidation={showValidation}
          fallback="Optional, but helpful for building context with collaborators."
        />
      </div>
      <label className="flex items-start gap-3 rounded-lg border border-border/70 bg-muted/20 p-4 text-sm">
        <input
          type="checkbox"
          aria-label="Everything looks good — launch this agent."
          className="mt-1 h-4 w-4 rounded border-border text-primary"
          checked={values.confirmLaunch}
          onChange={(event) => onFieldChange('confirmLaunch', event.target.checked)}
        />
        <span>
          <span className="font-medium text-foreground">
            Everything looks good — launch this agent.
          </span>
          <StepFieldHint
            message={errors.confirmLaunch}
            showValidation={showValidation}
            fallback="Double-check details before activating in production."
          />
        </span>
      </label>
    </div>
  );
}

LaunchChecklistStep.propTypes = {
  errors: PropTypes.shape({
    confirmLaunch: PropTypes.string,
    launchNotes: PropTypes.string,
  }).isRequired,
  onFieldChange: PropTypes.func.isRequired,
  showValidation: PropTypes.bool.isRequired,
  values: PropTypes.shape({
    confirmLaunch: PropTypes.bool,
    launchNotes: PropTypes.string,
    notifyTeam: PropTypes.bool,
    requireHumanReview: PropTypes.bool,
  }).isRequired,
};
