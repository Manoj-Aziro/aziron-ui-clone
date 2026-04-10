import { useState, useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';

import {
  getFlowExecutions,
  getExecutionConversation,
  getExecutionDetail,
} from '@/services/apiService';
import { useAppDispatch } from '@/hooks/useRedux';
import { setAgentConversationHistory, setFlowExecutionSnapshot } from '@/redux/slices/flowChatSlice';
import {
  normalizeFlowExecutionHistory,
  normalizeExecutionConversationPayload,
  normalizeExecutionDetailToFlowSnapshot,
  buildChatMessagesFromExecutionConversation,
} from './normalizers';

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
  const lastExecutionIdRef = useRef(null);
  const lastFlowStatusRef = useRef(null);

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

  const handleExecutionSelect = useCallback(
    async (execution) => {
      const executionId = execution?.id ? String(execution.id) : '';
      if (!executionId) {
        return;
      }

      setSelectedExecutionId(executionId);
      setIsExecutionConversationLoading(true);
      const requestId = executionSelectionRequestIdRef.current + 1;
      executionSelectionRequestIdRef.current = requestId;
      const agentId = flowId ? String(flowId) : '';

      try {
        const [executionDetailResult, conversationResult] = await Promise.allSettled([
          getExecutionDetail(executionId),
          getExecutionConversation(executionId),
        ]);

        if (requestId !== executionSelectionRequestIdRef.current) {
          return;
        }

        if (!agentId) {
          return;
        }

        const failureMessages = [];

        if (conversationResult.status === 'fulfilled') {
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
        } else {
          console.error('Failed to fetch execution conversation:', conversationResult.reason);
          dispatch(
            setAgentConversationHistory({
              agentId,
              messages: [],
              conversationId: null,
            })
          );
          failureMessages.push('Unable to load execution chat.');
        }

        if (executionDetailResult.status === 'fulfilled') {
          try {
            const responsePayload =
              executionDetailResult.value?.data ?? executionDetailResult.value;
            const executionSnapshot = normalizeExecutionDetailToFlowSnapshot(responsePayload, {
              nodes,
            });

            dispatch(
              setFlowExecutionSnapshot({
                agentId,
                ...executionSnapshot,
              })
            );
          } catch (mappingError) {
            console.error('Failed to map execution detail to flow snapshot:', mappingError);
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
            failureMessages.push('Unable to load execution details.');
          }
        } else {
          console.error('Failed to fetch execution detail:', executionDetailResult.reason);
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
          failureMessages.push('Unable to load execution details.');
        }

        if (failureMessages.length === 1) {
          toast.error(failureMessages[0]);
        } else if (failureMessages.length > 1) {
          toast.error('Unable to load selected execution.');
        }
      } finally {
        if (requestId === executionSelectionRequestIdRef.current) {
          setIsExecutionConversationLoading(false);
        }
      }
    },
    [dispatch, flowId, nodes]
  );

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
