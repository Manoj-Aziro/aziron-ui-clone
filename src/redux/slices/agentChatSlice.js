import { createSlice } from '@reduxjs/toolkit';

import { fileRegistry } from './chat/fileRegistry';
import { sendAgentMessage } from '../thunks/agentMessageThunk';
import { resumeAgentHumanInput } from '../thunks/agentResumeThunk';
import { checkFilesStatus, uploadAgentFiles } from '../thunks/fileThunk';
import {
  addAgentStreamEvent,
  setVoiceSummary,
  updateFilesUploadProgress,
} from './agentChatActions';

const generateId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

const createInitialAgentChatState = () => ({
  messages: [],
  currentQuery: '',
  status: 'idle',
  error: null,
  conversationId: null,
  currentUploadMessageId: null,
  activeRequestId: null,
  uploadedFiles: [],
  fileUploadError: null,
  lastUploadedFilesSnapshot: [],
  voiceSummary: null,
  activeContextSourceId: null,
  selectedContextFiles: [],
  awaitingHumanInput: false,
  pendingPauseId: null,
});

export const ensureAgentChatState = (state, agentId) => {
  if (!state.chats[agentId]) {
    state.chats[agentId] = createInitialAgentChatState();
  }
  if (!state.chats[agentId].uploadedFiles) {
    state.chats[agentId].uploadedFiles = [];
  }
  if (!state.chats[agentId].lastUploadedFilesSnapshot) {
    state.chats[agentId].lastUploadedFilesSnapshot = [];
  }
  if (!state.chats[agentId].selectedContextFiles) {
    state.chats[agentId].selectedContextFiles = [];
  }
  return state.chats[agentId];
};

const initialState = {
  chats: {},
};

const addAgentStreamEventReducer = (state, action) => {
  const { agentId, requestId, event } = action.payload;
  const agentState = ensureAgentChatState(state, agentId);

  if (requestId && agentState.activeRequestId !== requestId) {
    return;
  }

  const eventType = event?.eventType || event?.event_type || '';
  let content = event?.content || '';
  const visualStatus = event?.visual_status || '';

  // Human-in-the-loop: render an interactive multiple-choice card and mark the
  // chat as awaiting the user's answer. The card is its own message type.
  if (eventType === 'ask_human') {
    const payload = event?.payload || event?.metadata || {};
    const pauseId = payload?.pause_id || event?.id || generateId();
    agentState.messages.push({
      id: pauseId,
      sender: 'agent',
      data: '',
      model: 'ask-human-question',
      error: false,
      metadata: { eventType: 'ask_human', payload, answered: false },
    });
    agentState.awaitingHumanInput = true;
    agentState.pendingPauseId = pauseId;
    agentState.status = 'idle';
    return;
  }

  if (eventType === 'thinking' || eventType === 'agent_thinking') {
    if (content) {
      const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);
      if (jsonMatch) {
        try {
          const thinkingData = JSON.parse(jsonMatch[1]);
          if (thinkingData.tool_calls && thinkingData.reasoning) {
            content = thinkingData.reasoning;
          }
        } catch {
          // Failed to parse JSON, keep the full content
        }
      }
    }
  }

  const importantEvents = [
    'thinking',
    'agent_thinking',
    'tool_execution_start',
    'tool_execution_complete',
    'vector_search_complete',
  ];

  if (importantEvents.includes(eventType) && content) {
    const metadata = {
      eventType,
      visualStatus,
      progressPct: event?.progress_pct,
      eventContext: event?.event_context,
      timestamp: event?.timestamp || new Date().toISOString(),
    };

    if (eventType === 'tool_execution_start' || eventType === 'tool_execution_complete') {
      if (event?.metadata?.tool_name) {
        metadata.tool_name = event.metadata.tool_name;
      } else if (event?.tool_name) {
        metadata.tool_name = event.tool_name;
      } else {
        try {
          let contentToParse = content;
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
};

const updateFilesUploadProgressReducer = (state, action) => {
  const { agentId, fileIds, progress } = action.payload;
  const agentState = state.chats[agentId];
  if (!agentState) return;
  agentState.uploadedFiles = agentState.uploadedFiles.map((file) =>
    fileIds.includes(file.id) ? { ...file, progress } : file
  );
};

const setVoiceSummaryReducer = (state, action) => {
  const { agentId, summary } = action.payload;
  const agentState = ensureAgentChatState(state, agentId);
  agentState.voiceSummary = summary;
};

const agentChatSlice = createSlice({
  name: 'agentChat',
  initialState,
  reducers: {
    addUserMessage(state, action) {
      const { agentId, message, fileAttachments } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);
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
      const agentState = ensureAgentChatState(state, agentId);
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
    updateAgentStreamingMessage(state, action) {
      const { agentId, requestId, content, id, model } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);

      if (requestId && agentState.activeRequestId !== requestId) {
        return;
      }

      const streamingMessage = agentState.messages.find(
        (msg) => msg.sender === 'agent' && msg.id === id
      );

      if (streamingMessage) {
        streamingMessage.data = content;
        streamingMessage.model = model;
      } else {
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
      const agentState = ensureAgentChatState(state, agentId);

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
      const agentState = ensureAgentChatState(state, agentId);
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
      const agentState = ensureAgentChatState(state, agentId);
      agentState.currentQuery = query;
    },
    setUploadingFiles(state, action) {
      const { agentId, files } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);
      agentState.uploadedFiles = [...agentState.uploadedFiles, ...files];
    },
    clearUploadedFiles(state, action) {
      const { agentId, preserveRegistry = false } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);

      if (!preserveRegistry) {
        agentState.uploadedFiles.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }

      // Async IDB cleanup — fire-and-forget, non-fatal
      import('@/lib/agentUploadStorage').then((m) => m.clearAgentUploads(agentId));

      agentState.uploadedFiles = [];
      agentState.fileUploadError = null;
    },
    removeUploadedFile(state, action) {
      const { agentId, fileId } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);

      const fileToRemove = agentState.uploadedFiles.find((f) => f.id === fileId);
      if (fileToRemove?.fileRefId) {
        fileRegistry.remove(fileToRemove.fileRefId);
      }

      // Async IDB cleanup — fire-and-forget, non-fatal
      import('@/lib/agentUploadStorage').then((m) => m.removeAgentUpload(fileId));

      agentState.uploadedFiles = agentState.uploadedFiles.filter((f) => f.id !== fileId);
    },
    setFileUploadError(state, action) {
      const { agentId, error } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);
      agentState.fileUploadError = error;
    },
    setActiveContextSource(state, action) {
      const { agentId, sourceId } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);
      agentState.activeContextSourceId = sourceId ?? null;
    },
    toggleContextFile(state, action) {
      const { agentId, file } = action.payload;
      if (!file?.id) return;
      const agentState = ensureAgentChatState(state, agentId);
      const exists = agentState.selectedContextFiles.some((f) => f.id === file.id);
      if (exists) {
        agentState.selectedContextFiles = agentState.selectedContextFiles.filter(
          (f) => f.id !== file.id
        );
      } else {
        agentState.selectedContextFiles.push({
          id: file.id,
          name: file.name,
          type: file.type,
          extension: file.extension,
          sourceId: file.sourceId,
        });
      }
    },
    removeContextFile(state, action) {
      const { agentId, fileId } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);
      agentState.selectedContextFiles = agentState.selectedContextFiles.filter(
        (f) => f.id !== fileId
      );
    },
    clearSelectedContextFiles(state, action) {
      const { agentId } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);
      agentState.selectedContextFiles = [];
    },
    /**
     * Restore persisted file entries from IndexedDB after a page refresh.
     * Blobs cannot be serialised into Redux state so we omit them here —
     * the fileRegistry is re-seeded by the caller before dispatching this.
     *
     * @param {{ agentId: string, files: Array }} action.payload
     */
    rehydrateAgentUploads(state, action) {
      const { agentId, files } = action.payload;
      if (!Array.isArray(files) || !files.length) return;
      const agentState = ensureAgentChatState(state, agentId);
      // Avoid double-hydration: skip files whose IDs are already present
      const existingIds = new Set(agentState.uploadedFiles.map((f) => f.id));
      const newEntries = files
        .filter((f) => !existingIds.has(f.fileId))
        .map((f) => ({
          id: f.fileId,
          name: f.name,
          size: f.size,
          type: f.type,
          status: f.status,
          progress: f.progress ?? 100,
          fileMetadataId: f.fileMetadataId ?? null,
          error: f.error ?? null,
          preview: f.preview ?? null,
          fileRefId: f.fileRefId ?? null, // caller sets this if it re-registered the blob
        }));
      agentState.uploadedFiles = [...agentState.uploadedFiles, ...newEntries];
    },
    setAgentConversationHistory(state, action) {
      const { agentId, messages = [], conversationId = null } = action.payload ?? {};
      if (!agentId) {
        return;
      }
      const agentState = ensureAgentChatState(state, agentId);
      agentState.messages = Array.isArray(messages) ? messages : [];
      agentState.currentQuery = '';
      agentState.status = 'idle';
      agentState.error = null;
      agentState.conversationId = conversationId;
      agentState.selectedContextFiles = [];
    },
    resetChat(state, action) {
      const { agentId } = action.payload;
      const agentState = state.chats[agentId];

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

      state.chats[agentId] = createInitialAgentChatState();
    },
    stopMessage(state, action) {
      const { agentId } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);
      agentState.status = 'idle';
      agentState.voiceSummary = null;
    },
    setAgentConversationId(state, action) {
      const { agentId, conversationId = null } = action.payload;
      const agentState = ensureAgentChatState(state, agentId);
      agentState.conversationId = conversationId;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(addAgentStreamEvent, addAgentStreamEventReducer)
      .addCase(updateFilesUploadProgress, updateFilesUploadProgressReducer)
      .addCase(setVoiceSummary, setVoiceSummaryReducer)
      .addCase(sendAgentMessage.pending, (state, action) => {
        const { agentId, message, fileAttachments, fileMetadataIds } = action.meta.arg;
        const agentState = ensureAgentChatState(state, agentId);
        agentState.activeRequestId = action.meta.requestId;

        agentState.lastUploadedFilesSnapshot = [...agentState.uploadedFiles];

        let messageFileAttachments = fileAttachments;

        if (!messageFileAttachments && fileMetadataIds && fileMetadataIds.length > 0) {
          messageFileAttachments = agentState.uploadedFiles
            .filter((f) => fileMetadataIds.includes(f.fileMetadataId))
            .map((f) => ({
              name: f.name,
              size: f.size,
              type: f.type,
              fileMetadataId: f.fileMetadataId,
              uploadStatus: 'completed',
              uploadProgress: 100,
              fileRefId: f.fileRefId,
              preview: f.preview,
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
          agentState.currentUploadMessageId = messageId;
        }

        agentState.status = 'loading';
        agentState.error = null;
        agentState.voiceSummary = null;
      })
      .addCase(sendAgentMessage.fulfilled, (state, action) => {
        const { agentId, response, conversationId } = action.payload;
        const agentState = ensureAgentChatState(state, agentId);
        const requestedConversationId = action.meta?.arg?.conversationId ?? null;
        const targetConversationId = conversationId ?? requestedConversationId ?? null;

        agentState.currentUploadMessageId = null;
        agentState.lastUploadedFilesSnapshot = [];

        if (action.meta.requestId !== agentState.activeRequestId) {
          return;
        }

        agentState.activeRequestId = null;

        const currentConversationId = agentState.conversationId ?? null;

        if (
          currentConversationId &&
          targetConversationId &&
          currentConversationId !== targetConversationId
        ) {
          return;
        }

        // Paused for human input: the ask_human card was already appended via the
        // stream event. Don't append an empty assistant message; just settle state.
        if (!response) {
          if (targetConversationId !== null) {
            agentState.conversationId = targetConversationId;
          }
          agentState.status = 'idle';
          agentState.error = null;
          return;
        }

        agentState.messages.push({
          id: response?.id ?? generateId(),
          sender: 'agent',
          data: response?.content ?? '',
          model: response?.model ?? undefined,
          error: false,
          metadata: response?.metadata ?? undefined,
        });
        agentState.status = 'succeeded';
        agentState.error = null;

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

        const agentState = ensureAgentChatState(state, agentId);

        if (requestId !== agentState.activeRequestId) {
          return;
        }

        agentState.activeRequestId = null;

        if (aborted) {
          agentState.status = 'idle';
          agentState.currentQuery = message || '';
          agentState.currentUploadMessageId = null;
          agentState.voiceSummary = null;

          if (
            agentState.lastUploadedFilesSnapshot &&
            agentState.lastUploadedFilesSnapshot.length > 0
          ) {
            agentState.uploadedFiles = agentState.lastUploadedFilesSnapshot;
            agentState.lastUploadedFilesSnapshot = [];
          }

          if (agentState.messages.length > 0) {
            const lastMessage = agentState.messages[agentState.messages.length - 1];
            if (lastMessage.sender === 'user') {
              lastMessage.aborted = true;
            }
          }
          return;
        }

        const errorMessage =
          payload?.error || error?.message || 'Something went wrong. Please try again.';

        agentState.currentUploadMessageId = null;
        agentState.status = 'failed';
        agentState.error = errorMessage;

        agentState.messages.push({
          id: generateId(),
          sender: 'agent',
          data: errorMessage,
          model: undefined,
          error: true,
        });
      })
      .addCase(resumeAgentHumanInput.pending, (state, action) => {
        const { agentId, pauseId } = action.meta.arg;
        const agentState = ensureAgentChatState(state, agentId);
        agentState.activeRequestId = action.meta.requestId;
        agentState.awaitingHumanInput = false;
        agentState.status = 'loading';
        agentState.error = null;
        agentState.voiceSummary = null;

        // Disable the answered card so it can't be submitted twice.
        const card = agentState.messages.find(
          (m) => m.model === 'ask-human-question' && (m.id === pauseId || !pauseId)
        );
        if (card?.metadata) {
          card.metadata.answered = true;
        }
        agentState.pendingPauseId = null;
      })
      .addCase(resumeAgentHumanInput.fulfilled, (state, action) => {
        const { agentId, response, conversationId } = action.payload;
        const agentState = ensureAgentChatState(state, agentId);
        const targetConversationId = conversationId ?? agentState.conversationId ?? null;

        if (action.meta.requestId !== agentState.activeRequestId) {
          return;
        }
        agentState.activeRequestId = null;

        // Chained pause: another ask_human card was appended via the stream event.
        if (!response) {
          if (targetConversationId !== null) {
            agentState.conversationId = targetConversationId;
          }
          agentState.status = 'idle';
          agentState.error = null;
          return;
        }

        agentState.messages.push({
          id: response?.id ?? generateId(),
          sender: 'agent',
          data: response?.content ?? '',
          model: response?.model ?? undefined,
          error: false,
          metadata: response?.metadata ?? undefined,
        });
        agentState.status = 'succeeded';
        agentState.error = null;
        if (targetConversationId !== null) {
          agentState.conversationId = targetConversationId;
        }
      })
      .addCase(resumeAgentHumanInput.rejected, (state, action) => {
        const { payload, meta } = action;
        const agentId = meta?.arg?.agentId;
        if (!agentId) return;
        const agentState = ensureAgentChatState(state, agentId);

        if (meta.requestId !== agentState.activeRequestId) {
          return;
        }
        agentState.activeRequestId = null;

        if (meta.aborted) {
          agentState.status = 'idle';
          return;
        }

        const errorMessage =
          payload?.error || action.error?.message || 'Something went wrong. Please try again.';
        agentState.status = 'failed';
        agentState.error = errorMessage;
        agentState.messages.push({
          id: generateId(),
          sender: 'agent',
          data: errorMessage,
          model: undefined,
          error: true,
        });
      })
      .addCase(uploadAgentFiles.pending, (state, action) => {
        if (action.meta.arg.agent?.isFlow === true) return;
        const { agentId, files } = action.meta.arg;
        const agentState = ensureAgentChatState(state, agentId);
        agentState.fileUploadError = null;

        const fileEntries = files.map((file, index) => {
          const fileId = `${action.meta.requestId}-${index}-${file.name}`;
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
            fileRefId,
          };
        });

        agentState.uploadedFiles = [...agentState.uploadedFiles, ...fileEntries];
      })
      .addCase(uploadAgentFiles.fulfilled, (state, action) => {
        if (action.meta.arg.agent?.isFlow === true) return;
        const { agentId, files } = action.payload;
        const requestId = action.meta.requestId;
        const agentState = ensureAgentChatState(state, agentId);

        files.forEach((uploadedFile) => {
          const index = agentState.uploadedFiles.findIndex(
            (f) =>
              f.id.startsWith(requestId + '-') &&
              f.status === 'uploading' &&
              f.name === uploadedFile.name
          );
          if (index !== -1) {
            agentState.uploadedFiles[index] = {
              ...agentState.uploadedFiles[index],
              status: uploadedFile.status,
              fileMetadataId: uploadedFile.fileMetadataId,
              progress: 100,
              error: uploadedFile.error,
              preview: uploadedFile.preview,
            };
          }
        });
        agentState.fileUploadError = null;
      })
      .addCase(uploadAgentFiles.rejected, (state, action) => {
        if (action.meta.arg.agent?.isFlow === true) return;
        const { agentId, error } = action.payload || {};
        const agentState = ensureAgentChatState(state, agentId);
        agentState.fileUploadError = error || 'File upload failed';
        agentState.uploadedFiles = agentState.uploadedFiles.map((f) => ({
          ...f,
          status: f.status === 'uploading' ? 'error' : f.status,
          error: error || 'Upload failed',
        }));
      })
      .addCase(checkFilesStatus.fulfilled, (state, action) => {
        if (action.meta.arg.agent?.isFlow === true) return;
        const { agentId, statusResults } = action.payload;
        const agentState = ensureAgentChatState(state, agentId);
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
      })
      .addCase(checkFilesStatus.rejected, (state, action) => {
        if (action.meta.arg.agent?.isFlow === true) return;
        const { agentId } = action.meta.arg;
        const agentState = ensureAgentChatState(state, agentId);
        const errorMsg = action.payload?.error || 'Status check failed';
        // Only mark individual files as errored — the caller (handleSend) shows the toast.
        agentState.uploadedFiles = agentState.uploadedFiles.map((f) =>
          f.status === 'processing' ? { ...f, status: 'error', error: errorMsg } : f
        );
      });
  },
});

export const {
  addUserMessage,
  addAgentMessage,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  addErrorMessage,
  setCurrentQuery,
  setUploadingFiles,
  clearUploadedFiles,
  removeUploadedFile,
  setFileUploadError,
  setActiveContextSource,
  toggleContextFile,
  removeContextFile,
  clearSelectedContextFiles,
  rehydrateAgentUploads,
  setAgentConversationHistory,
  resetChat,
  stopMessage,
  setAgentConversationId,
} = agentChatSlice.actions;

export {
  addAgentStreamEvent,
  setVoiceSummary,
  updateFilesUploadProgress,
} from './agentChatActions';

export default agentChatSlice.reducer;
