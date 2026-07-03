import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import PropTypes from 'prop-types';
import { StepFieldHint } from './StepFieldHint';

export function WorkflowStep({ values, errors, showValidation, onFieldChange }) {
  return (
    <div className="space-y-6">
      <fieldset className="space-y-4 rounded-xl border border-border/60 bg-card/50 p-5 shadow-sm">
        <legend className="text-sm font-medium text-muted-foreground">Automation & routing</legend>

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            aria-label="Allow tool execution"
            className="mt-1 h-4 w-4 rounded border-border text-primary"
            checked={values.enableTools}
            onChange={(event) => onFieldChange('enableTools', event.target.checked)}
          />
          <span>
            <span className="font-medium text-foreground">Allow tool execution</span>
            <span className="block text-muted-foreground">
              Enable workflows, API calls, or scripted actions when the agent has enough context.
            </span>
          </span>
        </label>

        <div className="space-y-2">
          <Label htmlFor="workflow-escalation">Escalation contact</Label>
          <Input
            id="workflow-escalation"
            value={values.escalationContact}
            onChange={(event) => onFieldChange('escalationContact', event.target.value)}
            placeholder="billing@acme.co"
            aria-invalid={Boolean(showValidation && errors.escalationContact)}
          />
          <StepFieldHint
            message={errors.escalationContact}
            showValidation={showValidation}
            fallback="Who should step in when the conversation needs a human?"
          />
        </div>
      </fieldset>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="workflow-goal">Primary goal</Label>
          <Textarea
            id="workflow-goal"
            value={values.goal}
            onChange={(event) => onFieldChange('goal', event.target.value)}
            placeholder="Resolve billing questions, coordinate escalations, and capture feedback to improve future automations."
            rows={5}
            aria-invalid={Boolean(showValidation && errors.goal)}
          />
          <StepFieldHint
            message={errors.goal}
            showValidation={showValidation}
            fallback="A clear goal keeps automations aligned with business outcomes."
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="workflow-handoff">Human hand-off instructions</Label>
          <Textarea
            id="workflow-handoff"
            value={values.handoff}
            onChange={(event) => onFieldChange('handoff', event.target.value)}
            placeholder="Hand off to the finance queue when customer sentiment drops or after two unanswered follow-ups."
            rows={5}
            aria-invalid={Boolean(showValidation && errors.handoff)}
          />
          <StepFieldHint
            message={errors.handoff}
            showValidation={showValidation}
            fallback="Clarify what should happen when the agent needs help or reaches the edge of scope."
          />
        </div>
      </div>
    </div>
  );
}

WorkflowStep.propTypes = {
  errors: PropTypes.shape({
    escalationContact: PropTypes.string,
    goal: PropTypes.string,
    handoff: PropTypes.string,
  }).isRequired,
  onFieldChange: PropTypes.func.isRequired,
  showValidation: PropTypes.bool.isRequired,
  values: PropTypes.shape({
    enableTools: PropTypes.bool,
    escalationContact: PropTypes.string,
    goal: PropTypes.string,
    handoff: PropTypes.string,
  }).isRequired,
};
