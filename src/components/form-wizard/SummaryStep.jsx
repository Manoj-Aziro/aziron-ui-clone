import PropTypes from 'prop-types';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { LaunchChecklistStep } from './LaunchChecklistStep';

const DATA_SOURCE_LABELS = {
  none: 'Not specified',
  'knowledge-base': 'Knowledge Base',
  crm: 'CRM Records',
  'product-catalog': 'Product Catalog',
  documents: 'Document Workspace',
  custom: 'Custom API feed',
};

const FALLBACK_TEXT = 'Not provided';

const SummaryField = ({ label, value, preserveFormatting = false, fallback }) => {
  const displayValue = formatDetailValue(value, fallback);

  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          'text-sm leading-relaxed text-foreground',
          preserveFormatting && 'whitespace-pre-line'
        )}
      >
        {displayValue}
      </p>
    </div>
  );
};

SummaryField.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.any,
  preserveFormatting: PropTypes.bool,
  fallback: PropTypes.string,
};

const SummaryCard = ({ title, children, className }) => {
  return (
    <Card className={cn('border-border/60 bg-card/70 shadow-sm backdrop-blur', className)}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold text-primary">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
};

SummaryCard.propTypes = {
  title: PropTypes.string.isRequired,
  children: PropTypes.node,
  className: PropTypes.string,
};

function formatDetailValue(value, fallback = FALLBACK_TEXT) {
  if (typeof value === 'boolean') {
    return value ? 'Enabled' : 'Disabled';
  }

  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : fallback;
  }

  if (value === null || value === undefined) {
    return fallback;
  }

  const valueAsString =
    typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value ?? '').trim();

  return valueAsString.length > 0 ? valueAsString : fallback;
}

function humanizeKey(value = '') {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

function formatModel(provider = '', model = '') {
  if (provider && model) {
    return `${provider} • ${model}`;
  }
  return provider || model || '';
}

function getVectorCollectionsSummary(vectorState = {}) {
  if (!vectorState.vectorDbIds || vectorState.vectorDbIds.length === 0) {
    return 'No database connected';
  }

  if (vectorState.collectionIds?.length) {
    const count = vectorState.collectionIds.length;
    return `${count} ${count === 1 ? 'collection' : 'collections'} selected`;
  }

  if (vectorState.databaseHasCollections) {
    return 'Collections available but none selected';
  }

  return 'Database has no collections';
}

export function SummaryStep({
  values = {},
  errors = {},
  showValidation = false,
  onFieldChange,
  wizardState = {},
}) {
  const agentDetails = wizardState['agent-details'] || {};
  const vectorState = wizardState.vector || {};
  const toolsState = wizardState.tools || {};
  const categoryConfigurations = toolsState.categoryConfigurations || {};
  const toolEntries = Object.entries(categoryConfigurations);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-lg font-semibold text-foreground">Review configuration</p>
        <p className="text-sm text-muted-foreground">
          Confirm every section looks right before launching this agent.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SummaryCard title="Agent Details">
          <SummaryField
            label="Agent Name"
            value={agentDetails.name}
            fallback="Add a name in Agent Details."
          />
          <SummaryField
            label="Description"
            value={agentDetails.description}
            preserveFormatting
            fallback="No description yet."
          />
          <SummaryField
            label="Model"
            value={formatModel(agentDetails.llmProvider, agentDetails.llmModel)}
            fallback="LLM not configured."
          />
          <SummaryField
            label="System Instructions"
            value={agentDetails.systemPrompt}
            preserveFormatting
            fallback="System prompt missing."
          />
        </SummaryCard>

        <SummaryCard title="Knowledge & Vectors">
          <SummaryField
            label="Knowledge Access"
            value={
              agentDetails.name
                ? vectorState.enableKnowledge
                : 'Enable knowledge in the vector step to ground responses.'
            }
            fallback="Not configured"
          />
          <SummaryField
            label="Primary Data Source"
            value={DATA_SOURCE_LABELS[vectorState.primaryDataSource] || FALLBACK_TEXT}
          />
          <SummaryField
            label="Vector Database"
            value={
              vectorState.vectorDbIds && vectorState.vectorDbIds.length > 0
                ? `${vectorState.vectorDbIds.length} ${vectorState.vectorDbIds.length === 1 ? 'database' : 'databases'} connected`
                : 'No database connected'
            }
          />
          <SummaryField label="Collections" value={getVectorCollectionsSummary(vectorState)} />
          <SummaryField
            label="Knowledge Notes"
            value={vectorState.knowledgeNotes}
            preserveFormatting
            fallback="No guardrails captured."
          />
        </SummaryCard>

        <SummaryCard title="Tool Configurations" className="lg:col-span-2">
          {toolEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No tool categories configured. Add tools to unlock agent actions.
            </p>
          ) : (
            <div className="space-y-4">
              {toolEntries.map(([categoryName, entry]) => (
                <div
                  key={categoryName}
                  className="rounded-lg border border-border/60 bg-muted/10 p-4 text-sm shadow-inner"
                >
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <p className="font-semibold text-foreground">
                      {entry.categoryLabel || humanizeKey(categoryName)}
                    </p>
                    <span className="text-xs text-muted-foreground">
                      {entry.selectedToolIds?.length || 0}{' '}
                      {(entry.selectedToolIds?.length || 0) === 1 ? 'tool enabled' : 'tools enabled'}
                    </span>
                  </div>
                  {entry.selectedToolIds?.length ? (
                    <div className="mt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Selected tools
                      </p>
                      <p className="text-sm text-foreground">
                        {entry.selectedToolIds.map((id) => humanizeKey(id)).join(', ')}
                      </p>
                    </div>
                  ) : null}
                  {entry.configValues && Object.keys(entry.configValues).length > 0 ? (
                    <dl className="mt-3 grid gap-3 md:grid-cols-2">
                      {Object.entries(entry.configValues).map(([fieldName, fieldValue]) => (
                        <div key={fieldName} className="space-y-1">
                          <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {humanizeKey(fieldName)}
                          </dt>
                          <dd className="text-sm text-foreground whitespace-pre-line">
                            {formatDetailValue(fieldValue)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="mt-3 text-sm text-muted-foreground">
                      No configuration details provided.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </SummaryCard>
      </div>
    </div>
  );
}

SummaryStep.propTypes = {
  values: PropTypes.object,
  errors: PropTypes.object,
  showValidation: PropTypes.bool,
  onFieldChange: PropTypes.func,
  wizardState: PropTypes.object,
};
