import { trace } from '@opentelemetry/api';
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  createVault,
  precheckMarketplaceAgent,
  precheckMarketplaceFlow,
  updateVault,
} from '@/services/apiService';

export const PRECHECK_STATES = {
  IDLE: 'idle',
  PRECHECK_LOADING: 'precheck_loading',
  PRECHECK_BLOCKED: 'precheck_blocked',
  PRECHECK_FAILED: 'precheck_failed',
  PRECHECK_PASSED: 'precheck_passed',
  VARIABLE_SAVE_IN_PROGRESS: 'variable_save_in_progress',
  VARIABLE_SAVE_PARTIAL_ERROR: 'variable_save_partial_error',
  RERUN_LOADING: 'rerun_loading',
};

const VARIABLE_CHECK_CODES = new Set([
  'missing_variable',
  'inaccessible_variable',
  'optional_variable',
]);

const tracer = trace.getTracer('marketplace-precheck');

function trackPrecheckEvent(name, action, attributes = {}) {
  const span = tracer.startSpan('marketplace.precheck');
  span.addEvent(name, {
    action: String(action || ''),
    ...attributes,
  });
  span.end();
}

function resolvePrecheckError(error) {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    'Unable to run precheck right now. Please try again.'
  );
}

function resolveSaveError(error) {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    'Failed to save variable.'
  );
}

function toResult(response) {
  return response?.data || response || null;
}

function getNextPrecheckState(result) {
  if (!result) {
    return PRECHECK_STATES.PRECHECK_FAILED;
  }

  if (result.overall_status === 'blocked') {
    return PRECHECK_STATES.PRECHECK_BLOCKED;
  }

  if (result.overall_status === 'passed') {
    return PRECHECK_STATES.PRECHECK_PASSED;
  }

  return PRECHECK_STATES.PRECHECK_FAILED;
}

export function useMarketplacePrecheck({ open, assetId, action, message, assetType = 'agent' }) {
  const [uiState, setUiState] = useState(PRECHECK_STATES.IDLE);
  const [precheckResult, setPrecheckResult] = useState(null);
  const [precheckError, setPrecheckError] = useState('');
  const [variableValues, setVariableValues] = useState({});
  const [variableRowStatus, setVariableRowStatus] = useState({});

  const checks = useMemo(
    () => (Array.isArray(precheckResult?.checks) ? precheckResult.checks : []),
    [precheckResult]
  );

  const blockedChecks = useMemo(
    () => checks.filter((check) => String(check?.status || '').toLowerCase() === 'blocked'),
    [checks]
  );

  const failedChecks = useMemo(
    () => checks.filter((check) => String(check?.status || '').toLowerCase() === 'failed'),
    [checks]
  );

  const variableChecks = useMemo(
    () =>
      checks.filter((check) => VARIABLE_CHECK_CODES.has(String(check?.code || '').toLowerCase())),
    [checks]
  );

  const toolCapabilityChecks = useMemo(
    () =>
      failedChecks.filter(
        (check) => String(check?.code || '').toLowerCase() === 'tool_capability_missing'
      ),
    [failedChecks]
  );

  const updateVariableValue = useCallback((variableKey, value) => {
    setVariableValues((current) => ({
      ...current,
      [variableKey]: value,
    }));

    setVariableRowStatus((current) => ({
      ...current,
      [variableKey]: {
        status: 'idle',
        message: '',
      },
    }));
  }, []);

  const runPrecheck = useCallback(
    async ({ isRerun = false } = {}) => {
      if (!assetId || !action) {
        return;
      }

      const nextState = isRerun ? PRECHECK_STATES.RERUN_LOADING : PRECHECK_STATES.PRECHECK_LOADING;
      setUiState(nextState);
      setPrecheckError('');

      if (isRerun) {
        trackPrecheckEvent('marketplace_precheck_rerun_clicked', action);
      }

      trackPrecheckEvent('marketplace_precheck_api_called', action, {
        asset_id: String(assetId),
      });

      try {
        const precheckRequest =
          String(assetType || '').toLowerCase() === 'flow'
            ? precheckMarketplaceFlow
            : precheckMarketplaceAgent;

        const response = await precheckRequest(assetId, {
          action,
          ...(typeof message === 'string' && message.trim() ? { message: message.trim() } : {}),
        });

        const result = toResult(response);
        setPrecheckResult(result);

        const resolvedState = getNextPrecheckState(result);
        setUiState(resolvedState);

        trackPrecheckEvent('marketplace_precheck_result_received', action, {
          asset_id: String(assetId),
          overall_status: String(result?.overall_status || ''),
          can_fork: Boolean(result?.can_fork),
          can_execute: Boolean(result?.can_execute),
        });

        if (resolvedState === PRECHECK_STATES.PRECHECK_BLOCKED) {
          trackPrecheckEvent('marketplace_precheck_blocked_shown', action, {
            asset_id: String(assetId),
          });
        }
      } catch (error) {
        setPrecheckError(resolvePrecheckError(error));
        setUiState(PRECHECK_STATES.PRECHECK_FAILED);
      }
    },
    [action, assetId, assetType, message]
  );

  const saveVariables = useCallback(
    async (targetVariableKey) => {
      if (!assetId || !action || variableChecks.length === 0) {
        return;
      }

      const targetChecks =
        typeof targetVariableKey === 'string' && targetVariableKey.trim()
          ? variableChecks.filter(
              (check) => String(check?.metadata?.variable_key || '').trim() === targetVariableKey
            )
          : variableChecks;

      if (targetChecks.length === 0) {
        return;
      }

      trackPrecheckEvent('marketplace_precheck_variable_save_clicked', action, {
        asset_id: String(assetId),
        total: targetChecks.length,
      });

      const statusDraft = {};
      let hasValidationError = false;

      targetChecks.forEach((check) => {
        const variableKey = String(check?.metadata?.variable_key || '').trim();
        const value = String(variableValues[variableKey] || '').trim();
        const isOptional = String(check?.code || '').toLowerCase() === 'optional_variable';

        if (!variableKey) {
          return;
        }

        if (!value && !isOptional) {
          statusDraft[variableKey] = {
            status: 'error',
            message: 'Value is required.',
          };
          hasValidationError = true;
        }
      });

      if (hasValidationError) {
        setVariableRowStatus((current) => ({
          ...current,
          ...statusDraft,
        }));
        setUiState(PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR);
        trackPrecheckEvent('marketplace_precheck_variable_save_failure', action, {
          asset_id: String(assetId),
          reason: 'validation_error',
        });
        return;
      }

      setUiState(PRECHECK_STATES.VARIABLE_SAVE_IN_PROGRESS);

      const nextStatuses = {};
      let failedCount = 0;

      for (const check of targetChecks) {
        const variableKey = String(check?.metadata?.variable_key || '').trim();
        const description = String(check?.metadata?.description || '').trim();
        const value = String(variableValues[variableKey] || '').trim();
        const isOptional = String(check?.code || '').toLowerCase() === 'optional_variable';

        if (!variableKey) {
          continue;
        }

        // Skip optional variables where the user left the value empty
        if (isOptional && !value) {
          continue;
        }

        try {
          await createVault({
            key: variableKey,
            value,
            category: 'agent',
            description,
            metadata: {
              source: 'marketplace_precheck',
              asset_id: String(assetId),
            },
          });

          nextStatuses[variableKey] = {
            status: 'success',
            message: 'Saved.',
          };
        } catch (createError) {
          const statusCode = createError?.response?.status;

          if (statusCode === 409) {
            try {
              await updateVault(variableKey, {
                key: variableKey,
                value,
                description,
                metadata: {
                  source: 'marketplace_precheck',
                  asset_id: String(assetId),
                },
              });

              nextStatuses[variableKey] = {
                status: 'success',
                message: 'Updated.',
              };
              continue;
            } catch (updateError) {
              nextStatuses[variableKey] = {
                status: 'error',
                message: resolveSaveError(updateError),
              };
              failedCount += 1;
              continue;
            }
          }

          nextStatuses[variableKey] = {
            status: 'error',
            message: resolveSaveError(createError),
          };
          failedCount += 1;
        }
      }

      setVariableRowStatus((current) => ({
        ...current,
        ...nextStatuses,
      }));

      if (failedCount > 0) {
        setUiState(PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR);
        trackPrecheckEvent('marketplace_precheck_variable_save_failure', action, {
          asset_id: String(assetId),
          failed_count: failedCount,
        });
        return;
      }

      setUiState(PRECHECK_STATES.PRECHECK_FAILED);
      trackPrecheckEvent('marketplace_precheck_variable_save_success', action, {
        asset_id: String(assetId),
        total: targetChecks.length,
      });
    },
    [action, assetId, variableChecks, variableValues]
  );

  const canContinue = useMemo(() => {
    if (!precheckResult) {
      return false;
    }

    if (
      uiState === PRECHECK_STATES.PRECHECK_LOADING ||
      uiState === PRECHECK_STATES.RERUN_LOADING ||
      uiState === PRECHECK_STATES.VARIABLE_SAVE_IN_PROGRESS
    ) {
      return false;
    }

    if (precheckError) {
      return false;
    }

    const status = String(precheckResult?.overall_status || '').toLowerCase();

    if (action === 'fork') {
      if (status === 'blocked' || precheckResult?.can_fork === false) {
        return false;
      }

      return status === 'passed' || status === 'failed';
    }

    if (status !== 'passed') {
      return false;
    }

    return precheckResult?.can_execute !== false;
  }, [action, precheckError, precheckResult, uiState]);

  const showSaveVariables = variableChecks.length > 0;

  const markContinueClicked = useCallback(() => {
    trackPrecheckEvent('marketplace_precheck_continue_clicked', action, {
      asset_id: String(assetId || ''),
      overall_status: String(precheckResult?.overall_status || ''),
    });
  }, [action, assetId, precheckResult?.overall_status]);

  useEffect(() => {
    if (!open || !assetId || !action) {
      return;
    }

    trackPrecheckEvent('marketplace_precheck_modal_opened', action, {
      asset_id: String(assetId),
    });
    runPrecheck({ isRerun: false });
  }, [action, assetId, open, runPrecheck]);

  useEffect(() => {
    if (!open) {
      setUiState(PRECHECK_STATES.IDLE);
      setPrecheckResult(null);
      setPrecheckError('');
      setVariableRowStatus({});
    }
  }, [open]);

  return {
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
    rerunPrecheck: () => runPrecheck({ isRerun: true }),
    markContinueClicked,
  };
}
