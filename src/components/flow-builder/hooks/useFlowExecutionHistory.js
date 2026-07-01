import { useState, useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';

import {
  getFlowExecutions,
  getExecutionConversation,
  getExecutionDetail,
  stopExecution as stopExecutionApi,
} from '@/services/apiService';
import { useAppDispatch } from '@/hooks/useRedux';
import { setAgentConversationHistory } from '@/redux/slices/chatSlice';
import { setFlowExecutionSnapshot } from '@/redux/slices/flowExecutionSlice';
import {
  setFlowExecutionsRaw,
  setExecutionHistory as setExecutionHistoryRedux,
} from '@/redux/slices/flowBuilderSlice';
import {
  normalizeFlowExecutionHistory,
  normalizeExecutionConversationPayload,
  normalizeExecutionDetailToFlowSnapshot,
  buildChatMessagesFromExecutionConversation,
  normalizeFlowStatusFromExecution,
} from '../normalizers';

const EXECUTION_POLL_INTERVAL_MS = 5000;

const isExecutionRunning = (statusValue) =>
  normalizeFlowStatusFromExecution(statusValue) === 'running';

const isStaleExecutionHistoryRequest = ({
  append,
  appendRequestId,
  appendRequestIdRef,
  requestId,
  executionHistoryRequestIdRef,
}) => {
  if (append) {
    return appendRequestId !== appendRequestIdRef.current;
  }

  return requestId !== executionHistoryRequestIdRef.current;
};

const updateSelectedExecutionAfterHistoryRefresh = ({
  append,
  setSelectedExecutionId,
  nextExecutionHistory,
}) => {
  if (append) {
    return;
  }

  setSelectedExecutionId((previousExecutionId) => {
    if (!previousExecutionId) {
      return previousExecutionId;
    }

    return nextExecutionHistory.some((execution) => execution.id === previousExecutionId)
      ? previousExecutionId
      : null;
  });
};

const applyExecutionHistoryResponse = ({
  append,
  offset,
  responsePayload,
  setHasMoreExecutions,
  setPaginationOffset,
  setExecutionHistory,
  setSelectedExecutionId,
}) => {
  const nextExecutionHistory = normalizeFlowExecutionHistory(responsePayload);
  const hasMore = Boolean(responsePayload?.has_more ?? false);

  setHasMoreExecutions(hasMore);
  setPaginationOffset(offset);

  if (append && offset > 0) {
    // Deduplicate by id to avoid duplicate rows when new executions
    // arrive between page fetches and shift the offset window.
    setExecutionHistory((prev) => {
      const existingIds = new Set(prev.map((e) => e.id));
      const deduped = nextExecutionHistory.filter((e) => !existingIds.has(e.id));
      return deduped.length > 0 ? [...prev, ...deduped] : prev;
    });
  } else {
    setExecutionHistory(nextExecutionHistory);
  }

  updateSelectedExecutionAfterHistoryRefresh({
    append,
    setSelectedExecutionId,
    nextExecutionHistory,
  });
};

const clearExecutionHistoryLoadingState = ({
  append,
  appendRequestId,
  appendRequestIdRef,
  requestId,
  executionHistoryRequestIdRef,
  setIsLoadingMoreExecutions,
  setIsExecutionHistoryLoading,
}) => {
  // Clear loading flags unconditionally for their own token; a concurrent request of the other
  // type cannot orphan this flag.
  if (append) {
    if (appendRequestId === appendRequestIdRef.current) {
      setIsLoadingMoreExecutions(false);
    }
    return;
  }

  if (requestId === executionHistoryRequestIdRef.current) {
    setIsExecutionHistoryLoading(false);
  }
};

const handleExecutionConversationResult = ({
  includeConversation,
  conversationResult,
  dispatch,
  agentId,
  notifyOnError,
  failureMessages,
}) => {
  if (includeConversation && conversationResult.status === 'fulfilled') {
    const responsePayload = conversationResult.value?.data ?? conversationResult.value;
    const normalizedConversation = normalizeExecutionConversationPayload(responsePayload);
    const chatMessages = buildChatMessagesFromExecutionConversation(
      normalizedConversation.messages
    );
    dispatch(
      setAgentConversationHistory({
        agentId,
        messages: chatMessages,
        conversationId: null,
      })
    );
    return;
  }

  if (!includeConversation) {
    return;
  }

  console.error('Failed to fetch execution conversation:', conversationResult.reason);
  if (notifyOnError) {
    dispatch(
      setAgentConversationHistory({
        agentId,
        messages: [],
        conversationId: null,
      })
    );
    failureMessages.push('Unable to load execution chat.');
  }
};

const mapExecutionDetailResult = ({
  executionDetailResult,
  normalizedExecutionId,
  agentId,
  nodes,
  dispatch,
  notifyOnError,
  failureMessages,
  resetExecutionSnapshot,
  upsertExecutionHistoryEntry,
  onExecutionVariablesLoaded,
}) => {
  if (executionDetailResult.status !== 'fulfilled') {
    console.error('Failed to fetch execution detail:', executionDetailResult.reason);
    if (notifyOnError) {
      resetExecutionSnapshot(agentId);
      failureMessages.push('Unable to load execution details.');
    }
    return 'idle';
  }

  try {
    const responsePayload = executionDetailResult.value?.data ?? executionDetailResult.value;
    const nextFlowStatus = normalizeFlowStatusFromExecution(
      responsePayload?.status ??
        responsePayload?.flow_status ??
        responsePayload?.flowStatus ??
        responsePayload?.state
    );

    const executionVariables =
      responsePayload?.variables || responsePayload?.output?.final_variables || null;
    if (executionVariables && typeof onExecutionVariablesLoaded === 'function') {
      onExecutionVariablesLoaded(executionVariables);
    }

    const executionSnapshot = normalizeExecutionDetailToFlowSnapshot(responsePayload, {
      nodes,
    });
    upsertExecutionHistoryEntry(normalizedExecutionId, responsePayload);

    dispatch(
      setFlowExecutionSnapshot({
        agentId,
        ...executionSnapshot,
      })
    );
    return nextFlowStatus;
  } catch (mappingError) {
    console.error('Failed to map execution detail to flow snapshot:', mappingError);
    if (notifyOnError) {
      resetExecutionSnapshot(agentId);
      failureMessages.push('Unable to load execution details.');
    }
    return 'idle';
  }
};

const notifyExecutionSelectionFailures = ({ notifyOnError, failureMessages }) => {
  if (notifyOnError && failureMessages.length === 1) {
    toast.error(failureMessages[0]);
  } else if (notifyOnError && failureMessages.length > 1) {
    toast.error('Unable to load selected execution.');
  }
};

/**
 * Manages execution history fetching, selection and conversation loading.
 *
 * @param {object} params
 * @param {string|null} params.flowId
 * @param {Array} params.nodes  - current canvas nodes
 * @param {boolean} [params.enabled=true] - when false, defers the initial fetch
 *   until it becomes true (e.g. dock not yet opened). Once a fetch has been
 *   triggered for the current flowId it stays enabled regardless.
 */
export function useFlowExecutionHistory({
  flowId,
  nodes,
  flowExecution,
  enabled = true,
  onExecutionVariablesLoaded,
}) {
  const dispatch = useAppDispatch();

  const [executionHistory, setExecutionHistoryLocal] = useState([]);
  const [isExecutionHistoryLoading, setIsExecutionHistoryLoading] = useState(false);
  const [executionHistoryError, setExecutionHistoryError] = useState(null);
  const [selectedExecutionId, setSelectedExecutionId] = useState(null);
  const [isExecutionConversationLoading, setIsExecutionConversationLoading] = useState(false);
  const [stoppingExecutionId, setStoppingExecutionId] = useState(null);
  const [paginationOffset, setPaginationOffset] = useState(0);
  const [hasMoreExecutions, setHasMoreExecutions] = useState(false);
  const [isLoadingMoreExecutions, setIsLoadingMoreExecutions] = useState(false);
  const paginationLimitRef = useRef(10);
  const isLoadingMoreExecutionsInFlightRef = useRef(false);

  const executionHistoryRequestIdRef = useRef(0);
  const appendRequestIdRef = useRef(0);
  // Tracks whether the initial fetch has been triggered for the current flowId.
  // Resets to false whenever flowId changes so a new flow gets a fresh fetch.
  const hasFetchedRef = useRef(false);
  const executionSelectionRequestIdRef = useRef(0);
  const isExecutionSelectionRequestInFlightRef = useRef(false);

  // Wrapper: keeps local state in sync AND writes plain-array updates to Redux
  // so other components (e.g. FlowBuilder overview) can read via selectExecutionHistory.
  const setExecutionHistory = useCallback(
    (next) => {
      if (typeof next === 'function') {
        setExecutionHistoryLocal((prev) => {
          const computed = next(prev);
          dispatch(setExecutionHistoryRedux(computed));
          return computed;
        });
        return;
      }
      setExecutionHistoryLocal(next);
      dispatch(setExecutionHistoryRedux(next));
    },
    [dispatch]
  );

  const upsertExecutionHistoryEntry = useCallback(
    (executionId, detailPayload) => {
      const normalizedExecutionId = String(executionId || '').trim();
      if (!normalizedExecutionId || !detailPayload || typeof detailPayload !== 'object') {
        return;
      }
      const duration =
        detailPayload?.duration ?? detailPayload?.durationMs ?? detailPayload?.duration_ms ?? null;
      const nextStatus =
        detailPayload.status ??
        detailPayload.flow_status ??
        detailPayload.flowStatus ??
        detailPayload.state;
      const nextStartedAt = detailPayload.started_at ?? detailPayload.startedAt ?? null;
      const nextCreatedAt =
        detailPayload.started_at ??
        detailPayload.startedAt ??
        detailPayload.created_at ??
        detailPayload.createdAt ??
        detailPayload.completed_at ??
        detailPayload.completedAt ??
        detailPayload.timestamp;

      setExecutionHistory((currentExecutionHistory) =>
        currentExecutionHistory.some((execution) => execution.id === normalizedExecutionId)
          ? currentExecutionHistory.map((execution) =>
              execution.id !== normalizedExecutionId
                ? execution
                : {
                    ...execution,
                    ...(nextStatus !== undefined && nextStatus !== null
                      ? { status: String(nextStatus) }
                      : {}),
                    ...(nextCreatedAt ? { createdAt: nextCreatedAt } : {}),
                    ...(nextStartedAt ? { startedAt: nextStartedAt } : {}),
                    ...(duration !== undefined && duration !== null ? { duration } : {}),
                  }
            )
          : [
              {
                id: normalizedExecutionId,
                label: normalizedExecutionId,
                status:
                  nextStatus !== undefined && nextStatus !== null ? String(nextStatus) : 'running',
                createdAt: nextCreatedAt || new Date().toISOString(),
                startedAt: nextStartedAt || null,
                duration,
              },
              ...currentExecutionHistory,
            ]
      );
    },
    [setExecutionHistory]
  );

  const resetExecutionSnapshot = useCallback(
    (agentId) => {
      dispatch(
        setFlowExecutionSnapshot({
          agentId,
          executionId: null,
          flowStatus: 'idle',
          currentNode: '',
          progress: null,
          nodeStatuses: {},
          nodeDetails: {},
          events: [],
          lastEventType: null,
        })
      );
    },
    [dispatch]
  );

  const fetchExecutionHistory = useCallback(
    async ({ limit = paginationLimitRef.current, offset = 0, append = false } = {}) => {
      if (!flowId) {
        setExecutionHistory([]);
        setExecutionHistoryError(null);
        setSelectedExecutionId(null);
        setPaginationOffset(0);
        setHasMoreExecutions(false);
        return;
      }

      const isInitialFetch = offset === 0 && !append;

      // Use a dedicated request token for append-mode fetches so their
      // finally block can always clear isLoadingMoreExecutions, even when a
      // concurrent refresh has bumped executionHistoryRequestIdRef.
      let appendRequestId;
      if (append) {
        appendRequestId = appendRequestIdRef.current + 1;
        appendRequestIdRef.current = appendRequestId;
        setIsLoadingMoreExecutions(true);
      } else {
        // A fresh / refresh fetch supersedes any in-flight append.
        appendRequestIdRef.current += 1;
        if (isInitialFetch) {
          setIsExecutionHistoryLoading(true);
        }
      }

      setExecutionHistoryError(null);
      const requestId = executionHistoryRequestIdRef.current + 1;
      executionHistoryRequestIdRef.current = requestId;

      try {
        const response = await getFlowExecutions(flowId, {
          limit,
          offset,
        });

        // Stale-response guard scoped to its own token type.
        if (
          isStaleExecutionHistoryRequest({
            append,
            appendRequestId,
            appendRequestIdRef,
            requestId,
            executionHistoryRequestIdRef,
          })
        ) {
          return;
        }

        const responsePayload = response?.data ?? response;

        dispatch(setFlowExecutionsRaw(responsePayload));

        applyExecutionHistoryResponse({
          append,
          offset,
          responsePayload,
          setHasMoreExecutions,
          setPaginationOffset,
          setExecutionHistory,
          setSelectedExecutionId,
        });
      } catch (error) {
        if (
          isStaleExecutionHistoryRequest({
            append,
            appendRequestId,
            appendRequestIdRef,
            requestId,
            executionHistoryRequestIdRef,
          })
        ) {
          return;
        }
        console.error('Failed to fetch flow executions:', error);
        if (offset === 0) {
          setExecutionHistory([]);
        }
        setExecutionHistoryError(error?.message || 'Unable to load execution history.');
      } finally {
        clearExecutionHistoryLoadingState({
          append,
          appendRequestId,
          appendRequestIdRef,
          requestId,
          executionHistoryRequestIdRef,
          setIsLoadingMoreExecutions,
          setIsExecutionHistoryLoading,
        });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [flowId, dispatch]
  );

  const loadMoreExecutions = useCallback(async () => {
    if (!hasMoreExecutions || isLoadingMoreExecutions || isExecutionHistoryLoading) {
      return;
    }
    // Guard with a synchronous ref flag — state updates are async so the
    // scroll handler can fire multiple times before isLoadingMoreExecutions
    // flips to true, causing duplicate overlapping fetches.
    if (isLoadingMoreExecutionsInFlightRef.current) {
      return;
    }
    isLoadingMoreExecutionsInFlightRef.current = true;
    const nextOffset = paginationOffset + paginationLimitRef.current;
    try {
      await fetchExecutionHistory({
        limit: paginationLimitRef.current,
        offset: nextOffset,
        append: true,
      });
    } finally {
      isLoadingMoreExecutionsInFlightRef.current = false;
    }
  }, [
    hasMoreExecutions,
    isLoadingMoreExecutions,
    isExecutionHistoryLoading,
    paginationOffset,
    fetchExecutionHistory,
  ]);

  // Reset state when flowId changes; clear the "has fetched" gate so the
  // next enable=true trigger fires a fresh fetch for the new flow.
  useEffect(() => {
    hasFetchedRef.current = false;
    executionHistoryRequestIdRef.current += 1;
    appendRequestIdRef.current += 1;
    executionSelectionRequestIdRef.current += 1;
    setExecutionHistory([]);
    setExecutionHistoryError(null);
    setSelectedExecutionId(null);
    setIsExecutionHistoryLoading(false);
    setIsExecutionConversationLoading(false);
    setPaginationOffset(0);
    setHasMoreExecutions(false);
    setIsLoadingMoreExecutions(false);
    isExecutionSelectionRequestInFlightRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowId]);

  // Trigger the initial fetch once enabled becomes true (and only once per flowId).
  useEffect(() => {
    if (!flowId || !enabled || hasFetchedRef.current) return;
    hasFetchedRef.current = true;
    setPaginationOffset(0);
    fetchExecutionHistory({ limit: paginationLimitRef.current, offset: 0, append: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowId, enabled]);

  // Sync currently active execution into table rows without refetching
  // the full history list. Full list refresh is manual via Refresh button.
  useEffect(() => {
    if (!flowId || !flowExecution?.executionId) {
      return;
    }

    const firstEventTimestamp =
      Array.isArray(flowExecution.events) && flowExecution.events.length > 0
        ? flowExecution.events
            .map((e) => e?.timestamp)
            .filter(Boolean)
            .sort()[0]
        : null;

    upsertExecutionHistoryEntry(flowExecution.executionId, {
      status: flowExecution.flowStatus,
      started_at: firstEventTimestamp ?? flowExecution.updatedAt,
    });
  }, [flowExecution, flowId, upsertExecutionHistoryEntry]);

  const loadExecutionSelection = useCallback(
    async (
      executionId,
      { showLoading = true, notifyOnError = true, includeConversation = true } = {}
    ) => {
      const normalizedExecutionId = String(executionId || '').trim();
      if (!normalizedExecutionId) {
        return { flowStatus: 'idle' };
      }

      if (showLoading) {
        setIsExecutionConversationLoading(true);
      }

      const requestId = executionSelectionRequestIdRef.current + 1;
      executionSelectionRequestIdRef.current = requestId;
      isExecutionSelectionRequestInFlightRef.current = true;
      const agentId = flowId ? String(flowId) : '';

      try {
        const [executionDetailResult, conversationResult] = await Promise.allSettled([
          getExecutionDetail(normalizedExecutionId),
          includeConversation
            ? getExecutionConversation(normalizedExecutionId)
            : Promise.resolve(null),
        ]);

        if (requestId !== executionSelectionRequestIdRef.current) {
          return { flowStatus: 'idle' };
        }

        if (!agentId) {
          return { flowStatus: 'idle' };
        }

        const failureMessages = [];
        handleExecutionConversationResult({
          includeConversation,
          conversationResult,
          dispatch,
          agentId,
          notifyOnError,
          failureMessages,
        });

        const nextFlowStatus = mapExecutionDetailResult({
          executionDetailResult,
          normalizedExecutionId,
          agentId,
          nodes,
          dispatch,
          notifyOnError,
          failureMessages,
          resetExecutionSnapshot,
          upsertExecutionHistoryEntry,
          onExecutionVariablesLoaded,
        });

        notifyExecutionSelectionFailures({ notifyOnError, failureMessages });

        return { flowStatus: nextFlowStatus };
      } finally {
        if (requestId === executionSelectionRequestIdRef.current) {
          isExecutionSelectionRequestInFlightRef.current = false;
        }
        if (showLoading && requestId === executionSelectionRequestIdRef.current) {
          setIsExecutionConversationLoading(false);
        }
      }
    },
    [
      dispatch,
      flowId,
      nodes,
      resetExecutionSnapshot,
      upsertExecutionHistoryEntry,
      onExecutionVariablesLoaded,
    ]
  );

  const handleExecutionSelect = useCallback(
    async (execution) => {
      const executionId = execution?.id ? String(execution.id) : '';
      if (!executionId) {
        return;
      }

      setSelectedExecutionId(executionId);
      await loadExecutionSelection(executionId, {
        showLoading: true,
        notifyOnError: true,
        includeConversation: true,
      });
    },
    [loadExecutionSelection]
  );

  const handleStopExecution = useCallback(
    async (executionId) => {
      const normalizedExecutionId = String(executionId || '').trim();
      if (!normalizedExecutionId) return;

      setStoppingExecutionId(normalizedExecutionId);
      try {
        await stopExecutionApi(normalizedExecutionId);
        toast.success('Execution stopped successfully.');
        await fetchExecutionHistory();

        if (selectedExecutionId === normalizedExecutionId) {
          await loadExecutionSelection(normalizedExecutionId, {
            showLoading: false,
            notifyOnError: false,
            includeConversation: true,
          });
        }
      } catch (error) {
        console.error('Failed to stop execution:', error);
        toast.error('Failed to stop execution. Please try again.');
      } finally {
        setStoppingExecutionId(null);
      }
    },
    [fetchExecutionHistory, loadExecutionSelection, selectedExecutionId]
  );

  const selectedExecutionStatus =
    executionHistory.find((execution) => execution.id === selectedExecutionId)?.status ?? null;

  useEffect(() => {
    if (!flowId || !selectedExecutionId || !isExecutionRunning(selectedExecutionStatus)) {
      return;
    }

    const intervalId = globalThis.setInterval(() => {
      if (isExecutionSelectionRequestInFlightRef.current) {
        return;
      }

      void loadExecutionSelection(selectedExecutionId, {
        showLoading: false,
        notifyOnError: false,
        includeConversation: true,
      }).catch((error) => {
        console.error('Failed to poll execution detail:', error);
      });
    }, EXECUTION_POLL_INTERVAL_MS);

    return () => {
      globalThis.clearInterval(intervalId);
    };
  }, [flowId, loadExecutionSelection, selectedExecutionId, selectedExecutionStatus]);

  return {
    executionHistory,
    isExecutionHistoryLoading,
    executionHistoryError,
    selectedExecutionId,
    isExecutionConversationLoading,
    fetchExecutionHistory,
    handleExecutionSelect,
    stoppingExecutionId,
    handleStopExecution,
    hasMoreExecutions,
    isLoadingMoreExecutions,
    loadMoreExecutions,
  };
}
