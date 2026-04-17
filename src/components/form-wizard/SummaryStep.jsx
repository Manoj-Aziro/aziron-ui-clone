import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const SummaryField = ({ label, value, preserveFormatting = false, fallback }) => {
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          'text-sm leading-relaxed text-foreground',
          preserveFormatting && 'whitespace-pre-line'
        )}
      >
        {value || fallback}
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

const getVectorCollectionsSummary = (vectorState = {}, t) => {
  if (!vectorState.vectorDbIds || vectorState.vectorDbIds.length === 0) {
    return t('fallbackNoDatabase');
  }

  if (vectorState.collectionIds?.length) {
    const count = vectorState.collectionIds.length;
    return count === 1
      ? t('fallbackCollectionsSelected', { count })
      : t('fallbackCollectionsSelectedPlural', { count });
  }

  if (vectorState.databaseHasCollections) {
    return t('fallbackCollectionsAvailable');
  }

  return t('fallbackNoCollections');
};

const formatDetailValue = (value, fallback, t) => {
  if (typeof value === 'boolean') {
    return value ? t('booleanEnabled') : t('booleanDisabled');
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
};

export function SummaryStep({ wizardState = {} }) {
  const { t } = useTranslation('agent-wizard-summary');

  const DATA_SOURCE_LABELS = {
    none: t('dataSourceNone'),
    'knowledge-base': t('dataSourceKnowledgeBase'),
    crm: t('dataSourceCrm'),
    'product-catalog': t('dataSourceProductCatalog'),
    documents: t('dataSourceDocuments'),
    custom: t('dataSourceCustom'),
  };

  const agentDetails = wizardState['agent-details'] || {};
  const vectorState = wizardState.vector || {};
  const toolsState = wizardState.tools || {};
  const categoryConfigurations = toolsState.categoryConfigurations || {};
  const toolEntries = Object.entries(categoryConfigurations);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-lg font-semibold text-foreground">{t('reviewConfiguration')}</p>
        <p className="text-sm text-muted-foreground">{t('confirmSection')}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SummaryCard
          title={t('cardAgentDetailsTitle')}
          className="max-h-[calc(100vh-56vh)] overflow-y-auto"
        >
          <SummaryField
            label={t('cardAgentName')}
            value={agentDetails.name}
            fallback={t('fallbackAddName')}
          />
          <SummaryField
            label={t('cardDescription')}
            value={agentDetails.description}
            preserveFormatting
            fallback={t('fallbackNoDescription')}
          />
          <SummaryField
            label={t('cardModel')}
            value={formatModel(agentDetails.llmProvider, agentDetails.llmModel)}
            fallback={t('fallbackLlmNotConfigured')}
          />
          <SummaryField
            label={t('cardSystemInstructions')}
            value={agentDetails.systemPrompt}
            preserveFormatting
            fallback={t('fallbackSystemPromptMissing')}
          />
        </SummaryCard>

        <SummaryCard
          title={t('cardKnowledgeTitle')}
          className="max-h-[calc(100vh-56vh)] overflow-y-auto"
        >
          <SummaryField
            label={t('cardKnowledgeAccess')}
            value={
              agentDetails.name
                ? formatDetailValue(vectorState.enableKnowledge, t('fallbackNotConfigured'), t)
                : t('fallbackEnableKnowledge')
            }
            fallback={t('fallbackNotConfigured')}
          />
          <SummaryField
            label={t('cardPrimaryDataSource')}
            value={DATA_SOURCE_LABELS[vectorState.primaryDataSource] || t('fallbackNotProvided')}
          />
          <SummaryField
            label={t('cardVectorDatabase')}
            value={
              vectorState.vectorDbIds && vectorState.vectorDbIds.length > 0
                ? vectorState.vectorDbIds.length === 1
                  ? t('fallbackDatabaseConnected', { count: vectorState.vectorDbIds.length })
                  : t('fallbackDatabaseConnectedPlural', { count: vectorState.vectorDbIds.length })
                : t('fallbackNoDatabaseConnected')
            }
          />
          <SummaryField
            label={t('cardCollections')}
            value={getVectorCollectionsSummary(vectorState, t)}
          />
          <SummaryField
            label={t('cardKnowledgeNotes')}
            value={vectorState.knowledgeNotes}
            preserveFormatting
            fallback={t('fallbackNoGuardrails')}
          />
        </SummaryCard>

        <SummaryCard
          title={t('cardToolsTitle')}
          className="lg:col-span-2 max-h-[calc(100vh-56vh)] overflow-y-auto"
        >
          {toolEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('cardToolsNoTools')}</p>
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
                      {(entry.selectedToolIds?.length || 0) === 1
                        ? t('cardToolEnabled')
                        : t('cardToolsEnabled')}
                    </span>
                  </div>
                  {entry.selectedToolIds?.length ? (
                    <div className="mt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t('cardSelectedTools')}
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
                            {formatDetailValue(fieldValue, t('fallbackNotProvided'), t)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="mt-3 text-sm text-muted-foreground">{t('cardNoConfiguration')}</p>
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
  wizardState: PropTypes.object,
};
