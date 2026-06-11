import { beforeEach, describe, expect, it } from 'vitest';

import reducer, {
  addAgentMessage,
  addAgentStreamEvent,
  addErrorMessage,
  addUserMessage,
  clearUploadedFiles,
  ensureAgentChatState,
  removeUploadedFile,
  resetChat,
  setAgentConversationHistory,
  setCurrentQuery,
  setUploadingFiles,
  setVoiceSummary,
  updateAgentStreamingMessage,
} from '../agentChatSlice';
import { fileRegistry } from '../chat/fileRegistry';
import { checkFilesStatus, uploadAgentFiles } from '../../thunks/fileThunk';
import { sendAgentMessage } from '../../thunks/agentMessageThunk';

describe('agentChatSlice', () => {
  beforeEach(() => {
    fileRegistry.clear();
  });

  it('ensureAgentChatState creates defaults and missing arrays', () => {
    const state = { chats: { a1: { messages: [] } } };
    const agentState = ensureAgentChatState(state, 'a1');

    expect(agentState.uploadedFiles).toEqual([]);
    expect(agentState.lastUploadedFilesSnapshot).toEqual([]);

    const fresh = ensureAgentChatState(state, 'a2');
    expect(fresh.status).toBe('idle');
    expect(Array.isArray(fresh.messages)).toBe(true);
  });

  it('handles addUserMessage/addAgentMessage and query/error reducers', () => {
    let state = reducer(undefined, addUserMessage({ agentId: 'ag', message: 'hello' }));
    expect(state.chats.ag.messages[0]).toEqual(
      expect.objectContaining({ sender: 'user', data: 'hello' })
    );

    state = reducer(
      state,
      addAgentMessage({
        agentId: 'ag',
        response: { id: 'm2', content: 'reply', conversation_id: 'conv-1', model: 'm' },
      })
    );
    expect(state.chats.ag.messages.at(-1)).toEqual(
      expect.objectContaining({ sender: 'agent', data: 'reply', model: 'm' })
    );
    expect(state.chats.ag.conversationId).toBe('conv-1');

    state = reducer(state, setCurrentQuery({ agentId: 'ag', query: 'q' }));
    expect(state.chats.ag.currentQuery).toBe('q');

    state = reducer(state, addErrorMessage({ agentId: 'ag', error: 'boom' }));
    expect(state.chats.ag.status).toBe('failed');
    expect(state.chats.ag.error).toBe('boom');
  });

  it('parses stream events and updates streaming assistant message', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      sendAgentMessage.pending('req-1', { agentId: 'ag1', message: 'start', fileAttachments: [] })
    );

    const thinkingPayload = {
      event_type: 'thinking',
      content: `\`\`\`json
{"tool_calls":[{"name":"t"}],"reasoning":"Reason line"}
\`\`\``,
      id: 'evt1',
    };

    state = reducer(
      state,
      addAgentStreamEvent({ agentId: 'ag1', requestId: 'req-1', event: thinkingPayload })
    );

    expect(state.chats.ag1.messages.at(-1)).toEqual(
      expect.objectContaining({ sender: 'agent', data: 'Reason line' })
    );

    state = reducer(
      state,
      updateAgentStreamingMessage({
        agentId: 'ag1',
        requestId: 'req-1',
        id: 'stream-1',
        content: 'part 1',
        model: 'stream',
      })
    );
    expect(state.chats.ag1.messages.find((m) => m.id === 'stream-1').data).toBe('part 1');

    state = reducer(
      state,
      updateAgentStreamingMessage({
        agentId: 'ag1',
        requestId: 'req-1',
        id: 'stream-1',
        content: 'part 2',
        model: 'stream',
      })
    );
    expect(state.chats.ag1.messages.find((m) => m.id === 'stream-1').data).toBe('part 2');
  });

  it('handles sendAgentMessage pending/fulfilled/rejected(aborted)', () => {
    let state = reducer(undefined, { type: '@@INIT' });

    state = reducer(
      state,
      sendAgentMessage.pending('req-2', {
        agentId: 'ag2',
        message: 'hello',
        fileAttachments: [{ name: 'a.txt' }],
      })
    );
    expect(state.chats.ag2.status).toBe('loading');
    expect(state.chats.ag2.activeRequestId).toBe('req-2');

    state = reducer(
      state,
      sendAgentMessage.fulfilled(
        {
          agentId: 'ag2',
          response: { id: 'r2', content: 'done', model: 'x' },
          conversationId: 'conv-2',
        },
        'req-2',
        { agentId: 'ag2', conversationId: null }
      )
    );
    expect(state.chats.ag2.status).toBe('succeeded');
    expect(state.chats.ag2.conversationId).toBe('conv-2');

    state = reducer(
      state,
      sendAgentMessage.pending('req-3', { agentId: 'ag2', message: 'retry', fileAttachments: [] })
    );
    state = reducer(state, {
      type: sendAgentMessage.rejected.type,
      payload: null,
      error: { message: 'aborted' },
      meta: { requestId: 'req-3', aborted: true, arg: { agentId: 'ag2', message: 'retry' } },
    });

    expect(state.chats.ag2.status).toBe('idle');
    expect(state.chats.ag2.currentQuery).toBe('retry');
    expect(state.chats.ag2.messages.at(-1).aborted).toBe(true);
  });

  it('handles upload and status extra reducers and file removal/clear/reset', () => {
    const file = new File(['abc'], 'a.txt', { type: 'text/plain' });
    const fileRefId = fileRegistry.register(file, 'ref-1');

    let state = reducer(
      undefined,
      uploadAgentFiles.pending('req-ag3', {
        agentId: 'ag3',
        files: [file],
        agent: { isFlow: false },
      })
    );

    expect(state.chats.ag3.uploadedFiles[0].status).toBe('uploading');

    state = reducer(
      state,
      uploadAgentFiles.fulfilled(
        {
          agentId: 'ag3',
          files: [
            {
              name: 'a.txt',
              size: file.size,
              type: file.type,
              status: 'uploaded',
              fileMetadataId: 'meta-1',
              preview: 'p',
            },
          ],
        },
        'req-ag3',
        { agentId: 'ag3', files: [file], agent: { isFlow: false } }
      )
    );

    expect(state.chats.ag3.uploadedFiles[0]).toEqual(
      expect.objectContaining({ status: 'uploaded', fileMetadataId: 'meta-1', progress: 100 })
    );

    state = reducer(
      state,
      checkFilesStatus.fulfilled(
        { agentId: 'ag3', statusResults: [{ file_metadata_id: 'meta-1', status: 'completed' }] },
        '',
        { agentId: 'ag3', agent: { isFlow: false } }
      )
    );
    expect(state.chats.ag3.uploadedFiles[0].status).toBe('completed');

    const uploadedId = state.chats.ag3.uploadedFiles[0].id;
    state = reducer(state, removeUploadedFile({ agentId: 'ag3', fileId: uploadedId }));
    expect(state.chats.ag3.uploadedFiles).toHaveLength(0);

    // Re-add file through reducer, then send pending to create lastUploadedFilesSnapshot.
    state = reducer(
      state,
      setUploadingFiles({
        agentId: 'ag3',
        files: [{ id: 'u1', fileRefId, status: 'completed', fileMetadataId: 'meta-2' }],
      })
    );
    state = reducer(
      state,
      sendAgentMessage.pending('req-reset', {
        agentId: 'ag3',
        message: 'with file',
        fileMetadataIds: ['meta-2'],
      })
    );

    state = reducer(state, clearUploadedFiles({ agentId: 'ag3', preserveRegistry: false }));
    expect(state.chats.ag3.uploadedFiles).toEqual([]);

    state = reducer(state, resetChat({ agentId: 'ag3' }));
    expect(state.chats.ag3.messages).toEqual([]);
    expect(state.chats.ag3.status).toBe('idle');
  });

  it('sets history, voice summary and conversation id', () => {
    let state = reducer(undefined, { type: '@@INIT' });

    state = reducer(
      state,
      setAgentConversationHistory({
        agentId: 'ag4',
        messages: [{ id: 'm', sender: 'user', data: 'x' }],
        conversationId: 'conv-4',
      })
    );
    expect(state.chats.ag4.messages).toEqual([{ id: 'm', sender: 'user', data: 'x' }]);
    expect(state.chats.ag4.conversationId).toBe('conv-4');

    state = reducer(state, setVoiceSummary({ agentId: 'ag4', summary: 'sum' }));
    expect(state.chats.ag4.voiceSummary).toBe('sum');
  });
});
