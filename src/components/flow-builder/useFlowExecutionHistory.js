import { useState, useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';

import { getFlowExecutions, getExecutionConversation } from '@/services/apiService';
import { useAppDispatch } from '@/hooks/useRedux';
import { setAgentConversationHistory, setFlowExecutionSnapshot } from '@/redux/slices/chatSlice';
import {
  normalizeFlowExecutionHistory,
  normalizeExecutionConversationPayload,
  normalizeFlowStatusFromExecution,
  buildChatMessagesFromExecutionConversation,
  buildFlowEventsFromExecutionConversation,
  backfillCompletedAncestorEvents,
  markAllNodesCompletedForExecution,
} from './normalizers';

/**
 * Manages execution history fetching, selection and conversation loading.
 *
 * @param {object} params
 * @param {string|null} params.flowId
 * @param {Array} params.nodes  - current canvas nodes (for backfill)
 * @param {Array} params.edges  - current canvas edges (for backfill)
 */
export function useFlowExecutionHistory({ flowId, nodes, edges, flowExecution }) {
  const dispatch = useAppDispatch();

  const [executionHistory, setExecutionHistory] = useState([]);
  const [isExecutionHistoryLoading, setIsExecutionHistoryLoading] = useState(false);
  const [executionHistoryError, setExecutionHistoryError] = useState(null);
  const [selectedExecutionId, setSelectedExecutionId] = useState(null);
  const [isExecutionConversationLoading, setIsExecutionConversationLoading] = useState(false);

  const executionHistoryRequestIdRef = useRef(0);
  const executionConversationRequestIdRef = useRef(0);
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

      console.info('[FlowBuilder] Flow executions API response', {
        flowId,
        payload: responsePayload,
      });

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
      executionConversationRequestIdRef.current += 1;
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
      const requestId = executionConversationRequestIdRef.current + 1;
      executionConversationRequestIdRef.current = requestId;

      try {
        const response = await getExecutionConversation(executionId);
        if (requestId !== executionConversationRequestIdRef.current) {
          return;
        }
        const responsePayload = response?.data ?? response;
        console.info('[FlowBuilder] Execution conversation API response', {
          flowId,
          executionId,
          payload: responsePayload,
        });
        const normalizedConversation = normalizeExecutionConversationPayload(responsePayload);
        const flowStatus = normalizeFlowStatusFromExecution(execution?.status);
        const resolvedExecutionId = normalizedConversation.executionId || executionId;
        const agentId = flowId ? String(flowId) : '';

        if (agentId) {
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

          try {
            const flowEvents = buildFlowEventsFromExecutionConversation(
              normalizedConversation.messages,
              {
                executionId: resolvedExecutionId,
                flowStatus,
              }
            );
            let flowEventsForSnapshot = backfillCompletedAncestorEvents({
              events: flowEvents,
              nodes,
              edges,
              executionId: resolvedExecutionId,
              flowStatus,
            });

            if (flowStatus === 'completed') {
              flowEventsForSnapshot = markAllNodesCompletedForExecution({
                events: flowEventsForSnapshot,
                nodes,
                executionId: resolvedExecutionId,
                flowStatus,
              });
            }

            dispatch(
              setFlowExecutionSnapshot({
                agentId,
                executionId: resolvedExecutionId || null,
                flowStatus,
                events: flowEventsForSnapshot,
              })
            );
          } catch (mappingError) {
            console.error('Failed to map execution conversation to flow snapshot:', mappingError);
            dispatch(
              setFlowExecutionSnapshot({
                agentId,
                executionId: resolvedExecutionId || null,
                flowStatus,
                events: [],
              })
            );
          }
        }
      } catch (error) {
        if (requestId !== executionConversationRequestIdRef.current) {
          return;
        }
        console.error('Failed to fetch execution conversation:', error);
        toast.error(error?.message || 'Unable to load execution conversation');
      } finally {
        if (requestId === executionConversationRequestIdRef.current) {
          setIsExecutionConversationLoading(false);
        }
      }
    },
    [dispatch, edges, flowId, nodes]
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
