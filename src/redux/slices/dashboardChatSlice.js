import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { buildVoiceModeRequestMessage } from '@/lib/live-voice-config';
import { sendMessage as sendSearchMessage } from '@/services/searchService';
import { convertVaultMentions } from '@/utils/vault-mentions';
import { extractErrorMessage, isAbortError } from '@/utils/chat-error-utils';
import { normalizeFlowStreamDisplayEvent } from '@/utils/flow-stream-display';
import {
  isActiveDashboardFlowStatus,
  isNonStoppableExecutionError,
  isTerminalDashboardFlowStatus,
  normalizeDashboardFlowStatus,
  parseFlowStatusFromToolResult,
  resolveDashboardFlowExecutionFromChunk,
} from '@/utils/dashboard-flow-execution';

export const DASHBOARD_CHAT_STORAGE_KEY = 'aziron:dashboard-chat';

const getCrypto = () =>
  typeof globalThis !== 'undefined' && globalThis.crypto ? globalThis.crypto : undefined;

const generateId = () => {
  const cryptoInstance = getCrypto();
  return cryptoInstance?.randomUUID
    ? cryptoInstance.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;
};

const createEmptyConversation = (conversationId) => ({
  id: conversationId,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  messages: [],
  status: 'idle',
  error: null,
  voiceSummary: null,
  activeFlowExecution: null,
  stoppableFlowExecution: null,
});

const getConversation = (state, conversationId) => {
  if (!state.conversations[conversationId]) {
    state.conversations[conversationId] = createEmptyConversation(conversationId);
    if (!state.conversationOrder.includes(conversationId)) {
      state.conversationOrder.unshift(conversationId);
    }
  }

  return state.conversations[conversationId];
};

const initialState = {
  conversations: {},
  conversationOrder: [],
  activeConversationId: null,
  hydrated: false,
};

const DEFAULT_MAX_ITERATIONS = 5;
const DEFAULT_TIMEOUT_SECONDS = 60;

const getUserIdFromState = (state) => {
  const user = state?.auth?.user;

  return (
    user?.id ??
    user?.user_id ??
    user?.userId ??
    user?.uuid ??
    user?.userID ?? // accommodate alternate casing
    ''
  );
};

const getAuthTokenFromState = (state) => state?.auth?.token ?? null;

const coercePositiveInteger = (value, fallback) => {
  const parsed = Number(value);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.floor(parsed);
  }
  return fallback;
};

const createRequestId = () => {
  const cryptoInstance = getCrypto();
  return cryptoInstance?.randomUUID ? cryptoInstance.randomUUID() : generateId();
};

const parseExecutionIdFromToolResult = (value) => {
  const text = String(value || '');
  const match = text.match(/Execution ID:\s*([0-9a-f-]{8,})/i);
  return match?.[1] ? String(match[1]).trim() : null;
};

const dashboardChatSlice = createSlice({
  name: 'dashboardChat',
  initialState,
  reducers: {
    hydrateFromStorage(state, action) {
      if (state.hydrated) {
        return;
      }

      const payload = action.payload;

      if (!payload || typeof payload !== 'object') {
        state.hydrated = true;
        return;
      }

      const { conversations = {}, conversationOrder = [], activeConversationId = null } = payload;

      state.conversations = Object.keys(conversations).reduce((acc, key) => {
        acc[key] = {
          ...createEmptyConversation(key),
          ...conversations[key],
          messages: Array.isArray(conversations[key]?.messages)
            ? conversations[key].messages.map((message) => ({
                id: message.id ?? generateId(),
                role: message.role ?? 'assistant',
                content: message.content ?? '',
                model: message.model,
                createdAt: message.createdAt ?? new Date().toISOString(),
                metadata: message.metadata,
                error: message.error ?? false,
              }))
            : [],
          status: conversations[key]?.status ?? 'idle',
          error: conversations[key]?.error ?? null,
          activeFlowExecution: conversations[key]?.activeFlowExecution ?? null,
          stoppableFlowExecution: conversations[key]?.stoppableFlowExecution ?? null,
        };
        return acc;
      }, {});

      state.conversationOrder = Array.isArray(conversationOrder) ? [...conversationOrder] : [];
      state.activeConversationId = activeConversationId ?? null;
      state.hydrated = true;
    },
    ensureConversationExists(state, action) {
      const { conversationId } = action.payload;
      if (!conversationId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      conversation.status = conversation.status ?? 'idle';
    },
    addMessage(state, action) {
      const { conversationId, message } = action.payload;
      if (!conversationId || !message) {
        return;
      }

      const conversation = getConversation(state, conversationId);

      conversation.messages.push({
        id: message.id ?? generateId(),
        role: message.role ?? 'assistant',
        content: message.content ?? '',
        model: message.model,
        createdAt: message.createdAt ?? new Date().toISOString(),
        metadata: message.metadata,
        error: Boolean(message.error),
      });
      conversation.updatedAt = message.createdAt ?? new Date().toISOString();
    },
    upsertStreamingAssistantMessage(state, action) {
      const { conversationId, messageId, content, metadata } = action.payload ?? {};
      if (!conversationId || !messageId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      const existingMessage = conversation.messages.find(
        (message) => message.id === messageId && message.role === 'assistant'
      );

      if (existingMessage) {
        if (typeof content === 'string') {
          existingMessage.content = content;
        }
        existingMessage.metadata = {
          ...(existingMessage.metadata ?? {}),
          ...(metadata ?? {}),
        };
        existingMessage.error = false;
      } else {
        conversation.messages.push({
          id: messageId,
          role: 'assistant',
          content: typeof content === 'string' ? content : '',
          model: metadata?.model,
          createdAt: new Date().toISOString(),
          metadata: metadata ?? undefined,
          error: false,
        });
      }

      conversation.updatedAt = new Date().toISOString();
    },
    setConversationVoiceSummary(state, action) {
      const { conversationId, summary } = action.payload;
      if (!conversationId) return;
      const conversation = getConversation(state, conversationId);
      conversation.voiceSummary = summary ?? null;
    },
    addDashboardStreamEvent(state, action) {
      const { conversationId, event } = action.payload ?? {};
      if (!conversationId || !event) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      const eventType = event.eventType || event.metadata?.eventType;
      let content = event.content || event.metadata?.result || '';

      if (!content) {
        return;
      }

      // For thinking events, extract only the reasoning text (strip tool_calls JSON block)
      if (eventType === 'thinking') {
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(jsonMatch[1].trim());
            if (parsed.tool_calls && parsed.reasoning) {
              content = parsed.reasoning;
            }
          } catch {
            // keep full content if parsing fails
          }
        }
      }

      // Extract tool_name for tool events
      let tool_name;
      if (eventType === 'tool_execution_start' || eventType === 'tool_execution_complete') {
        if (event.metadata?.tool_name) {
          tool_name = event.metadata.tool_name;
        } else {
          try {
            let contentToParse = content;
            if (typeof contentToParse === 'string' && contentToParse.includes('```')) {
              const match = contentToParse.match(/```(?:json)?\s*([\s\S]*?)```/);
              if (match) {
                contentToParse = match[1].trim();
              }
            }
            const parsed = JSON.parse(contentToParse);
            tool_name = parsed.tool_name || parsed.metadata?.tool_name || parsed.result?.tool_name;
          } catch {
            // tool_name remains undefined
          }
        }
      }

      conversation.messages.push({
        id: event.id || generateId(),
        role: 'stream-event',
        content,
        createdAt: event.timestamp || new Date().toISOString(),
        metadata: {
          eventType,
          tool_name,
          action: event.metadata?.action,
          result: event.metadata?.result,
        },
        error: false,
      });
    },
    upsertDashboardFlowProgressEvent(state, action) {
      const { conversationId, displayEvent, executionId, flowStatus, progress } =
        action.payload ?? {};
      if (!conversationId || !displayEvent || typeof displayEvent !== 'object') {
        return;
      }

      const conversation = getConversation(state, conversationId);
      const resolvedExecutionId =
        String(executionId || displayEvent?.raw?.executionId || '').trim() || null;
      const resolvedFlowStatus =
        normalizeDashboardFlowStatus(flowStatus) ||
        normalizeDashboardFlowStatus(displayEvent.status) ||
        'running';
      const resolvedProgress = progress || displayEvent.progress || null;

      const existingIdx = conversation.messages.findIndex(
        (message) =>
          message?.model === 'flow-progress' &&
          (resolvedExecutionId
            ? message?.metadata?.executionId === resolvedExecutionId
            : !message?.metadata?.executionId)
      );

      const existingMessage = existingIdx === -1 ? null : conversation.messages[existingIdx];
      const existingFlowStatus = existingMessage?.metadata?.flowStatus;
      if (
        existingFlowStatus &&
        isTerminalDashboardFlowStatus(existingFlowStatus) &&
        !isTerminalDashboardFlowStatus(resolvedFlowStatus)
      ) {
        return;
      }

      const nextStep = {
        ...displayEvent,
        id: String(displayEvent.id || generateId()),
      };

      if (existingIdx === -1) {
        conversation.messages.push({
          id: `flow-progress-${resolvedExecutionId || nextStep.id}`,
          role: 'assistant',
          content: '',
          model: 'flow-progress',
          createdAt: nextStep.timestamp || new Date().toISOString(),
          metadata: {
            eventType: 'flow_progress',
            executionId: resolvedExecutionId,
            flowStatus: resolvedFlowStatus,
            progress: resolvedProgress,
            steps: [nextStep],
            timestamp: nextStep.timestamp || new Date().toISOString(),
          },
          error: false,
        });
      } else {
        const existing = conversation.messages[existingIdx];
        const existingSteps = Array.isArray(existing?.metadata?.steps)
          ? existing.metadata.steps
          : [];
        const stepIdx = existingSteps.findIndex((step) => step?.id === nextStep.id);
        const nextSteps =
          stepIdx === -1
            ? [...existingSteps, nextStep]
            : existingSteps.map((step, index) =>
                index === stepIdx ? { ...step, ...nextStep } : step
              );

        conversation.messages[existingIdx] = {
          ...existing,
          role: 'assistant',
          content: '',
          model: 'flow-progress',
          metadata: {
            ...(existing.metadata || {}),
            eventType: 'flow_progress',
            executionId: resolvedExecutionId,
            flowStatus: resolvedFlowStatus,
            progress: resolvedProgress || existing.metadata?.progress || null,
            steps: nextSteps.slice(-120),
            timestamp:
              nextStep.timestamp || existing.metadata?.timestamp || new Date().toISOString(),
          },
          error: false,
        };
      }

      if (resolvedExecutionId) {
        if (isActiveDashboardFlowStatus(resolvedFlowStatus)) {
          conversation.activeFlowExecution = {
            executionId: resolvedExecutionId,
            flowStatus: resolvedFlowStatus,
            messageId: `flow-progress-${resolvedExecutionId}`,
          };
        } else if (isTerminalDashboardFlowStatus(resolvedFlowStatus)) {
          if (conversation.activeFlowExecution?.executionId === resolvedExecutionId) {
            conversation.activeFlowExecution = null;
          }
        }

        if (conversation.status === 'loading') {
          if (isActiveDashboardFlowStatus(resolvedFlowStatus)) {
            conversation.stoppableFlowExecution = {
              executionId: resolvedExecutionId,
              flowStatus: resolvedFlowStatus,
              messageId: `flow-progress-${resolvedExecutionId}`,
            };
          } else if (
            isTerminalDashboardFlowStatus(resolvedFlowStatus) &&
            conversation.stoppableFlowExecution?.executionId === resolvedExecutionId
          ) {
            conversation.stoppableFlowExecution = null;
          }
        }
      }

      conversation.updatedAt = nextStep.timestamp || new Date().toISOString();
    },
    setDashboardActiveFlowExecution(state, action) {
      const { conversationId, executionId, flowStatus } = action.payload ?? {};
      const normalizedExecutionId = String(executionId || '').trim();
      const normalizedFlowStatus = normalizeDashboardFlowStatus(flowStatus);
      if (!conversationId || !normalizedExecutionId || !isActiveDashboardFlowStatus(normalizedFlowStatus)) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      conversation.activeFlowExecution = {
        executionId: normalizedExecutionId,
        flowStatus: normalizedFlowStatus,
        messageId: `flow-progress-${normalizedExecutionId}`,
      };
    },
    setDashboardStoppableFlowExecution(state, action) {
      const { conversationId, executionId, flowStatus } = action.payload ?? {};
      const normalizedExecutionId = String(executionId || '').trim();
      const normalizedFlowStatus = normalizeDashboardFlowStatus(flowStatus) || 'running';
      if (!conversationId || !normalizedExecutionId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      if (!isActiveDashboardFlowStatus(normalizedFlowStatus)) {
        if (conversation.stoppableFlowExecution?.executionId === normalizedExecutionId) {
          conversation.stoppableFlowExecution = null;
        }
        return;
      }

      conversation.stoppableFlowExecution = {
        executionId: normalizedExecutionId,
        flowStatus: normalizedFlowStatus,
        messageId: `flow-progress-${normalizedExecutionId}`,
      };
    },
    clearDashboardActiveFlowExecution(state, action) {
      const { conversationId, executionId = null } = action.payload ?? {};
      if (!conversationId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      const normalizedExecutionId = String(executionId || '').trim();
      if (
        !normalizedExecutionId ||
        conversation.activeFlowExecution?.executionId === normalizedExecutionId
      ) {
        conversation.activeFlowExecution = null;
      }
    },
    clearDashboardStoppableFlowExecution(state, action) {
      const { conversationId, executionId = null } = action.payload ?? {};
      if (!conversationId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      const normalizedExecutionId = String(executionId || '').trim();
      if (
        !normalizedExecutionId ||
        conversation.stoppableFlowExecution?.executionId === normalizedExecutionId
      ) {
        conversation.stoppableFlowExecution = null;
      }
    },
    markDashboardFlowExecutionStopped(state, action) {
      const { conversationId, executionId } = action.payload ?? {};
      const normalizedExecutionId = String(executionId || '').trim();
      if (!conversationId || !normalizedExecutionId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      const existingIdx = conversation.messages.findIndex(
        (message) =>
          message?.model === 'flow-progress' &&
          message?.metadata?.executionId === normalizedExecutionId
      );

      if (existingIdx === -1) {
        return;
      }

      const existing = conversation.messages[existingIdx];
      const existingSteps = Array.isArray(existing?.metadata?.steps) ? existing.metadata.steps : [];
      const stoppedStep = {
        id: `flow-stopped-${normalizedExecutionId}`,
        eventType: 'flow_cancelled',
        title: 'Flow stopped',
        content: 'Execution was stopped by user.',
        status: 'cancelled',
        timestamp: new Date().toISOString(),
        raw: { executionId: normalizedExecutionId },
      };
      const hasStoppedStep = existingSteps.some((step) => step?.eventType === 'flow_cancelled');

      conversation.messages[existingIdx] = {
        ...existing,
        metadata: {
          ...(existing.metadata || {}),
          flowStatus: 'cancelled',
          steps: hasStoppedStep ? existingSteps : [...existingSteps, stoppedStep].slice(-120),
          timestamp: stoppedStep.timestamp,
        },
      };
      conversation.activeFlowExecution = null;
      conversation.stoppableFlowExecution = null;
      conversation.updatedAt = stoppedStep.timestamp;
    },
    setConversationStatus(state, action) {
      const { conversationId, status, error = null } = action.payload;
      if (!conversationId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      conversation.status = status ?? conversation.status;
      conversation.error = error;
    },
    setActiveConversation(state, action) {
      const conversationId = action.payload;
      if (!conversationId) {
        state.activeConversationId = null;
        return;
      }

      if (!state.conversations[conversationId]) {
        state.conversations[conversationId] = createEmptyConversation(conversationId);
        state.conversationOrder.unshift(conversationId);
      }

      state.activeConversationId = conversationId;
    },
    clearConversation(state, action) {
      const { conversationId } = action.payload ?? {};
      if (!conversationId) {
        return;
      }

      delete state.conversations[conversationId];
      state.conversationOrder = state.conversationOrder.filter((id) => id !== conversationId);

      if (state.activeConversationId === conversationId) {
        state.activeConversationId = state.conversationOrder[0] ?? null;
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase('dashboardChat/sendMessage/fulfilled', (state, action) => {
        const { conversationId, agentMessage } = action.payload;
        const conversation = getConversation(state, conversationId);
        const existingMessageIndex = conversation.messages.findIndex(
          (message) => message.id === agentMessage?.id && message.role === 'assistant'
        );

        if (existingMessageIndex >= 0) {
          conversation.messages[existingMessageIndex] = {
            ...conversation.messages[existingMessageIndex],
            ...agentMessage,
            error: false,
          };
        } else {
          conversation.messages.push(agentMessage);
        }
        conversation.updatedAt = agentMessage.createdAt ?? new Date().toISOString();
        conversation.status = 'succeeded';
        conversation.error = null;
        conversation.activeFlowExecution = null;
        conversation.stoppableFlowExecution = null;
      })
      .addCase('dashboardChat/sendMessage/rejected', (state, action) => {
        const { payload, meta } = action;
        const conversationId = payload?.conversationId ?? meta?.arg?.conversationId;
        const streamingMessageId = payload?.agentMessageId ?? null;
        const aborted = Boolean(meta?.aborted);
        const errorMessage =
          payload?.error ||
          action.error?.message ||
          'Unable to reach the assistant. Please try again.';

        if (!conversationId) {
          return;
        }

        const conversation = getConversation(state, conversationId);

        // If aborted, mark the last user message as aborted
        if (aborted) {
          conversation.status = 'idle';
          conversation.error = null;
          conversation.voiceSummary = null;
          conversation.activeFlowExecution = null;
          conversation.stoppableFlowExecution = null;

          if (streamingMessageId != null) {
            conversation.messages = conversation.messages.filter(
              (message) => !(message.id === streamingMessageId && message.role === 'assistant')
            );
          }

          if (conversation.messages.length > 0) {
            const lastMessage = conversation.messages[conversation.messages.length - 1];
            if (lastMessage.role === 'user') {
              lastMessage.aborted = true;
            }
          }
          return;
        }

        const streamingMessageIndex =
          streamingMessageId != null
            ? conversation.messages.findIndex(
                (message) => message.id === streamingMessageId && message.role === 'assistant'
              )
            : -1;

        if (streamingMessageIndex >= 0) {
          const existingContent = conversation.messages[streamingMessageIndex]?.content ?? '';
          if (typeof existingContent === 'string' && existingContent.trim().length === 0) {
            conversation.messages[streamingMessageIndex] = {
              ...conversation.messages[streamingMessageIndex],
              content: errorMessage,
              error: true,
            };
          } else {
            conversation.messages.push({
              id: generateId(),
              role: 'assistant',
              content: errorMessage,
              createdAt: new Date().toISOString(),
              error: true,
            });
          }
        } else {
          conversation.messages.push({
            id: generateId(),
            role: 'assistant',
            content: errorMessage,
            createdAt: new Date().toISOString(),
            error: true,
          });
        }
        conversation.updatedAt = new Date().toISOString();
        conversation.status = 'failed';
        conversation.error = errorMessage;
        conversation.activeFlowExecution = null;
        conversation.stoppableFlowExecution = null;
      });
  },
});

export const sendDashboardMessage = createAsyncThunk(
  'dashboardChat/sendMessage',
  async (
    {
      conversationId,
      message,
      displayMessage,
      provider,
      model,
      databaseId = '',
      vectordbCollections = [],
      toolCategories = [],
      allowedTools = [],
      webSearchEnabled = false,
      maxIterations,
      timeout,
      vaultKeys = null,
      voiceMode = false,
    },
    thunkAPI
  ) => {
    const { dispatch, getState, rejectWithValue, signal } = thunkAPI;
    const trimmed = message?.trim();
    const id = conversationId ?? generateId();

    if (!trimmed) {
      return rejectWithValue({ conversationId: id, error: 'Message cannot be empty.' });
    }

    // Convert display format (/VARIABLE) to API format ({{VARIABLE}})
    // Only converts valid vault mentions, not URLs or file paths
    const rawApiMessage = convertVaultMentions(trimmed, vaultKeys);
    const apiMessage = voiceMode ? buildVoiceModeRequestMessage(rawApiMessage) : rawApiMessage;

    // displayMessage: what appears in the UI (defaults to trimmed if not provided)
    const uiMessage = displayMessage?.trim() || trimmed;

    dispatch(ensureConversationExists({ conversationId: id }));
    dispatch(
      addMessage({
        conversationId: id,
        message: {
          id: generateId(),
          role: 'user',
          content: uiMessage,
          createdAt: new Date().toISOString(),
        },
      })
    );
    dispatch(setActiveConversation(id));
    dispatch(setConversationVoiceSummary({ conversationId: id, summary: null }));
    dispatch(clearDashboardActiveFlowExecution({ conversationId: id }));
    dispatch(clearDashboardStoppableFlowExecution({ conversationId: id }));
    dispatch(
      setConversationStatus({
        conversationId: id,
        status: 'loading',
        error: null,
      })
    );

    if (!model) {
      return rejectWithValue({
        conversationId: id,
        error: 'Please select a model before sending a message.',
      });
    }

    const state = getState();
    const userId = getUserIdFromState(state);
    const token = getAuthTokenFromState(state);

    const normalizedToolCategories = Array.isArray(toolCategories)
      ? toolCategories
          .map((category) => (typeof category === 'string' ? category.trim() : ''))
          .filter(Boolean)
      : [];
    const normalizedAllowedTools = Array.isArray(allowedTools)
      ? allowedTools.map((tool) => (typeof tool === 'string' ? tool.trim() : '')).filter(Boolean)
      : [];
    const toolsEnabled = normalizedToolCategories.length > 0 || normalizedAllowedTools.length > 0;
    const requestId = createRequestId();
    const assistantMessageId = generateId();
    const providerValue = typeof provider === 'string' ? provider.trim() : '';
    const databaseIdValue = typeof databaseId === 'string' ? databaseId.trim() : '';
    const payload = {
      id: requestId,
      conversationId: id,
      userId: userId || 'unknown-user',
      provider: providerValue,
      model,
      message: apiMessage,
      web_search_enabled: Boolean(webSearchEnabled),
      config: {
        mcp_tools_enabled: toolsEnabled,
        tool_categories: normalizedToolCategories,
        max_iterations: coercePositiveInteger(maxIterations, DEFAULT_MAX_ITERATIONS),
        timeout: coercePositiveInteger(timeout, DEFAULT_TIMEOUT_SECONDS),
        web_search_enabled: Boolean(webSearchEnabled),
      },
      database_id: databaseIdValue,
      vectordb_collections: Array.isArray(vectordbCollections) ? vectordbCollections : [],
    };

    if (normalizedAllowedTools.length > 0) {
      payload.config.allowed_tools = normalizedAllowedTools;
    }

    try {
      let streamedContent = '';
      let streamedModel = null;
      let streamedConversationId = null;
      let streamedUsage = null;
      let streamedMetadata = null;
      let streamedBackendMessageId = null;

      const response = await sendSearchMessage(payload, {
        token,
        signal,
        onChunk: (chunk) => {
          const chunkEventType =
            chunk?.eventType || chunk?.raw?.event_type || chunk?.raw?.type || '';
          const chunkVoiceContent =
            typeof chunk?.raw?.content === 'string'
              ? chunk.raw.content
              : typeof chunk?.content === 'string'
                ? chunk.content
                : '';

          // voice_summary events are forwarded to Redux for Realtime TTS injection
          if (chunkEventType === 'voice_summary' && chunkVoiceContent) {
            dispatch(
              setConversationVoiceSummary({ conversationId: id, summary: chunkVoiceContent })
            );
            return;
          }

          if (chunk?.isFlowEvent) {
            const flowEventPayload = chunk.flowEvent || chunk.raw;
            const displayEvent = normalizeFlowStreamDisplayEvent(flowEventPayload);
            const { executionId: resolvedExecutionId, flowStatus: resolvedFlowStatus } =
              resolveDashboardFlowExecutionFromChunk(chunk);

            if (resolvedExecutionId) {
              if (isActiveDashboardFlowStatus(resolvedFlowStatus)) {
                dispatch(
                  setDashboardStoppableFlowExecution({
                    conversationId: id,
                    executionId: resolvedExecutionId,
                    flowStatus: resolvedFlowStatus || 'running',
                  })
                );
              } else if (isTerminalDashboardFlowStatus(resolvedFlowStatus)) {
                dispatch(
                  clearDashboardStoppableFlowExecution({
                    conversationId: id,
                    executionId: resolvedExecutionId,
                  })
                );
              }

              if (isActiveDashboardFlowStatus(resolvedFlowStatus)) {
                dispatch(
                  setDashboardActiveFlowExecution({
                    conversationId: id,
                    executionId: resolvedExecutionId,
                    flowStatus: resolvedFlowStatus,
                  })
                );
              } else if (isTerminalDashboardFlowStatus(resolvedFlowStatus)) {
                dispatch(
                  clearDashboardActiveFlowExecution({
                    conversationId: id,
                    executionId: resolvedExecutionId,
                  })
                );
              }
            }

            if (displayEvent) {
              dispatch(
                upsertDashboardFlowProgressEvent({
                  conversationId: id,
                  displayEvent,
                  executionId: resolvedExecutionId || displayEvent?.raw?.executionId,
                  flowStatus: resolvedFlowStatus || chunk.flowEvent?.status?.flow_status || null,
                  progress: chunk.flowEvent?.status?.progress || null,
                })
              );
            }
            return;
          }

          // Stream events (thinking, tool_execution_*) — store separately for accordion rendering
          if (chunk?.isStreamEvent) {
            const streamMetadata = {
              ...(chunk.metadata || {}),
              eventType: chunkEventType,
            };
            const streamContent =
              chunk.content ||
              streamMetadata.result ||
              (streamMetadata.action === 'call_flow' ? 'Flow execution started.' : '');

            if (streamContent) {
              dispatch(
                addDashboardStreamEvent({
                  conversationId: id,
                  event: {
                    ...chunk,
                    content: streamContent,
                    metadata: streamMetadata,
                  },
                })
              );
            }

            if (
              chunkEventType === 'tool_execution_complete' &&
              streamMetadata.action === 'call_flow'
            ) {
              const toolResult = streamMetadata.result || streamContent;
              const executionId = parseExecutionIdFromToolResult(toolResult);
              const toolFlowStatus = parseFlowStatusFromToolResult(toolResult);
              if (executionId && toolFlowStatus && isActiveDashboardFlowStatus(toolFlowStatus)) {
                dispatch(
                  setDashboardStoppableFlowExecution({
                    conversationId: id,
                    executionId,
                    flowStatus: toolFlowStatus,
                  })
                );
              } else if (executionId) {
                dispatch(
                  clearDashboardStoppableFlowExecution({
                    conversationId: id,
                    executionId,
                  })
                );
              }
            }
            return;
          }

          const chunkContent =
            typeof chunk?.content === 'string' ? chunk.content : streamedContent || '';

          streamedContent = chunkContent;
          streamedModel = chunk?.model || streamedModel;
          streamedConversationId = chunk?.conversationId || streamedConversationId;
          streamedUsage = chunk?.usage || streamedUsage;
          streamedMetadata = chunk?.metadata || streamedMetadata;
          streamedBackendMessageId = chunk?.id || streamedBackendMessageId;

          dispatch(
            upsertStreamingAssistantMessage({
              conversationId: id,
              messageId: assistantMessageId,
              content: chunkContent,
              metadata: {
                provider: payload.provider,
                model: streamedModel || payload.model,
                requestId,
                toolCategories: normalizedToolCategories,
                allowedTools: normalizedAllowedTools,
                toolsEnabled,
                webSearchEnabled: payload.web_search_enabled,
                databaseId: payload.database_id,
                streaming: true,
                conversationId: streamedConversationId,
                usage: streamedUsage,
                backendMessageId: streamedBackendMessageId,
                streamMetadata: streamedMetadata,
              },
            })
          );
        },
      });
      const responseContent =
        streamedContent ||
        response?.response?.content ||
        response?.content ||
        response?.data?.content ||
        '';
      const trimmedContent = typeof responseContent === 'string' ? responseContent.trim() : '';
      const content =
        trimmedContent.length > 0 ? responseContent : 'The assistant returned an empty response.';
      const resolvedModel = response?.model || streamedModel || payload.model;
      const resolvedConversationId =
        response?.conversation_id || response?.conversationId || streamedConversationId || null;
      const resolvedUsage = response?.usage || streamedUsage || null;

      return {
        conversationId: id,
        agentMessage: {
          id: assistantMessageId,
          role: 'assistant',
          content,
          createdAt: new Date().toISOString(),
          metadata: {
            provider: payload.provider,
            model: resolvedModel,
            requestId,
            toolCategories: normalizedToolCategories,
            allowedTools: normalizedAllowedTools,
            toolsEnabled,
            webSearchEnabled: payload.web_search_enabled,
            databaseId: payload.database_id,
            conversationId: resolvedConversationId,
            usage: resolvedUsage,
            backendMessageId: streamedBackendMessageId || response?.id || null,
            streaming: Boolean(response?.streaming || streamedContent),
          },
        },
      };
    } catch (error) {
      if (isAbortError(error)) {
        return rejectWithValue({
          conversationId: id,
          agentMessageId: assistantMessageId,
          error: null,
        });
      }
      return rejectWithValue({
        conversationId: id,
        agentMessageId: assistantMessageId,
        error: extractErrorMessage(error, 'Unable to reach the assistant. Please try again.'),
      });
    }
  }
);

export const {
  hydrateFromStorage,
  ensureConversationExists,
  addMessage,
  upsertStreamingAssistantMessage,
  setConversationVoiceSummary,
  addDashboardStreamEvent,
  upsertDashboardFlowProgressEvent,
  setDashboardActiveFlowExecution,
  setDashboardStoppableFlowExecution,
  clearDashboardActiveFlowExecution,
  clearDashboardStoppableFlowExecution,
  markDashboardFlowExecutionStopped,
  setConversationStatus,
  setActiveConversation,
  clearConversation,
} = dashboardChatSlice.actions;

export default dashboardChatSlice.reducer;
