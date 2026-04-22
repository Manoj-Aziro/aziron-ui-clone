import { useState, useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';

import {
  getFlowExecutions,
  getExecutionConversation,
  getExecutionDetail,
} from '@/services/apiService';
import { useAppDispatch } from '@/hooks/useRedux';
import {
  setAgentConversationHistory,
  setFlowExecutionSnapshot,
} from '@/redux/slices/flowChatSlice';
import {
  normalizeFlowExecutionHistory,
  normalizeExecutionConversationPayload,
  normalizeExecutionDetailToFlowSnapshot,
  buildAwaitingApprovalFromExecutionConversation,
  buildChatMessagesFromExecutionConversation,
  normalizeFlowStatusFromExecution,
} from '../normalizers';

const EXECUTION_POLL_INTERVAL_MS = 5000;

const isExecutionRunning = (statusValue) =>
  normalizeFlowStatusFromExecution(statusValue) === 'running';

/**
 * Manages execution history fetching, selection and conversation loading.
 *
 * @param {object} params
 * @param {string|null} params.flowId
 * @param {Array} params.nodes  - current canvas nodes
 */
export function useFlowExecutionHistory({ flowId, nodes, flowExecution }) {
  const dispatch = useAppDispatch();

  const [executionHistory, setExecutionHistory] = useState([]);
  const [isExecutionHistoryLoading, setIsExecutionHistoryLoading] = useState(false);
  const [executionHistoryError, setExecutionHistoryError] = useState(null);
  const [selectedExecutionId, setSelectedExecutionId] = useState(null);
  const [isExecutionConversationLoading, setIsExecutionConversationLoading] = useState(false);

  const executionHistoryRequestIdRef = useRef(0);
  const executionSelectionRequestIdRef = useRef(0);
  const isExecutionSelectionRequestInFlightRef = useRef(false);
  const lastExecutionIdRef = useRef(null);
  const lastFlowStatusRef = useRef(null);

  const updateExecutionHistoryEntry = useCallback((executionId, detailPayload) => {
    const normalizedExecutionId = String(executionId || '').trim();
    if (!normalizedExecutionId || !detailPayload || typeof detailPayload !== 'object') {
      return;
    }

    const nextStatus =
      detailPayload.status ??
      detailPayload.flow_status ??
      detailPayload.flowStatus ??
      detailPayload.state;
    const nextCreatedAt =
      detailPayload.started_at ??
      detailPayload.startedAt ??
      detailPayload.created_at ??
      detailPayload.createdAt ??
      detailPayload.completed_at ??
      detailPayload.completedAt ??
      detailPayload.timestamp;

    setExecutionHistory((currentExecutionHistory) =>
      currentExecutionHistory.map((execution) =>
        execution.id !== normalizedExecutionId
          ? execution
          : {
              ...execution,
              ...(nextStatus !== undefined && nextStatus !== null
                ? { status: String(nextStatus) }
                : {}),
              ...(nextCreatedAt ? { createdAt: nextCreatedAt } : {}),
            }
      )
    );
  }, []);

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

  const fetchExecutionHistory = useCallback(async () => {
    if (!flowId) {
      setExecutionHistory([]);
      setExecutionHistoryError(null);
      setSelectedExecutionId(null);
      return;
    }

    setIsExecutionHistoryLoading(true);
    setExecutionHistoryError(null);
    const requestId = executionHistoryRequestIdRef.current + 1;
    executionHistoryRequestIdRef.current = requestId;

    try {
      const response = await getFlowExecutions(flowId);
      if (requestId !== executionHistoryRequestIdRef.current) {
        return;
      }
      const responsePayload = response?.data ?? response;

      const nextExecutionHistory = normalizeFlowExecutionHistory(responsePayload);
      setExecutionHistory(nextExecutionHistory);

      setSelectedExecutionId((previousExecutionId) => {
        if (!previousExecutionId) {
          return previousExecutionId;
        }

        return nextExecutionHistory.some((execution) => execution.id === previousExecutionId)
          ? previousExecutionId
          : null;
      });
    } catch (error) {
      if (requestId !== executionHistoryRequestIdRef.current) {
        return;
      }
      console.error('Failed to fetch flow executions:', error);
      setExecutionHistory([]);
      setExecutionHistoryError(error?.message || 'Unable to load execution history.');
    } finally {
      if (requestId === executionHistoryRequestIdRef.current) {
        setIsExecutionHistoryLoading(false);
      }
    }
  }, [flowId]);

  // Reset and fetch when flowId changes
  useEffect(() => {
    if (!flowId) {
      executionHistoryRequestIdRef.current += 1;
      executionSelectionRequestIdRef.current += 1;
      setExecutionHistory([]);
      setExecutionHistoryError(null);
      setSelectedExecutionId(null);
      setIsExecutionHistoryLoading(false);
      setIsExecutionConversationLoading(false);
      isExecutionSelectionRequestInFlightRef.current = false;
      return;
    }

    fetchExecutionHistory();
  }, [fetchExecutionHistory, flowId]);

  // Dynamically refresh execution history when a new execution starts or
  // when the current execution transitions into a terminal state.
  useEffect(() => {
    if (!flowId || !flowExecution) {
      return;
    }

    const executionId = flowExecution.executionId || null;
    const flowStatus = flowExecution.flowStatus || null;

    if (!executionId && !flowStatus) {
      return;
    }

    const previousExecutionId = lastExecutionIdRef.current;
    const previousFlowStatus = lastFlowStatusRef.current;

    lastExecutionIdRef.current = executionId;
    lastFlowStatusRef.current = flowStatus;

    const normalizeStatus = (value) =>
      String(value || '')
        .trim()
        .toLowerCase();
    const currentStatus = normalizeStatus(flowStatus);
    const prevStatus = normalizeStatus(previousFlowStatus);

    const isTerminalStatus = ['completed', 'failed', 'error', 'cancelled'].includes(currentStatus);
    const wasTerminalStatus = ['completed', 'failed', 'error', 'cancelled'].includes(prevStatus);

    const isNewExecution = executionId && executionId !== previousExecutionId;

    if (isNewExecution || (isTerminalStatus && !wasTerminalStatus)) {
      fetchExecutionHistory();
    }
  }, [flowExecution, flowId, fetchExecutionHistory]);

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
        let nextFlowStatus = 'idle';
        let normalizedConversation = null;

        if (includeConversation && conversationResult.status === 'fulfilled') {
          const responsePayload = conversationResult.value?.data ?? conversationResult.value;
          normalizedConversation = normalizeExecutionConversationPayload(responsePayload);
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
        } else if (includeConversation) {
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
        }

        if (executionDetailResult.status === 'fulfilled') {
          try {
            const responsePayload =
              executionDetailResult.value?.data ?? executionDetailResult.value;
            nextFlowStatus = normalizeFlowStatusFromExecution(
              responsePayload?.status ??
                responsePayload?.flow_status ??
                responsePayload?.flowStatus ??
                responsePayload?.state
            );
            const executionSnapshot = normalizeExecutionDetailToFlowSnapshot(responsePayload, {
              nodes,
            });
            const awaitingApproval = buildAwaitingApprovalFromExecutionConversation(
              normalizedConversation?.messages,
              {
                currentNode: executionSnapshot.currentNode,
                flowStatus: executionSnapshot.flowStatus,
              }
            );
            updateExecutionHistoryEntry(normalizedExecutionId, responsePayload);

            dispatch(
              setFlowExecutionSnapshot({
                agentId,
                ...executionSnapshot,
                awaitingApproval,
              })
            );
          } catch (mappingError) {
            console.error('Failed to map execution detail to flow snapshot:', mappingError);
            if (notifyOnError) {
              resetExecutionSnapshot(agentId);
              failureMessages.push('Unable to load execution details.');
            }
          }
        } else {
          console.error('Failed to fetch execution detail:', executionDetailResult.reason);
          if (notifyOnError) {
            resetExecutionSnapshot(agentId);
            failureMessages.push('Unable to load execution details.');
          }
        }

        if (notifyOnError && failureMessages.length === 1) {
          toast.error(failureMessages[0]);
        } else if (notifyOnError && failureMessages.length > 1) {
          toast.error('Unable to load selected execution.');
        }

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
    [dispatch, flowId, nodes, resetExecutionSnapshot, updateExecutionHistoryEntry]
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

      loadExecutionSelection(selectedExecutionId, {
        showLoading: false,
        notifyOnError: false,
        includeConversation: true,
      })
        .then(({ flowStatus }) => {
          if (!isExecutionRunning(flowStatus)) {
            fetchExecutionHistory();
          }
        })
        .catch((error) => {
          console.error('Failed to poll execution detail:', error);
        });
    }, EXECUTION_POLL_INTERVAL_MS);

    return () => {
      globalThis.clearInterval(intervalId);
    };
  }, [
    fetchExecutionHistory,
    flowId,
    loadExecutionSelection,
    selectedExecutionId,
    selectedExecutionStatus,
  ]);

  return {
    executionHistory,
    isExecutionHistoryLoading,
    executionHistoryError,
    selectedExecutionId,
    isExecutionConversationLoading,
    fetchExecutionHistory,
    handleExecutionSelect,
  };
}
