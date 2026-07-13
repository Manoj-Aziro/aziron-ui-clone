import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import PropTypes from 'prop-types';
import { StepFieldHint } from './StepFieldHint';

export function KnowledgeStep({ values, errors, showValidation, onFieldChange }) {
  return (
    <div className="space-y-6">
      <fieldset className="space-y-4 rounded-xl border border-border/60 bg-card/50 p-5 shadow-sm">
        <legend className="text-sm font-medium text-muted-foreground">Knowledge & data</legend>
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            aria-label="Enable knowledge base access"
            className="mt-1 h-4 w-4 rounded border-border text-primary"
            checked={values.enableKnowledge}
            onChange={(event) => onFieldChange('enableKnowledge', event.target.checked)}
          />
          <span>
            <span className="font-medium text-foreground">Enable knowledge base access</span>
            <span className="block text-muted-foreground">
              Allow the agent to ground responses using connected knowledge sources.
            </span>
          </span>
        </label>

        <div className="space-y-2">
          <Label htmlFor="knowledge-data-source">Primary data source</Label>
          <select
            id="knowledge-data-source"
            value={values.primaryDataSource}
            onChange={(event) => onFieldChange('primaryDataSource', event.target.value)}
            className={
              'h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
            }
            aria-invalid={Boolean(showValidation && errors.primaryDataSource)}
          >
            <option value="none">Select a data source</option>
            <option value="knowledge-base">Knowledge Base</option>
            <option value="crm">CRM Records</option>
            <option value="product-catalog">Product Catalog</option>
            <option value="documents">Document Workspace</option>
            <option value="custom">Custom API feed</option>
          </select>
          <StepFieldHint
            message={errors.primaryDataSource}
            showValidation={showValidation}
            fallback="Pick the primary resource the agent should consult for answers."
          />
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="knowledge-notes">Guidance & guardrails</Label>
        <Textarea
          id="knowledge-notes"
          value={values.knowledgeNotes}
          onChange={(event) => onFieldChange('knowledgeNotes', event.target.value)}
          placeholder="Explain which scenarios require knowledge grounding or when to fall back to a human."
          rows={5}
          aria-invalid={Boolean(showValidation && errors.knowledgeNotes)}
        />
        <StepFieldHint
          message={errors.knowledgeNotes}
          showValidation={showValidation}
          fallback="Share instructions so the agent knows when to reference specific sources."
        />
      </div>
    </div>
  );
}

KnowledgeStep.propTypes = {
  errors: PropTypes.shape({
    knowledgeNotes: PropTypes.string,
    primaryDataSource: PropTypes.string,
  }).isRequired,
  onFieldChange: PropTypes.func.isRequired,
  showValidation: PropTypes.bool.isRequired,
  values: PropTypes.shape({
    enableKnowledge: PropTypes.bool,
    knowledgeNotes: PropTypes.string,
    primaryDataSource: PropTypes.string,
  }).isRequired,
};
