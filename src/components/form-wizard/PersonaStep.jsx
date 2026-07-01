import PropTypes from 'prop-types';

import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { StepFieldHint } from './StepFieldHint';

export function PersonaStep({ values, errors, showValidation, onFieldChange }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3 lg:gap-8">
        <div className="space-y-2">
          <Label htmlFor="persona-tone">Tone</Label>
          <select
            id="persona-tone"
            value={values.tone}
            onChange={(event) => onFieldChange('tone', event.target.value)}
            className={cn(
              'h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              showValidation && errors.tone
                ? 'border-destructive focus-visible:ring-destructive'
                : undefined
            )}
            aria-invalid={Boolean(showValidation && errors.tone)}
          >
            <option value="balanced">Balanced</option>
            <option value="friendly">Friendly</option>
            <option value="professional">Professional</option>
            <option value="confident">Confident</option>
            <option value="technical">Technical</option>
          </select>
          <StepFieldHint
            message={errors.tone}
            showValidation={showValidation}
            fallback="Controls how formal or casual responses should be."
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="persona-language">Default language</Label>
          <select
            id="persona-language"
            value={values.language}
            onChange={(event) => onFieldChange('language', event.target.value)}
            className={cn(
              'h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              showValidation && errors.language
                ? 'border-destructive focus-visible:ring-destructive'
                : undefined
            )}
            aria-invalid={Boolean(showValidation && errors.language)}
          >
            <option value="en">English (EN)</option>
            <option value="es">Español (ES)</option>
            <option value="de">Deutsch (DE)</option>
            <option value="fr">Français (FR)</option>
            <option value="ja">日本語 (JA)</option>
          </select>
          <StepFieldHint
            message={errors.language}
            showValidation={showValidation}
            fallback="Choose the default language for automated replies."
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="persona-response-length">Response length</Label>
          <select
            id="persona-response-length"
            value={values.responseLength}
            onChange={(event) => onFieldChange('responseLength', event.target.value)}
            className={cn(
              'h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              showValidation && errors.responseLength
                ? 'border-destructive focus-visible:ring-destructive'
                : undefined
            )}
            aria-invalid={Boolean(showValidation && errors.responseLength)}
          >
            <option value="concise">Concise</option>
            <option value="medium">Balanced</option>
            <option value="detailed">Detailed</option>
          </select>
          <StepFieldHint
            message={errors.responseLength}
            showValidation={showValidation}
            fallback="Decide how much detail replies should include by default."
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="persona-audience">Intended audience</Label>
        <Textarea
          id="persona-audience"
          value={values.audience}
          onChange={(event) => onFieldChange('audience', event.target.value)}
          placeholder="Outline who engages with this agent and what they need from it."
          rows={5}
          aria-invalid={Boolean(showValidation && errors.audience)}
        />
        <StepFieldHint
          message={errors.audience}
          showValidation={showValidation}
          fallback="Knowing the audience helps tailor responses, permissions, and task guidance."
        />
      </div>
    </div>
  );
}

PersonaStep.propTypes = {
  values: PropTypes.shape({
    tone: PropTypes.string,
    language: PropTypes.string,
    responseLength: PropTypes.string,
    audience: PropTypes.string,
  }).isRequired,
  errors: PropTypes.shape({
    tone: PropTypes.string,
    language: PropTypes.string,
    responseLength: PropTypes.string,
    audience: PropTypes.string,
  }).isRequired,
  showValidation: PropTypes.bool.isRequired,
  onFieldChange: PropTypes.func.isRequired,
};
