import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { joinBackendUrl } from '@/lib/backendUrl';

import { fileRegistry } from './chat/fileRegistry';
import { sendAgentMessage } from '../thunks/agentMessageThunk';
import { checkFilesStatus, uploadAgentFiles } from '../thunks/fileThunk';

const generateId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

const createInitialFlowExecutionState = () => ({
  executionId: null,
  flowStatus: 'idle',
  currentNode: '',
  progress: null,
  nodeStatuses: {},
  nodeDetails: {},
  events: [],
  lastEventType: null,
  updatedAt: null,
  awaitingApproval: null,
  flowGenerationEvents: [],
});

const FLOW_GENERATION_ENDPOINT = '/api/v1/flows/generate-flow-dynamic';

const FLOW_GENERATION_ERROR_MESSAGES = {
  PROMPT_INJECTION_DETECTED: 'Your prompt was flagged as unsafe. Please rephrase it and try again.',
  FLOW_CREATION_ESCALATED:
    'Flow creation could not be completed after multiple internal attempts. Please retry.',
  FLOW_GENERATION_FAILED:
    'The workflow draft could not be generated successfully. Please retry or adjust the prompt.',
};

export const getFlowGenerationErrorDetails = (event) => {
  const errorCode = event?.event?.error?.code || event?.message?.metadata?.error_code || null;
  const eventType = event?.event?.type || event?.event_type || event?.type || '';
  const failedStatus = event?.status?.flow_status === 'failed';

  if (eventType !== 'error' && !failedStatus && !errorCode) {
    return null;
  }

  return {
    code: errorCode,
    retryable: event?.event?.error?.retryable === true,
    message:
      FLOW_GENERATION_ERROR_MESSAGES[errorCode] ||
      event?.message?.content ||
      event?.event?.error?.message ||
      'Flow generation failed. Please try again.',
  };
};

const initialState = {
  agentChats: {}, // { [agentId]: { messages: [], currentQuery: '', status: 'idle', error: null, conversationId: null } }
};

export const buildAwaitingApprovalState = ({
  parsedEvent,
  executionId,
  fallbackNodeId = '',
  inputRequest = null,
}) => ({
  executionId,
  nodeId: parsedEvent?.node_id || fallbackNodeId,
  nodeType: parsedEvent?.node_type || '',
  nodeName: parsedEvent?.node_name || '',
  inputRequest: inputRequest
    ? {
        prompt: inputRequest.prompt,
        input_type: inputRequest.input_type,
        custom_fields: inputRequest.custom_fields,
        default_value: inputRequest.default_value,
        options: inputRequest.options,
      }
    : null,
  capturedAt: Date.now(),
});

export const ensureAgentState = (state, agentId) => {
  if (!state.agentChats[agentId]) {
    state.agentChats[agentId] = {
      messages: [],
      currentQuery: '',
      status: 'idle',
      error: null,
      conversationId: null,
      currentUploadMessageId: null,
      activeRequestId: null, // Track active request to prevent stale responses
      flowExecution: createInitialFlowExecutionState(),
      uploadedFiles: [], // Track uploaded files with metadata IDs
      fileUploadError: null,
      lastUploadedFilesSnapshot: [], // Snapshot for abort recovery
      voiceSummary: null, // Latest voice-mode spoken summary from backend
    };
  }
  if (!state.agentChats[agentId].flowExecution) {
    state.agentChats[agentId].flowExecution = createInitialFlowExecutionState();
  }
  if (!state.agentChats[agentId].uploadedFiles) {
    state.agentChats[agentId].uploadedFiles = [];
  }
  if (!state.agentChats[agentId].lastUploadedFilesSnapshot) {
    state.agentChats[agentId].lastUploadedFilesSnapshot = [];
  }
  return state.agentChats[agentId];
};

export const buildFlowExecuteStreamUrl = (flowId, flowVersion) => {
  const versionValue =
    flowVersion === null || flowVersion === undefined ? '' : String(flowVersion).trim();
  const query = versionValue ? `?version=${encodeURIComponent(versionValue)}` : '';
  return joinBackendUrl(`/api/v1/flows/${flowId}/execute/stream${query}`);
};

export const buildGenerateFlowDynamicUrl = () => joinBackendUrl(FLOW_GENERATION_ENDPOINT);

export const resumeFlowExecution = createAsyncThunk(
  'chat/resumeFlowExecution',
  async ({ agentId, executionId, nodeId, inputValue }, { dispatch, getState, signal }) => {
    const state = getState();
    const token = state.auth.token;

    // Single SSE request: POSTing input + streaming continuation in one connection.
    // Backend endpoint: POST /api/v1/executions/{executionId}/resume/{nodeId}/stream
    // Response is an SSE stream in the unified notification format (same as ExecuteFlowStream).
    // The stream closes when the flow hits the next input_required gate, completes, or fails.
    const resumeStreamUrl = joinBackendUrl(
      `/api/v1/executions/${executionId}/resume/${nodeId}/stream`
    );

    const streamResp = await fetch(resumeStreamUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ input_value: inputValue }),
      signal,
    });

    if (!streamResp.ok) {
      throw new Error(`Failed to resume execution: ${streamResp.statusText}`);
    }

    let awaitingApproval = null;

    try {
      const reader = streamResp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      outerLoop: while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) continue;

          if (line.startsWith('data:')) {
            const data = line.substring(5).trim();
            if (!data || data === '[DONE]' || data === '{}') {
              if (data === '[DONE]') break outerLoop;
              continue;
            }

            try {
              const parsed = JSON.parse(data);

              if (parsed.type === 'event') {
                const eventType = parsed.event?.type;

                // Detect next input gate — flow is paused again
                if (eventType === 'input_required') {
                  const inputReq = parsed.event?.input_request;
                  awaitingApproval = buildAwaitingApprovalState({
                    parsedEvent: parsed.event,
                    executionId: parsed.execution_id || executionId,
                    fallbackNodeId: nodeId,
                    inputRequest: inputReq,
                  });
                  if (inputReq?.prompt) {
                    dispatch(
                      addAgentMessage({
                        agentId,
                        response: { id: generateId(), content: inputReq.prompt, model: 'flow' },
                      })
                    );
                  }
                }

                // Record node lifecycle events for the flow diagram
                if (parsed.event?.node_id) {
                  dispatch(
                    recordFlowExecutionEvent({
                      agentId,
                      event: parsed,
                    })
                  );
                }
              } else if (parsed.type === 'notification') {
                const priority = parsed.event?.priority || '';
                const showInConversation =
                  parsed.message?.show_in_conversation === true ||
                  parsed.event?.show_in_conversation === true;

                if (priority === 'high' || priority === 'medium' || showInConversation) {
                  dispatch(addFlowNotification({ agentId, notification: parsed }));
                }

                if (parsed.event?.node_id) {
                  dispatch(
                    recordFlowExecutionEvent({
                      agentId,
                      event: parsed,
                    })
                  );
                }
              }
            } catch {
              // ignore parse errors
            }
          }
        }
      }
    } catch (streamError) {
      if (signal.aborted || streamError?.name === 'AbortError') {
        throw streamError;
      }
      console.error('Resume stream error:', streamError);
    }

    return { agentId, awaitingApproval };
  }
);

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    addUserMessage(state, action) {
      const { agentId, message, fileAttachments } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: generateId(),
        sender: 'user',
        data: message,
        model: null,
        error: false,
        fileAttachments: fileAttachments || [],
      });
    },
    addAgentMessage(state, action) {
      const { agentId, response } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: response?.id ?? generateId(),
        sender: 'agent',
        data: response?.content ?? '',
        model: response?.model ?? undefined,
        error: false,
        metadata: response?.metadata ?? undefined,
      });
      agentState.currentQuery = '';
      agentState.status = 'succeeded';
      agentState.error = null;

      const nextConversationId = response?.conversation_id ?? response?.conversationId;
      if (nextConversationId) {
        agentState.conversationId = nextConversationId;
      }
    },
    addAgentStreamEvent(state, action) {
      const { agentId, requestId, event } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Reject updates from old/cancelled requests (prevents stale responses in new chats)
      if (requestId && agentState.activeRequestId !== requestId) {
        return;
      }

      // Extract event details
      const eventType = event?.event_type || '';
      let content = event?.content || '';
      const visualStatus = event?.visual_status || '';

      // For thinking events, extract only the reasoning text (not tool_calls JSON)
      if (eventType === 'thinking' || eventType === 'agent_thinking') {
        if (content) {
          // Try to parse the JSON block to extract reasoning field
          const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);
          if (jsonMatch) {
            try {
              const thinkingData = JSON.parse(jsonMatch[1]);
              // If tool_calls and reasoning exist, show only reasoning
              if (thinkingData.tool_calls && thinkingData.reasoning) {
                content = thinkingData.reasoning;
              }
              // If no tool_calls, keep full content as is
            } catch {
              // Failed to parse JSON, keep the full content
            }
          }
          // If no JSON block found, keep entire content as is
        }
      }

      // Only add messages for important events
      const importantEvents = [
        'thinking',
        'agent_thinking',
        'tool_execution_start',
        'tool_execution_complete',
        'vector_search_complete',
      ];

      if (importantEvents.includes(eventType) && content) {
        // Extract metadata from the event, including tool_name if present
        const metadata = {
          eventType,
          visualStatus,
          progressPct: event?.progress_pct,
          eventContext: event?.event_context,
          timestamp: event?.timestamp || new Date().toISOString(),
        };

        // For tool execution events, try to extract tool_name from event metadata
        if (eventType === 'tool_execution_start' || eventType === 'tool_execution_complete') {
          // First check if tool_name exists in event metadata
          if (event?.metadata?.tool_name) {
            metadata.tool_name = event.metadata.tool_name;
          } else if (event?.tool_name) {
            metadata.tool_name = event.tool_name;
          } else {
            // Try to extract from content if it's JSON
            try {
              let contentToParse = content;
              // If content is wrapped in markdown code blocks, extract the JSON
              if (typeof contentToParse === 'string' && contentToParse.includes('```')) {
                const jsonMatch = contentToParse.match(/```(?:json)?\s*([\s\S]*?)```/);
                if (jsonMatch && jsonMatch[1]) {
                  contentToParse = jsonMatch[1].trim();
                }
              }
              const parsed = JSON.parse(contentToParse);
              metadata.tool_name =
                parsed.tool_name ||
                parsed.metadata?.tool_name ||
                parsed.result?.tool_name ||
                parsed.result?.metadata?.tool_name;
            } catch {
              // If parsing fails, tool_name will remain undefined
            }
          }
        }

        agentState.messages.push({
          id: event?.card_id || event?.id || generateId(),
          sender: 'agent',
          data: content,
          model: 'stream-event',
          error: false,
          metadata,
        });
      }
    },
    updateAgentStreamingMessage(state, action) {
      const { agentId, requestId, content, id, model } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Reject updates from old/cancelled requests (prevents stale responses in new chats)
      if (requestId && agentState.activeRequestId !== requestId) {
        return;
      }

      // Find existing streaming message or create new one
      let streamingMessage = agentState.messages.find(
        (msg) => msg.sender === 'agent' && msg.id === id
      );

      if (streamingMessage) {
        // Update existing message
        streamingMessage.data = content;
        streamingMessage.model = model;
      } else {
        // Create new streaming message
        agentState.messages.push({
          id: id || generateId(),
          sender: 'agent',
          data: content,
          model: model || 'streaming',
          error: false,
          metadata: {
            streaming: true,
            timestamp: new Date().toISOString(),
          },
        });
      }
    },
    updateFileUploadProgress(state, action) {
      const { agentId, fileAttachments } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Prefer the tracked upload message ID; fallback to latest user message with files.
      const currentUploadMessageId = agentState.currentUploadMessageId;
      let targetMessage = null;
      if (currentUploadMessageId) {
        targetMessage =
          agentState.messages.find((msg) => msg.id === currentUploadMessageId) || null;
      }

      if (!targetMessage) {
        targetMessage =
          [...agentState.messages]
            .reverse()
            .find(
              (msg) =>
                msg.sender === 'user' &&
                Array.isArray(msg.fileAttachments) &&
                msg.fileAttachments.length > 0
            ) || null;
      }

      if (targetMessage && targetMessage.fileAttachments) {
        targetMessage.fileAttachments = fileAttachments;
      }
    },
    addErrorMessage(state, action) {
      const { agentId, error } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: generateId(),
        sender: 'agent',
        data: error ?? 'Something went wrong. Please try again.',
        model: undefined,
        error: true,
      });
      agentState.status = 'failed';
      agentState.error = error ?? 'Something went wrong. Please try again.';
    },
    setCurrentQuery(state, action) {
      const { agentId, query } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      agentState.currentQuery = query;
    },
    setUploadingFiles(state, action) {
      const { agentId, files } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      // Append new files instead of replacing
      agentState.uploadedFiles = [...agentState.uploadedFiles, ...files];
    },
    updateFilesUploadProgress(state, action) {
      const { agentId, fileIds, progress } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      // Update progress for specific files by ID
      agentState.uploadedFiles = agentState.uploadedFiles.map((file) =>
        fileIds.includes(file.id) ? { ...file, progress } : file
      );
    },
    clearUploadedFiles(state, action) {
      const { agentId, preserveRegistry = false } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Only clean up registry if explicitly requested (not preserving for abort recovery)
      if (!preserveRegistry) {
        agentState.uploadedFiles.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }

      agentState.uploadedFiles = [];
      agentState.fileUploadError = null;
    },
    removeUploadedFile(state, action) {
      const { agentId, fileId } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Find the file to get its fileRefId before removing
      const fileToRemove = agentState.uploadedFiles.find((f) => f.id === fileId);
      if (fileToRemove?.fileRefId) {
        // Clean up from file registry (safe to do here - file hasn't been sent in a message yet)
        fileRegistry.remove(fileToRemove.fileRefId);
      }

      agentState.uploadedFiles = agentState.uploadedFiles.filter((f) => f.id !== fileId);
    },
    setFileUploadError(state, action) {
      const { agentId, error } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.fileUploadError = error;
    },
    setAgentConversationHistory(state, action) {
      const { agentId, messages = [], conversationId = null } = action.payload ?? {};
      if (!agentId) {
        return;
      }
      const agentState = ensureAgentState(state, agentId);
      agentState.messages = Array.isArray(messages) ? messages : [];
      agentState.currentQuery = '';
      agentState.status = 'idle';
      agentState.error = null;
      agentState.conversationId = conversationId;
    },
    resetChat(state, action) {
      const { agentId } = action.payload;
      const agentState = state.agentChats[agentId];

      // Clean up files from registry (including snapshot)
      if (agentState?.uploadedFiles) {
        agentState.uploadedFiles.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }
      if (agentState?.lastUploadedFilesSnapshot) {
        agentState.lastUploadedFilesSnapshot.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }

      state.agentChats[agentId] = {
        messages: [],
        currentQuery: '',
        status: 'idle',
        error: null,
        conversationId: null,
        currentUploadMessageId: null,
        activeRequestId: null, // Clear active request to reject pending responses
        flowExecution: createInitialFlowExecutionState(),
        uploadedFiles: [],
        fileUploadError: null,
        lastUploadedFilesSnapshot: [],
      };
    },
    stopMessage(state, action) {
      const { agentId } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.status = 'idle';
      agentState.voiceSummary = null;
    },
    setVoiceSummary(state, action) {
      const { agentId, summary } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.voiceSummary = summary;
    },
    setAgentConversationId(state, action) {
      const { agentId, conversationId = null } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.conversationId = conversationId;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendAgentMessage.pending, (state, action) => {
        const { agentId, message, fileAttachments, fileMetadataIds, agent } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        const isFlowAgent = agent?.isFlow === true;
        // Set active request ID to track this specific request
        agentState.activeRequestId = action.meta.requestId;

        if (isFlowAgent) {
          agentState.flowExecution = createInitialFlowExecutionState();
        }
        const isCreateFlow = agent?.isFlow === true && agent?.flowChatMode === 'create';
        if (isCreateFlow) {
          if (!agentState.flowExecution)
            agentState.flowExecution = createInitialFlowExecutionState();
          agentState.flowExecution.flowGenerationEvents = [];
        }

        // Store a snapshot of uploadedFiles before clearing (for abort recovery)
        // This preserves fileRefIds so files can still be previewed after abort
        agentState.lastUploadedFilesSnapshot = [...agentState.uploadedFiles];

        // Create file attachments from uploaded files if using new strategy
        // If fileAttachments are already provided (with base64 data), use them directly
        let messageFileAttachments = fileAttachments;

        // Only build from uploadedFiles if fileAttachments not provided (backward compatibility)
        if (!messageFileAttachments && fileMetadataIds && fileMetadataIds.length > 0) {
          // Fallback: Get file info from uploadedFiles state
          messageFileAttachments = agentState.uploadedFiles
            .filter((f) => fileMetadataIds.includes(f.fileMetadataId))
            .map((f) => ({
              name: f.name,
              size: f.size,
              type: f.type,
              fileMetadataId: f.fileMetadataId,
              uploadStatus: 'completed',
              uploadProgress: 100,
              fileRefId: f.fileRefId, // Keep fileRefId for lazy loading
              preview: f.preview, // Include preview data for sent messages
            }));
        }

        if (message?.trim() || messageFileAttachments) {
          const messageId = generateId();
          agentState.messages.push({
            id: messageId,
            sender: 'user',
            data: message || '',
            model: null,
            error: false,
            fileAttachments: messageFileAttachments || undefined,
          });
          // Track the current message ID for file upload progress updates
          agentState.currentUploadMessageId = messageId;
        }

        agentState.status = 'loading';
        agentState.error = null;
        agentState.voiceSummary = null;
      })
      .addCase(sendAgentMessage.fulfilled, (state, action) => {
        const { agentId, response, conversationId } = action.payload;
        const agentState = ensureAgentState(state, agentId);
        const requestedConversationId = action.meta?.arg?.conversationId ?? null;
        const targetConversationId = conversationId ?? requestedConversationId ?? null;

        // Clear the upload message ID tracking
        agentState.currentUploadMessageId = null;

        // Keep files in registry for preview in sent messages
        // Files will be automatically cleaned up when needed (e.g., on page refresh)
        // This allows FilePreviewThumbnail to work for sent messages
        // if (
        //   agentState.lastUploadedFilesSnapshot &&
        //   agentState.lastUploadedFilesSnapshot.length > 0
        // ) {
        //   agentState.lastUploadedFilesSnapshot.forEach((file) => {
        //     if (file.fileRefId) {
        //       fileRegistry.remove(file.fileRefId);
        //     }
        //   });
        // }

        // Clear the snapshot since message was successful
        agentState.lastUploadedFilesSnapshot = [];

        // Reject response if this request was cancelled/superseded by a new chat
        if (action.meta.requestId !== agentState.activeRequestId) {
          return;
        }

        // Clear active request ID
        agentState.activeRequestId = null;

        const currentConversationId = agentState.conversationId ?? null;

        // Reject response if conversation ID mismatch (prevents race conditions)
        if (
          currentConversationId &&
          targetConversationId &&
          currentConversationId !== targetConversationId
        ) {
          return;
        }

        if (response?.awaitingApproval) {
          // Flow is paused awaiting human approval — activate input without pushing a message
          agentState.flowExecution = agentState.flowExecution || createInitialFlowExecutionState();
          agentState.flowExecution.awaitingApproval = response.awaitingApproval;
          agentState.status = 'idle';
          agentState.error = null;
        } else if (response?.model === 'flow-generation-done') {
          // Flow generation stream complete — progress was dispatched per-event, no chat message needed
          if (!agentState.flowExecution) {
            agentState.flowExecution = createInitialFlowExecutionState();
          }
          agentState.flowExecution.generatedFlowId = response?.flowId ?? null;
          agentState.flowExecution.generatedFlowName = response?.flowName ?? null;
          agentState.status = 'succeeded';
          agentState.error = null;
        } else {
          agentState.messages.push({
            id: response?.id ?? generateId(),
            sender: 'agent',
            data: response?.content ?? '',
            model: response?.model ?? undefined,
            error: false,
          });
          agentState.status = 'succeeded';
          agentState.error = null;
        }

        // Update conversationId when present to enable successive requests
        if (targetConversationId !== null) {
          agentState.conversationId = targetConversationId;
        }
      })
      .addCase(sendAgentMessage.rejected, (state, action) => {
        const {
          payload,
          meta: {
            arg: { agentId, message },
            aborted,
            requestId,
          },
          error,
        } = action;
        const agentState = ensureAgentState(state, agentId);

        // Only process if this is the active request
        if (requestId !== agentState.activeRequestId) {
          return;
        }

        // Clear active request ID
        agentState.activeRequestId = null;

        // If aborted, restore the message to currentQuery but keep the user message in chat
        if (aborted) {
          agentState.status = 'idle';
          agentState.currentQuery = message || '';
          agentState.currentUploadMessageId = null; // Clear upload tracking
          agentState.voiceSummary = null;

          // Mark any in-progress flow execution as cancelled so the
          // flow canvas stops showing nodes as still running.
          const flowExecution = agentState.flowExecution;
          if (flowExecution) {
            flowExecution.flowStatus = 'cancelled';
            flowExecution.currentNode = '';

            if (flowExecution.nodeStatuses && typeof flowExecution.nodeStatuses === 'object') {
              Object.keys(flowExecution.nodeStatuses).forEach((nodeId) => {
                if (flowExecution.nodeStatuses[nodeId] === 'Executing') {
                  flowExecution.nodeStatuses[nodeId] = 'Stopped';
                }
              });
            }
          }

          // Restore uploaded files from snapshot (preserves fileRefIds for preview)
          if (
            agentState.lastUploadedFilesSnapshot &&
            agentState.lastUploadedFilesSnapshot.length > 0
          ) {
            agentState.uploadedFiles = agentState.lastUploadedFilesSnapshot;
            agentState.lastUploadedFilesSnapshot = []; // Clear snapshot after restoration
          }

          // Mark the last user message as aborted
          if (agentState.messages.length > 0) {
            const lastMessage = agentState.messages[agentState.messages.length - 1];
            if (lastMessage.sender === 'user') {
              lastMessage.aborted = true;
            }
          }
          return;
        }

        const errorMessage =
          payload?.error ?? error?.message ?? 'Something went wrong. Please try again.';
        const isCreateFlowGenerationError =
          action.meta?.arg?.agent?.isFlow === true &&
          action.meta?.arg?.agent?.flowChatMode === 'create' &&
          payload?.isFlowGenerationError === true;

        agentState.currentUploadMessageId = null; // Clear upload tracking
        agentState.status = 'failed';
        agentState.error = errorMessage;

        if (!isCreateFlowGenerationError) {
          agentState.messages.push({
            id: generateId(),
            sender: 'agent',
            data: errorMessage,
            model: undefined,
            error: true,
          });
        }
      })
      .addCase(resumeFlowExecution.pending, (state, action) => {
        const { agentId, inputValue } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        agentState.messages.push({
          id: generateId(),
          sender: 'user',
          data: inputValue || '',
          model: null,
          error: false,
        });
        agentState.status = 'loading';
        agentState.error = null;
      })
      .addCase(resumeFlowExecution.fulfilled, (state, action) => {
        const { agentId, awaitingApproval = null } = action.payload;
        const { nodeId } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        if (agentState.flowExecution) {
          agentState.flowExecution.awaitingApproval = awaitingApproval;
          if (nodeId && agentState.flowExecution.nodeStatuses?.[nodeId] === 'Executing') {
            agentState.flowExecution.nodeStatuses[nodeId] = 'Completed';
          }
        }
        agentState.status = awaitingApproval ? 'idle' : 'succeeded';
      })
      .addCase(resumeFlowExecution.rejected, (state, action) => {
        const { agentId } = action.meta.arg;
        const { aborted } = action.meta;
        const agentState = ensureAgentState(state, agentId);
        if (aborted) {
          agentState.status = 'idle';
          return;
        }
        agentState.status = 'failed';
        agentState.messages.push({
          id: generateId(),
          sender: 'agent',
          data: '⚠️ Failed to submit response. Please try again.',
          model: 'flow',
          error: true,
        });
      })
      .addCase(uploadAgentFiles.pending, (state, action) => {
        const { agentId, files } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        agentState.fileUploadError = null;

        // Add files with uploading status (register files in registry)
        const fileEntries = files.map((file, index) => {
          const fileId = `${Date.now()}-${index}-${file.name}`;
          const fileRefId = fileRegistry.register(file, fileId);
          return {
            id: fileId,
            name: file.name,
            size: file.size,
            type: file.type,
            status: 'uploading',
            progress: 0,
            fileMetadataId: null,
            error: null,
            fileRefId, // Store file registry ID instead of File object
          };
        });

        agentState.uploadedFiles = [...agentState.uploadedFiles, ...fileEntries];
      })
      .addCase(uploadAgentFiles.fulfilled, (state, action) => {
        const { agentId, files } = action.payload;
        const agentState = ensureAgentState(state, agentId);

        // Update files that were just uploaded (match by name, size, and uploading status)
        files.forEach((uploadedFile) => {
          const index = agentState.uploadedFiles.findIndex(
            (f) =>
              f.name === uploadedFile.name &&
              f.size === uploadedFile.size &&
              f.status === 'uploading'
          );
          if (index !== -1) {
            // Update the existing file entry with upload results (preserve fileRefId)
            agentState.uploadedFiles[index] = {
              ...agentState.uploadedFiles[index],
              status: uploadedFile.status,
              fileMetadataId: uploadedFile.fileMetadataId,
              progress: 100,
              error: uploadedFile.error,
              preview: uploadedFile.preview, // Store preview data
              // fileRefId is already set from pending reducer
            };
          }
        });
        agentState.fileUploadError = null;
      })
      .addCase(uploadAgentFiles.rejected, (state, action) => {
        const { agentId, error } = action.payload || {};
        const agentState = ensureAgentState(state, agentId);
        agentState.fileUploadError = error || 'File upload failed';
        // Mark all uploading files as error
        agentState.uploadedFiles = agentState.uploadedFiles.map((f) => ({
          ...f,
          status: f.status === 'uploading' ? 'error' : f.status,
          error: error || 'Upload failed',
        }));
      })
      .addCase(checkFilesStatus.fulfilled, (state, action) => {
        const { agentId, statusResults } = action.payload;
        const agentState = ensureAgentState(state, agentId);
        // Update file statuses based on API response
        agentState.uploadedFiles = agentState.uploadedFiles.map((file) => {
          const statusInfo = statusResults.find((s) => s.file_metadata_id === file.fileMetadataId);
          if (statusInfo) {
            return {
              ...file,
              status: statusInfo.status === 'completed' ? 'completed' : 'processing',
              error: statusInfo.error_message || null,
            };
          }
          return file;
        });
      });
  },
});

export const {
  addUserMessage,
  addAgentMessage,
  recordFlowGenerationEvent,
  addFlowNotification,
  addAgentStreamEvent,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  addErrorMessage,
  setCurrentQuery,
  setUploadingFiles,
  updateFilesUploadProgress,
  clearUploadedFiles,
  removeUploadedFile,
  setFileUploadError,
  setAgentConversationHistory,
  setFlowExecutionSnapshot,
  resetChat,
  stopMessage,
  setAgentConversationId,
  setVoiceSummary,
} = chatSlice.actions;

export default chatSlice.reducer;
