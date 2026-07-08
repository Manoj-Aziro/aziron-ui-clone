import { createAsyncThunk } from '@reduxjs/toolkit';

import { convertVaultMentions } from '@/utils/vault-mentions';
import { buildVoiceModeRequestMessage } from '@/lib/live-voice-config';
import {
  addUserMessage,
  setActiveAgent,
  setActiveStream,
} from '../slices/chatSlice';
import { registerStreamController } from '@/lib/activeStreamRegistry';
import {
  buildUserMessageAttachments,
  prepareAgentStream,
} from '@/utils/agent-stream-request';
import { generateId } from '@/components/flow-builder/utils';

export const sendAgentMessage = createAsyncThunk(
  'chat/sendAgentMessage',
  async (
    {
      agentId,
      message,
      agent,
      files: _files = null,
      fileAttachments: _fileAttachments = null,
      fileMetadataIds = null,
      vaultKeys = null,
      voiceMode = false,
      webSearchEnabled,
      databaseIds,
      vectordbCollections,
      conversationId: requestedConversationId,
    },
    { dispatch, getState, signal }
  ) => {
    dispatch(setActiveAgent({ agent }));

    const rawApiMessage = convertVaultMentions(message, vaultKeys);
    const apiMessage = voiceMode ? buildVoiceModeRequestMessage(rawApiMessage) : rawApiMessage;
    const state = getState();
    const token = state.auth.token;
    const existingConversationId = state.chat?.chat?.conversationId ?? null;
    const conversationId = requestedConversationId ?? existingConversationId;

    const messageFileAttachments = buildUserMessageAttachments({
      uploadedFiles: state.chat?.chat?.uploadedFiles ?? [],
      fileAttachments: _fileAttachments,
      fileMetadataIds,
    });

    if (message?.trim() || messageFileAttachments) {
      dispatch(
        addUserMessage({
          message,
          fileAttachments: messageFileAttachments,
        })
      );
    }

    const descriptor = await prepareAgentStream({
      agentId,
      agent,
      message: apiMessage,
      fileMetadataIds,
      voiceMode,
      webSearchEnabled,
      databaseIds,
      vectordbCollections,
      conversationId,
      token,
      signal,
    });

    const requestId = generateId();
    const controller = new AbortController();
    if (signal) {
      signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    registerStreamController(requestId, controller);

    dispatch(
      setActiveStream({
        requestId,
        streamType: 'agent',
        descriptor,
      })
    );

    return { requestId, conversationId };
  }
);
