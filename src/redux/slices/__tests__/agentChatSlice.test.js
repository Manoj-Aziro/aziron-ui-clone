import { beforeEach, describe, expect, it } from 'vitest';

import reducer, {
  addAgentMessage,
  addAgentStreamEvent,
  addErrorMessage,
  addUserMessage,
  clearSelectedContextFiles,
  clearUploadedFiles,
  ensureAgentChatState,
  removeContextFile,
  removeUploadedFile,
  rehydrateAgentUploads,
  resetChat,
  setActiveContextSource,
  setAgentConversationHistory,
  setAgentConversationId,
  setCurrentQuery,
  setFileUploadError,
  setUploadingFiles,
  setVoiceSummary,
  stopMessage,
  toggleContextFile,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  updateFilesUploadProgress,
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

  it('addAgentMessage falls back to defaults when response is empty', () => {
    const state = reducer(undefined, addAgentMessage({ agentId: 'ag', response: undefined }));
    const msg = state.chats.ag.messages.at(-1);
    expect(msg).toEqual(expect.objectContaining({ sender: 'agent', data: '' }));
    expect(state.chats.ag.status).toBe('succeeded');
  });

  it('addAgentMessage reads conversationId alias', () => {
    const state = reducer(
      undefined,
      addAgentMessage({ agentId: 'ag', response: { content: 'r', conversationId: 'cid' } })
    );
    expect(state.chats.ag.conversationId).toBe('cid');
  });

  it('addErrorMessage defaults to a generic message', () => {
    const state = reducer(undefined, addErrorMessage({ agentId: 'ag', error: undefined }));
    expect(state.chats.ag.error).toBe('Something went wrong. Please try again.');
    expect(state.chats.ag.messages.at(-1).error).toBe(true);
  });

  it('addAgentStreamEvent ignores events with a non-matching requestId', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      sendAgentMessage.pending('active', { agentId: 'ag1', message: 'm', fileAttachments: [] })
    );
    const before = state.chats.ag1.messages.length;
    state = reducer(
      state,
      addAgentStreamEvent({
        agentId: 'ag1',
        requestId: 'stale',
        event: { event_type: 'thinking', content: 'x' },
      })
    );
    expect(state.chats.ag1.messages.length).toBe(before);
  });

  it('addAgentStreamEvent captures tool_name from metadata for tool execution events', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      addAgentStreamEvent({
        agentId: 'ag5',
        event: {
          event_type: 'tool_execution_start',
          content: 'running',
          metadata: { tool_name: 'search' },
        },
      })
    );
    expect(state.chats.ag5.messages.at(-1).metadata.tool_name).toBe('search');
  });

  it('addAgentStreamEvent parses tool_name from fenced json content', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      addAgentStreamEvent({
        agentId: 'ag6',
        event: {
          event_type: 'tool_execution_complete',
          content: '```json\n{"tool_name":"calc"}\n```',
        },
      })
    );
    expect(state.chats.ag6.messages.at(-1).metadata.tool_name).toBe('calc');
  });

  it('addAgentStreamEvent skips non-important event types', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      addAgentStreamEvent({ agentId: 'ag7', event: { event_type: 'noise', content: 'x' } })
    );
    expect(state.chats.ag7?.messages ?? []).toHaveLength(0);
  });

  it('updateAgentStreamingMessage appends a new streaming message when id not found', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      updateAgentStreamingMessage({ agentId: 'ag8', id: 'new', content: 'chunk' })
    );
    const msg = state.chats.ag8.messages.find((m) => m.id === 'new');
    expect(msg.data).toBe('chunk');
    expect(msg.metadata.streaming).toBe(true);
  });

  it('updateFileUploadProgress targets the current upload message then the latest user file message', () => {
    let state = reducer(
      undefined,
      addUserMessage({ agentId: 'ag9', message: 'with file', fileAttachments: [{ name: 'a' }] })
    );
    state = reducer(
      state,
      updateFileUploadProgress({ agentId: 'ag9', fileAttachments: [{ name: 'a', progress: 100 }] })
    );
    expect(state.chats.ag9.messages.at(-1).fileAttachments).toEqual([{ name: 'a', progress: 100 }]);
  });

  it('updateFilesUploadProgress updates matching uploaded files and no-ops for unknown agent', () => {
    let state = reducer(
      undefined,
      setUploadingFiles({ agentId: 'ag10', files: [{ id: 'f1', progress: 0 }] })
    );
    state = reducer(
      state,
      updateFilesUploadProgress({ agentId: 'ag10', fileIds: ['f1'], progress: 50 })
    );
    expect(state.chats.ag10.uploadedFiles[0].progress).toBe(50);

    // Unknown agent -> early return, no throw.
    const same = reducer(
      state,
      updateFilesUploadProgress({ agentId: 'missing', fileIds: [], progress: 1 })
    );
    expect(same.chats.missing).toBeUndefined();
  });

  it('setFileUploadError stores the error', () => {
    const state = reducer(undefined, setFileUploadError({ agentId: 'ag11', error: 'oops' }));
    expect(state.chats.ag11.fileUploadError).toBe('oops');
  });

  it('manages context files via toggle/remove/clear and active source', () => {
    let state = reducer(undefined, setActiveContextSource({ agentId: 'ag12', sourceId: 'src' }));
    expect(state.chats.ag12.activeContextSourceId).toBe('src');

    state = reducer(state, setActiveContextSource({ agentId: 'ag12', sourceId: null }));
    expect(state.chats.ag12.activeContextSourceId).toBeNull();

    const file = { id: 'cf1', name: 'doc', type: 'pdf', extension: 'pdf', sourceId: 'src' };
    state = reducer(state, toggleContextFile({ agentId: 'ag12', file }));
    expect(state.chats.ag12.selectedContextFiles).toHaveLength(1);

    // Toggling the same file removes it.
    state = reducer(state, toggleContextFile({ agentId: 'ag12', file }));
    expect(state.chats.ag12.selectedContextFiles).toHaveLength(0);

    // Toggle file without id is ignored.
    state = reducer(state, toggleContextFile({ agentId: 'ag12', file: {} }));
    expect(state.chats.ag12.selectedContextFiles).toHaveLength(0);

    // Add then remove by id, then clear.
    state = reducer(state, toggleContextFile({ agentId: 'ag12', file }));
    state = reducer(state, removeContextFile({ agentId: 'ag12', fileId: 'cf1' }));
    expect(state.chats.ag12.selectedContextFiles).toHaveLength(0);

    state = reducer(state, toggleContextFile({ agentId: 'ag12', file }));
    state = reducer(state, clearSelectedContextFiles({ agentId: 'ag12' }));
    expect(state.chats.ag12.selectedContextFiles).toHaveLength(0);
  });

  it('rehydrateAgentUploads adds new entries and skips duplicates', () => {
    let state = reducer(
      undefined,
      rehydrateAgentUploads({
        agentId: 'ag13',
        files: [{ fileId: 'r1', name: 'n', size: 1, type: 't', status: 'completed' }],
      })
    );
    expect(state.chats.ag13.uploadedFiles).toHaveLength(1);
    expect(state.chats.ag13.uploadedFiles[0].progress).toBe(100);

    // Duplicate fileId is skipped.
    state = reducer(
      state,
      rehydrateAgentUploads({
        agentId: 'ag13',
        files: [{ fileId: 'r1', name: 'n' }],
      })
    );
    expect(state.chats.ag13.uploadedFiles).toHaveLength(1);

    // Empty array is a no-op (no agent created).
    const noop = reducer(undefined, rehydrateAgentUploads({ agentId: 'ag14', files: [] }));
    expect(noop.chats.ag14).toBeUndefined();
  });

  it('stopMessage resets status and clears voice summary; setAgentConversationId sets the id', () => {
    let state = reducer(undefined, setVoiceSummary({ agentId: 'ag15', summary: 's' }));
    state = reducer(state, stopMessage({ agentId: 'ag15' }));
    expect(state.chats.ag15.status).toBe('idle');
    expect(state.chats.ag15.voiceSummary).toBeNull();

    state = reducer(state, setAgentConversationId({ agentId: 'ag15', conversationId: 'cid' }));
    expect(state.chats.ag15.conversationId).toBe('cid');

    state = reducer(state, setAgentConversationId({ agentId: 'ag15' }));
    expect(state.chats.ag15.conversationId).toBeNull();
  });

  it('sendAgentMessage.rejected (non-aborted) pushes an error message', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      sendAgentMessage.pending('req-err', { agentId: 'ag16', message: 'x', fileAttachments: [] })
    );
    state = reducer(state, {
      type: sendAgentMessage.rejected.type,
      payload: { error: 'failed hard' },
      error: { message: 'err' },
      meta: { requestId: 'req-err', aborted: false, arg: { agentId: 'ag16', message: 'x' } },
    });
    expect(state.chats.ag16.status).toBe('failed');
    expect(state.chats.ag16.error).toBe('failed hard');
    expect(state.chats.ag16.messages.at(-1).error).toBe(true);
  });

  it('sendAgentMessage.rejected ignores a stale requestId', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      sendAgentMessage.pending('active', { agentId: 'ag17', message: 'x', fileAttachments: [] })
    );
    const before = state.chats.ag17.messages.length;
    state = reducer(state, {
      type: sendAgentMessage.rejected.type,
      payload: null,
      error: { message: 'err' },
      meta: { requestId: 'stale', aborted: false, arg: { agentId: 'ag17', message: 'x' } },
    });
    expect(state.chats.ag17.messages.length).toBe(before);
  });

  it('uploadAgentFiles.rejected marks uploading files as errored', () => {
    const file = new File(['x'], 'a.txt', { type: 'text/plain' });
    let state = reducer(
      undefined,
      uploadAgentFiles.pending('req-up', {
        agentId: 'ag18',
        files: [file],
        agent: { isFlow: false },
      })
    );
    state = reducer(state, {
      type: uploadAgentFiles.rejected.type,
      payload: { agentId: 'ag18', error: 'boom' },
      meta: {
        requestId: 'req-up',
        arg: { agentId: 'ag18', files: [file], agent: { isFlow: false } },
      },
    });
    expect(state.chats.ag18.fileUploadError).toBe('boom');
    expect(state.chats.ag18.uploadedFiles[0].status).toBe('error');
  });

  it('checkFilesStatus.rejected marks processing files as errored', () => {
    let state = reducer(
      undefined,
      setUploadingFiles({ agentId: 'ag19', files: [{ id: 'f', status: 'processing' }] })
    );
    state = reducer(state, {
      type: checkFilesStatus.rejected.type,
      payload: { error: 'no status' },
      meta: { requestId: 'r', arg: { agentId: 'ag19', agent: { isFlow: false } } },
    });
    expect(state.chats.ag19.uploadedFiles[0].status).toBe('error');
    expect(state.chats.ag19.uploadedFiles[0].error).toBe('no status');
  });

  it('flow-agent upload/status extra reducers are skipped (isFlow guard)', () => {
    const file = new File(['x'], 'a.txt');
    const pending = reducer(
      undefined,
      uploadAgentFiles.pending('r', { agentId: 'agF', files: [file], agent: { isFlow: true } })
    );
    expect(pending.chats.agF).toBeUndefined();

    const fulfilled = reducer(
      undefined,
      uploadAgentFiles.fulfilled({ agentId: 'agF', files: [] }, 'r', {
        agentId: 'agF',
        agent: { isFlow: true },
      })
    );
    expect(fulfilled.chats.agF).toBeUndefined();
  });
});
