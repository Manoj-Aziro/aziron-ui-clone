import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  Loader2,
  Plus,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useMarketplacePrecheck, PRECHECK_STATES } from '@/hooks/useMarketplacePrecheck';
import { cn } from '@/lib/utils';

function SummaryPill({ label, value, tone = 'default' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium',
        tone === 'success' && 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700',
        tone === 'warning' && 'border-amber-500/30 bg-amber-500/10 text-amber-700',
        tone === 'danger' && 'border-destructive/30 bg-destructive/10 text-destructive',
        tone === 'default' && 'border-border bg-muted/50 text-muted-foreground'
      )}
    >
      {label}: {value}
    </span>
  );
}

SummaryPill.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  tone: PropTypes.oneOf(['default', 'success', 'warning', 'danger']),
};

function CheckList({ items, tone = 'danger' }) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  return (
    <ul className="space-y-2" role="list">
      {items.map((check, index) => (
        <li
          key={`${check?.id || check?.code || 'check'}-${index}`}
          className={cn(
            'rounded-lg border px-3 py-2',
            tone === 'danger' && 'border-destructive/30 bg-destructive/5',
            tone === 'warning' && 'border-amber-500/30 bg-amber-500/5'
          )}
        >
          <p className="text-sm font-medium text-foreground">
            {check?.title || check?.code || 'Check'}
          </p>
          {check?.message ? (
            <p className="mt-1 text-xs text-muted-foreground">{check.message}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

CheckList.propTypes = {
  items: PropTypes.arrayOf(PropTypes.object),
  tone: PropTypes.oneOf(['danger', 'warning']),
};

export function MarketplacePrecheckModal({
  open,
  action,
  asset,
  executeMessage,
  onClose,
  onContinue,
}) {
  const { t } = useTranslation('marketplace');
  const autoContinuedRef = useRef(false);
  const [expandedVariableKeys, setExpandedVariableKeys] = useState({});

  const {
    uiState,
    precheckResult,
    precheckError,
    blockedChecks,
    failedChecks,
    variableChecks,
    toolCapabilityChecks,
    variableValues,
    variableRowStatus,
    canContinue,
    showSaveVariables,
    updateVariableValue,
    saveVariables,
    rerunPrecheck,
    markContinueClicked,
  } = useMarketplacePrecheck({
    open,
    assetId: asset?.id,
    assetType: asset?.type,
    action,
    message: executeMessage,
  });

  const isLoading =
    uiState === PRECHECK_STATES.PRECHECK_LOADING || uiState === PRECHECK_STATES.RERUN_LOADING;
  const isSavingVariables = uiState === PRECHECK_STATES.VARIABLE_SAVE_IN_PROGRESS;
  const hasPartialSaveError = uiState === PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR;

  const title = action === 'execute' ? t('precheck.titleExecute') : t('precheck.titleFork');

  const summary = precheckResult?.summary || {};

  const hasFailedChecks = failedChecks.length > 0;

  const forkWarningNote =
    action === 'fork' &&
    String(precheckResult?.overall_status || '').toLowerCase() === 'failed' &&
    precheckResult?.can_fork !== false;

  const canSaveVariables = useMemo(
    () => showSaveVariables && !isLoading && !isSavingVariables,
    [isLoading, isSavingVariables, showSaveVariables]
  );

  useEffect(() => {
    if (!open) {
      autoContinuedRef.current = false;
      setExpandedVariableKeys({});
      return;
    }

    const canAutoContinueExecute =
      action === 'execute' &&
      canContinue &&
      !isLoading &&
      !precheckError &&
      variableChecks.length === 0 &&
      String(precheckResult?.overall_status || '').toLowerCase() === 'passed';

    if (!canAutoContinueExecute || autoContinuedRef.current) {
      return;
    }

    autoContinuedRef.current = true;
    markContinueClicked();
    onContinue();
  }, [
    action,
    canContinue,
    isLoading,
    markContinueClicked,
    onContinue,
    open,
    precheckError,
    precheckResult?.overall_status,
  ]);

  useEffect(() => {
    if (!open || variableChecks.length === 0) {
      return;
    }

    setExpandedVariableKeys((current) => {
      const next = {};

      variableChecks.forEach((check) => {
        const variableKey = String(check?.metadata?.variable_key || '').trim();
        if (!variableKey) {
          return;
        }

        const hasValue = Boolean(String(variableValues[variableKey] || '').trim());
        const hasRowMessage = Boolean(variableRowStatus[variableKey]?.message);

        if (current[variableKey] || hasValue || hasRowMessage) {
          next[variableKey] = true;
        }
      });

      return next;
    });
  }, [open, variableChecks, variableRowStatus, variableValues]);

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="flex max-h-[min(90vh,760px)] w-[calc(100%-2rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="space-y-3 border-b border-border px-6 py-5 text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {t('precheck.description', {
              assetName: asset?.name || t('card.untitledAgent'),
            })}
          </DialogDescription>

          {precheckResult ? (
            <div className="flex flex-wrap gap-2 pt-1">
              <SummaryPill
                label={t('precheck.summary.status')}
                value={String(precheckResult?.overall_status || '-').toUpperCase()}
                tone={
                  precheckResult?.overall_status === 'passed'
                    ? 'success'
                    : precheckResult?.overall_status === 'blocked'
                      ? 'danger'
                      : 'warning'
                }
              />
              <SummaryPill
                label={t('precheck.summary.passed')}
                value={summary?.passed || 0}
                tone="success"
              />
              <SummaryPill
                label={t('precheck.summary.failed')}
                value={summary?.failed || 0}
                tone="warning"
              />
              <SummaryPill
                label={t('precheck.summary.blocked')}
                value={summary?.blocked || 0}
                tone="danger"
              />
            </div>
          ) : null}
        </DialogHeader>

        <div
          className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4"
          role="status"
          aria-live="polite"
        >
          {isLoading ? (
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
                {t('precheck.running')}
              </div>
              <div className="mt-3 space-y-2">
                <div className="h-2 animate-pulse rounded bg-muted" />
                <div className="h-2 w-5/6 animate-pulse rounded bg-muted" />
                <div className="h-2 w-2/3 animate-pulse rounded bg-muted" />
              </div>
            </div>
          ) : null}

          {!isLoading && precheckError ? (
            <div
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700"
              role="alert"
            >
              <div className="flex items-start gap-2">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{precheckError}</span>
              </div>
            </div>
          ) : null}

          {!isLoading && blockedChecks.length > 0 ? (
            <section className="space-y-2" aria-label={t('precheck.blockedSection')}>
              <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
                <AlertTriangle className="size-4" aria-hidden />
                {t('precheck.blockedHeading')}
              </div>
              <CheckList items={blockedChecks} tone="danger" />
            </section>
          ) : null}

          {!isLoading && hasFailedChecks ? (
            <section className="space-y-3" aria-label={t('precheck.failedSection')}>
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <CircleAlert className="size-4 text-amber-600" aria-hidden />
                {t('precheck.fixRequiredHeading')}
              </div>

              <CheckList
                items={failedChecks.filter(
                  (check) =>
                    String(check?.code || '').toLowerCase() !== 'missing_variable' &&
                    String(check?.code || '').toLowerCase() !== 'inaccessible_variable' &&
                    String(check?.code || '').toLowerCase() !== 'optional_variable' &&
                    String(check?.code || '').toLowerCase() !== 'tool_capability_missing'
                )}
                tone="warning"
              />

              {toolCapabilityChecks.length > 0 ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
                  <div className="flex items-start gap-2">
                    <Wrench className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {t('precheck.toolCapability.heading')}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t('precheck.toolCapability.description')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3">
                    <CheckList items={toolCapabilityChecks} tone="warning" />
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {!isLoading && variableChecks.length > 0 ? (
            <section className="space-y-3" aria-label={t('precheck.variables.section')}>
              <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {t('precheck.variables.heading')}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('precheck.variables.description')}
                  </p>
                </div>

                <div className="space-y-3">
                  {variableChecks.map((check, index) => {
                    const variableKey = String(check?.metadata?.variable_key || '').trim();
                    if (!variableKey) {
                      return null;
                    }

                    const isOptional =
                      String(check?.code || '').toLowerCase() === 'optional_variable';
                    const fieldId = `precheck-variable-${variableKey}-${index}`;
                    const rowStatus = variableRowStatus[variableKey];
                    const isSensitive = Boolean(check?.metadata?.sensitive);
                    const isExpanded = Boolean(expandedVariableKeys[variableKey]);

                    return (
                      <div
                        key={fieldId}
                        className="space-y-1.5 rounded-lg border border-border bg-background px-3 py-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor={fieldId}
                              className="text-sm font-medium text-foreground"
                            >
                              {variableKey}
                            </label>
                            {isOptional ? (
                              <span className="rounded-full border border-blue-400/60 bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium leading-none text-blue-400">
                                {t('precheck.variables.optional', 'Optional')}
                              </span>
                            ) : null}
                          </div>

                          {!isExpanded ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 px-2 text-xs"
                              onClick={() =>
                                setExpandedVariableKeys((current) => ({
                                  ...current,
                                  [variableKey]: true,
                                }))
                              }
                              aria-label={t('precheck.variables.addAria', { variableKey })}
                            >
                              <Plus className="size-3" aria-hidden />
                              {t('precheck.variables.add')}
                            </Button>
                          ) : null}
                        </div>

                        {isExpanded ? (
                          <div className="flex items-center gap-2">
                            <Input
                              id={fieldId}
                              type={isSensitive ? 'password' : 'text'}
                              value={variableValues[variableKey] || ''}
                              onChange={(event) =>
                                updateVariableValue(variableKey, event.target.value)
                              }
                              placeholder={t('precheck.variables.placeholder')}
                              aria-invalid={rowStatus?.status === 'error' ? 'true' : 'false'}
                              className="flex-1"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-9"
                              onClick={() => saveVariables(variableKey)}
                              disabled={
                                !canSaveVariables ||
                                (isOptional && !variableValues[variableKey]?.trim())
                              }
                            >
                              {isSavingVariables ? (
                                <>
                                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                                  {t('precheck.variables.saving')}
                                </>
                              ) : (
                                t('precheck.variables.save')
                              )}
                            </Button>
                          </div>
                        ) : null}

                        {check?.metadata?.description ? (
                          <p className="text-xs text-muted-foreground">
                            {check.metadata.description}
                          </p>
                        ) : null}
                        {isOptional && !isExpanded ? (
                          <p className="text-xs text-muted-foreground">
                            {check.message ||
                              t(
                                'precheck.variables.optionalHint',
                                "You can continue using the agent owner's variable."
                              )}
                          </p>
                        ) : null}
                        {rowStatus?.message ? (
                          <p
                            className={cn(
                              'text-xs',
                              rowStatus.status === 'error' ? 'text-destructive' : 'text-emerald-700'
                            )}
                          >
                            {rowStatus.message}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {hasPartialSaveError ? (
                  <p className="text-xs text-destructive">{t('precheck.variables.partialError')}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t('precheck.variables.rerunHint')}
                  </p>
                )}
              </div>
            </section>
          ) : null}

          {!isLoading && precheckResult?.overall_status === 'passed' ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {t('precheck.passedHeading')}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('precheck.passedDescription')}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {!isLoading && forkWarningNote ? (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
              {t('precheck.forkWarning')}
            </p>
          ) : null}
        </div>

        <DialogFooter className="border-t border-border bg-muted/20 px-6 py-4 sm:justify-between">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSavingVariables}>
            {t('precheck.footer.close')}
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={rerunPrecheck}
              disabled={isLoading || isSavingVariables || !asset?.id}
            >
              <RefreshCw className={cn('size-4', isLoading && 'animate-spin')} aria-hidden />
              {t('precheck.footer.rerun')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!canContinue) {
                  return;
                }
                markContinueClicked();
                onContinue();
              }}
              disabled={!canContinue}
              aria-disabled={!canContinue}
            >
              {t('precheck.footer.continue')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

MarketplacePrecheckModal.propTypes = {
  open: PropTypes.bool,
  action: PropTypes.oneOf(['fork', 'execute']),
  asset: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    name: PropTypes.string,
    type: PropTypes.oneOf(['agent', 'flow']),
  }),
  executeMessage: PropTypes.string,
  onClose: PropTypes.func.isRequired,
  onContinue: PropTypes.func.isRequired,
};
