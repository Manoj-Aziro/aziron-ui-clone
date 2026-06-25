import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { getConversationDetail } from '@/services/apiService';
import fileUploadService from '@/services/fileUploadService';
import { ALLOWED_FILE_TYPES } from '@/constants';
import { normalizeConversationMessages } from '@/utils/conversation-util';
import { downloadHistoryConversation } from '@/utils/conversation-download-util';

let activeHistoryAbortController = null;

export const loadConversationDetail = createAsyncThunk(
  'conversationHistory/loadConversationDetail',
  async ({ conversationId, agentId, userId }, { rejectWithValue }) => {
    activeHistoryAbortController?.abort();
    const controller = new window.AbortController();
    activeHistoryAbortController = controller;

    try {
      const response = await getConversationDetail(conversationId);
      const conversationData = response?.data ?? response;

      const isAgentMatch = String(conversationData?.agent_id) === String(agentId);
      const isUserMatch = userId ? String(conversationData?.user_id) === String(userId) : true;

      if (!conversationData || !isAgentMatch || !isUserMatch) {
        throw new Error('Conversation not available for this agent.');
      }

      const normalizedMessages = normalizeConversationMessages(conversationData);

      const messageFileMap = new Map();
      const nativeFileMap = new Map();
      let lastUserMsgId = null;

      for (const msg of normalizedMessages) {
        if (msg.sender === 'user') {
          lastUserMsgId = msg.id;
        } else if (msg.sender === 'agent') {
          const nativeInputs = msg.metadata?.native_file_inputs;
          if (Array.isArray(nativeInputs)) {
            for (const nf of nativeInputs) {
              if (nf.file_id && nf.base64_data && ALLOWED_FILE_TYPES.includes(nf.mime_type)) {
                nativeFileMap.set(nf.file_id, {
                  id: nf.file_id,
                  name: nf.file_name,
                  size: Math.round(nf.base64_data.length * 0.75),
                  type: nf.mime_type,
                  uploadStatus: 'completed',
                  uploadProgress: 100,
                  error: null,
                  data: `data:${nf.mime_type};base64,${nf.base64_data}`,
                  fileRefId: null,
                  fileMetadataId: nf.file_id,
                });
              }
            }
          }
          if (
            msg.metadata?.uploaded_file_ids?.length &&
            lastUserMsgId &&
            !messageFileMap.has(lastUserMsgId)
          ) {
            messageFileMap.set(lastUserMsgId, msg.metadata.uploaded_file_ids);
          }
        }
      }

      const allFileIds = [...new Set([...messageFileMap.values()].flat())];
      const idsToFetch = allFileIds.filter((id) => !nativeFileMap.has(id));

      if (allFileIds.length > 0) {
        const fileDataMap = new Map(nativeFileMap);

        if (idsToFetch.length > 0) {
          const results = await Promise.allSettled(
            idsToFetch.map((fileId) =>
              fileUploadService
                .getFileContent(fileId, controller.signal)
                .then((res) => ({ fileId, ...res }))
            )
          );

          results
            .filter((r) => r.status === 'fulfilled')
            .forEach(({ value: { fileId, base64_content, content_type, filename, size } }) => {
              if (ALLOWED_FILE_TYPES.includes(content_type)) {
                fileDataMap.set(fileId, {
                  id: fileId,
                  name: filename,
                  size,
                  type: content_type,
                  uploadStatus: 'completed',
                  uploadProgress: 100,
                  error: null,
                  data: `data:${content_type};base64,${base64_content}`,
                  fileRefId: null,
                  fileMetadataId: fileId,
                });
              }
            });
        }

        for (const msg of normalizedMessages) {
          if (msg.sender !== 'user') continue;
          const fileIds = messageFileMap.get(msg.id);
          if (!fileIds?.length) continue;
          const attachments = fileIds.map((id) => fileDataMap.get(id)).filter(Boolean);
          if (attachments.length > 0) {
            msg.fileAttachments = attachments;
          }
        }
      }

      return {
        messages: normalizedMessages,
        conversationId: conversationData.id,
        conversationData,
      };
    } catch (error) {
      if (error.name === 'AbortError' || error.name === 'CanceledError') {
        return rejectWithValue({ aborted: true });
      }
      return rejectWithValue(error?.message || 'Unable to load conversation.');
    } finally {
      if (activeHistoryAbortController === controller) {
        activeHistoryAbortController = null;
      }
    }
  }
);

export const downloadHistoryItem = createAsyncThunk(
  'conversationHistory/downloadHistoryItem',
  async (historyItem, { rejectWithValue }) => {
    try {
      await downloadHistoryConversation(historyItem);
      return historyItem.id;
    } catch (error) {
      return rejectWithValue(error?.message || 'Download failed');
    }
  }
);

const initialState = {
  items: [],
  isLoading: false,
  error: null,
  page: 1,
  totalPages: 1,
  pageSize: 10,
  isOpen: false,
  loadingId: null,
  downloadingId: null,
};

const conversationHistorySlice = createSlice({
  name: 'conversationHistory',
  initialState,
  reducers: {
    openHistory(state) {
      state.isOpen = true;
    },
    closeHistory(state) {
      state.isOpen = false;
    },
    setHistoryPage(state, action) {
      state.page = action.payload ?? 1;
    },
    resetHistoryError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadConversationDetail.pending, (state, action) => {
        state.loadingId = action.meta.arg.conversationId;
        state.error = null;
      })
      .addCase(loadConversationDetail.fulfilled, (state) => {
        state.loadingId = null;
        state.isOpen = false;
      })
      .addCase(loadConversationDetail.rejected, (state, action) => {
        state.loadingId = null;
        if (!action.payload?.aborted) {
          state.error = action.payload ?? 'Unable to load conversation.';
        }
      })
      .addCase(downloadHistoryItem.pending, (state, action) => {
        state.downloadingId = action.meta.arg.id;
      })
      .addCase(downloadHistoryItem.fulfilled, (state) => {
        state.downloadingId = null;
      })
      .addCase(downloadHistoryItem.rejected, (state) => {
        state.downloadingId = null;
      });
  },
});

export const { openHistory, closeHistory, setHistoryPage, resetHistoryError } =
  conversationHistorySlice.actions;

export const selectConversationHistoryState = (state) => state.conversationHistory ?? initialState;

export default conversationHistorySlice.reducer;
