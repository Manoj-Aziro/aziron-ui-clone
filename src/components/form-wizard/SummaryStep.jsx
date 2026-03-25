import PropTypes from 'prop-types';

import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { Label } from '../ui/label';
import { Database, PencilLine } from 'lucide-react';
import { Button } from '../ui/button';
import { AgentIcon } from '@/components/agent-icon';
import { getAgentAvatar } from '@/utils/agent-assets';

const FALLBACK_TEXT = 'Not provided';

const SummaryField = ({ label, value, preserveFormatting = false, fallback }) => {
  const displayValue = formatDetailValue(value, fallback);

  return (
    <div className="space-y-1">
      <p className="text-sm tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          'text-base leading-relaxed text-foreground',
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

const SummaryCard = ({ title, children, className, onEdit }) => {
  return (
    <Card
      className={cn(
        'flex flex-col h-full border-border/60 bg-card/70 shadow-sm backdrop-blur',
        className
      )}
    >
      {/* Header (fixed) */}
      <CardHeader className="py-3 shrink-0 border-b">
        <CardTitle className="text-lg font-semibold text-card-foreground">{title}</CardTitle>
      </CardHeader>

      {/* Scrollable content */}
      <CardContent className="flex-1 overflow-y-auto space-y-4 pt-4">{children}</CardContent>

      {/* Footer (fixed at bottom) */}
      <CardFooter className="shrink-0 border-t p-2">
        {onEdit ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="font-medium text-foreground"
            onClick={onEdit}
          >
            <PencilLine className="mr-2" />
            Edit Details
          </Button>
        ) : null}
      </CardFooter>
    </Card>
  );
};

SummaryCard.propTypes = {
  title: PropTypes.string.isRequired,
  children: PropTypes.node,
  className: PropTypes.string,
  onEdit: PropTypes.func,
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

export function SummaryStep({ wizardState = {}, onEditStep }) {
  const agentDetails = wizardState['agent-details'] || {};
  const vectorState = wizardState.vector || {};
  const toolsState = wizardState.tools || {};
  const categoryConfigurations = toolsState.categoryConfigurations || {};
  const toolEntries = Object.entries(categoryConfigurations);
  console.log(wizardState)
  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <Label className="text-lg font-bold">Review & Create Agent</Label>

        <p className="text-sm text-muted-foreground">
          Confirm configuration before deploying this agent.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SummaryCard
          title={agentDetails.name}
          className="max-h-[calc(100vh-30vh)] overflow-y-auto"
          onEdit={() => onEditStep?.('agent-details')}
        >
          <AgentIcon avatar={getAgentAvatar('')} className="w-16 h-16" />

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
            label="Core Behaviour Summary"
            value={agentDetails.systemPrompt}
            preserveFormatting
            fallback="System prompt missing."
          />
        </SummaryCard>

        <div className="flex flex-col gap-4">
          <SummaryCard
            title="Knowledge & Retrieval"
            className="max-h-[calc(100vh-56vh)] overflow-y-auto"
            onEdit={() => onEditStep?.('vector')}
          >
            {vectorState?.vectorDb?.length ? (
              vectorState?.vectorDb?.map((data) => {
                return (
                  <div className="border border-border p-2 rounded-lg flex gap-2" key={data.id}>
                    <div className="self-center">
                      <Database className="h-9 w-9" />
                    </div>
                    <div>
                      <p className="text-foreground">{data.name}</p>
                      <p className="text-muted-foreground">{data.collections.length} Files</p>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-muted-foreground">
                No Database configured. Enable knowledge in the vector step to ground responses.
              </p>
            )}
          </SummaryCard>

          <SummaryCard
            title="Tools & Capabilities"
            className="lg:col-span-2 max-h-[calc(100vh-56vh)] overflow-y-auto"
            onEdit={() => onEditStep?.('tools')}
          >
            {toolEntries?.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No tool categories configured. Add tools to unlock agent actions.
              </p>
            ) : (
              <div className="space-y-4">
                {toolEntries.map(([categoryName, entry]) => (
                  <div
                    key={categoryName}
                    className="rounded-lg border border-border p-2"
                  >
                    <div className="flex flex-col gap-2s">
                      <p className="text-foreground">
                        {entry.categoryLabel || humanizeKey(categoryName)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {entry.selectedToolIds?.length || 0}{' '}
                        {(entry.selectedToolIds?.length || 0) === 1
                          ? 'tool enabled'
                          : 'tools enabled'}
                      </p>
                    </div>

                    
                  </div>
                ))}
              </div>
            )}
          </SummaryCard>
        </div>
      </div>
    </div>
  );
}

SummaryStep.propTypes = {
  wizardState: PropTypes.object,
  onEditStep: PropTypes.func,
};
