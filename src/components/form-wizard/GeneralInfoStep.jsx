import PropTypes from 'prop-types';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { StepFieldHint } from './StepFieldHint';

export function GeneralInfoStep({ values, errors, showValidation, onFieldChange }) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="agent-name">Agent name</Label>
        <Input
          id="agent-name"
          value={values.name}
          onChange={(event) => onFieldChange('name', event.target.value)}
          placeholder="Acme Support Concierge"
          aria-invalid={Boolean(showValidation && errors.name)}
          isError={errors.name}
        />
        <StepFieldHint
          message={errors.name}
          showValidation={showValidation}
          fallback="Give your agent a memorable, action-oriented name."
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="agent-tagline">Tagline</Label>
        <Input
          id="agent-tagline"
          value={values.tagline}
          onChange={(event) => onFieldChange('tagline', event.target.value)}
          placeholder="Answers product questions instantly"
          aria-invalid={Boolean(showValidation && errors.tagline)}
          isError={errors.tagline}
        />
        <StepFieldHint
          message={errors.tagline}
          showValidation={showValidation}
          fallback="Summarize how this agent helps teammates or customers."
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="agent-description">Description</Label>
        <Textarea
          id="agent-description"
          value={values.description}
          onChange={(event) => onFieldChange('description', event.target.value)}
          placeholder="Describe key responsibilities, workflows, and anything unique about this agent."
          rows={6}
          aria-invalid={Boolean(showValidation && errors.description)}
          isError={errors.description}
        />
        <StepFieldHint
          message={errors.description}
          showValidation={showValidation}
          fallback="Include enough detail so collaborators can quickly understand scope and guardrails."
        />
      </div>
    </div>
  );
}

GeneralInfoStep.propTypes = {
  values: PropTypes.shape({
    name: PropTypes.string,
    tagline: PropTypes.string,
    description: PropTypes.string,
  }).isRequired,
  errors: PropTypes.shape({
    name: PropTypes.string,
    tagline: PropTypes.string,
    description: PropTypes.string,
  }).isRequired,
  showValidation: PropTypes.bool.isRequired,
  onFieldChange: PropTypes.func.isRequired,
};
