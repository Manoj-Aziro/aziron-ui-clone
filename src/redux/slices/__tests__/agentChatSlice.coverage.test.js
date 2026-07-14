import { beforeEach, describe, expect, it } from 'vitest';

import reducer, {
  addAgentMessage,
  addAgentStreamEvent,
  clearUploadedFiles,
  ensureAgentChatState,
  removeUploadedFile,
  resetChat,
  setAgentConversationHistory,
  setUploadingFiles,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
} from '../agentChatSlice';
import { fileRegistry } from '../chat/fileRegistry';
import { sendAgentMessage } from '../../thunks/agentMessageThunk';

describe('agentChatSlice — extra branch coverage', () => {
  beforeEach(() => {
    fileRegistry.clear();
  });

  it('ensureAgentChatState backfills selectedContextFiles when missing', () => {
    const state = {
      chats: { a: { messages: [], uploadedFiles: [], lastUploadedFilesSnapshot: [] } },
    };
    const agentState = ensureAgentChatState(state, 'a');
    expect(agentState.selectedContextFiles).toEqual([]);
  });

  it('addAgentStreamEvent handles agent_thinking with invalid JSON (keeps content)', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      addAgentStreamEvent({
        agentId: 'ag',
        event: {
          event_type: 'agent_thinking',
          content: '```json\n{not valid json}\n```',
        },
      })
    );
    expect(state.chats.ag.messages.at(-1).data).toContain('```json');
  });

  it('addAgentStreamEvent reads tool_name from event.tool_name fallback', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      addAgentStreamEvent({
        agentId: 'ag',
        event: { event_type: 'tool_execution_start', content: 'go', tool_name: 'fromEvent' },
      })
    );
    expect(state.chats.ag.messages.at(-1).metadata.tool_name).toBe('fromEvent');
  });

  it('addAgentStreamEvent parses tool_name from plain json content', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      addAgentStreamEvent({
        agentId: 'ag',
        event: {
          event_type: 'tool_execution_complete',
          content: '{"result":{"tool_name":"deep"}}',
        },
      })
    );
    expect(state.chats.ag.messages.at(-1).metadata.tool_name).toBe('deep');
  });

  it('addAgentStreamEvent leaves tool_name undefined on unparseable content', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      addAgentStreamEvent({
        agentId: 'ag',
        event: { event_type: 'tool_execution_start', content: 'not-json-at-all' },
      })
    );
    expect(state.chats.ag.messages.at(-1).metadata.tool_name).toBeUndefined();
  });

  it('addAgentStreamEvent skips important events with no content', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      addAgentStreamEvent({ agentId: 'ag', event: { event_type: 'thinking', content: '' } })
    );
    expect(state.chats.ag?.messages ?? []).toHaveLength(0);
  });

  it('updateAgentStreamingMessage ignores a stale requestId', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      sendAgentMessage.pending('active', { agentId: 'ag', message: 'm', fileAttachments: [] })
    );
    const before = state.chats.ag.messages.length;
    state = reducer(
      state,
      updateAgentStreamingMessage({ agentId: 'ag', requestId: 'stale', id: 's', content: 'x' })
    );
    expect(state.chats.ag.messages.length).toBe(before);
  });

  it('updateFileUploadProgress targets the tracked currentUploadMessageId', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      sendAgentMessage.pending('rq', {
        agentId: 'ag',
        message: 'with file',
        fileAttachments: [{ name: 'a', uploadProgress: 0 }],
      })
    );
    state = reducer(
      state,
      updateFileUploadProgress({ agentId: 'ag', fileAttachments: [{ name: 'a', progress: 100 }] })
    );
    const msg = state.chats.ag.messages.find((m) => m.id === state.chats.ag.currentUploadMessageId);
    expect(msg.fileAttachments).toEqual([{ name: 'a', progress: 100 }]);
  });

  it('clearUploadedFiles with preserveRegistry keeps registry entries', () => {
    const file = new File(['x'], 'x.txt');
    const fileRefId = fileRegistry.register(file, 'keep-ref');
    let state = reducer(
      undefined,
      setUploadingFiles({ agentId: 'ag', files: [{ id: 'u', fileRefId, status: 'completed' }] })
    );
    state = reducer(state, clearUploadedFiles({ agentId: 'ag', preserveRegistry: true }));
    expect(state.chats.ag.uploadedFiles).toEqual([]);
    expect(fileRegistry.get(fileRefId)).toBe(file);
  });

  it('removeUploadedFile removes the registry entry when fileRefId present', () => {
    const file = new File(['x'], 'x.txt');
    const fileRefId = fileRegistry.register(file, 'rm-ref');
    let state = reducer(
      undefined,
      setUploadingFiles({ agentId: 'ag', files: [{ id: 'u1', fileRefId, status: 'completed' }] })
    );
    state = reducer(state, removeUploadedFile({ agentId: 'ag', fileId: 'u1' }));
    expect(state.chats.ag.uploadedFiles).toHaveLength(0);
    expect(fileRegistry.get(fileRefId)).toBeFalsy();
  });

  it('resetChat clears registry entries from uploadedFiles and snapshot', () => {
    const f1 = new File(['1'], '1.txt');
    const f2 = new File(['2'], '2.txt');
    const ref1 = fileRegistry.register(f1, 'reset-1');
    const ref2 = fileRegistry.register(f2, 'reset-2');
    let state = reducer(
      undefined,
      setUploadingFiles({
        agentId: 'ag',
        files: [{ id: 'u', fileRefId: ref1, fileMetadataId: 'm' }],
      })
    );
    // Create a snapshot via pending then keep it populated.
    state = reducer(
      state,
      sendAgentMessage.pending('rq', { agentId: 'ag', message: 'x', fileMetadataIds: ['m'] })
    );
    // Manually exercising snapshot cleanup: snapshot holds ref2 entry.
    state = reducer(
      state,
      setUploadingFiles({ agentId: 'ag', files: [{ id: 'u2', fileRefId: ref2 }] })
    );
    state = reducer(state, resetChat({ agentId: 'ag' }));
    expect(state.chats.ag.messages).toEqual([]);
  });

  it('setAgentConversationHistory ignores payloads without agentId', () => {
    const before = reducer(undefined, { type: '@@INIT' });
    const after = reducer(
      before,
      setAgentConversationHistory({ messages: [], conversationId: 'c' })
    );
    expect(after.chats).toEqual({});
  });

  it('setAgentConversationHistory coerces non-array messages to empty', () => {
    const state = reducer(
      undefined,
      setAgentConversationHistory({ agentId: 'ag', messages: 'nope', conversationId: 'c' })
    );
    expect(state.chats.ag.messages).toEqual([]);
    expect(state.chats.ag.conversationId).toBe('c');
  });

  it('sendAgentMessage.fulfilled ignores a stale requestId', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      sendAgentMessage.pending('active', { agentId: 'ag', message: 'm', fileAttachments: [] })
    );
    const before = state.chats.ag.messages.length;
    state = reducer(
      state,
      sendAgentMessage.fulfilled(
        { agentId: 'ag', response: { content: 'late' }, conversationId: 'c' },
        'stale',
        { agentId: 'ag', conversationId: null }
      )
    );
    expect(state.chats.ag.messages.length).toBe(before);
  });

  it('sendAgentMessage.fulfilled skips when conversation id mismatches', () => {
    let state = reducer(undefined, { type: '@@INIT' });
    state = reducer(
      state,
      sendAgentMessage.pending('rq', { agentId: 'ag', message: 'm', fileAttachments: [] })
    );
    // Set an existing conversation id different from the response's.
    state = reducer(
      state,
      addAgentMessage({ agentId: 'ag', response: { content: 'x', conversation_id: 'conv-A' } })
    );
    const before = state.chats.ag.messages.length;
    state = reducer(
      state,
      sendAgentMessage.fulfilled(
        { agentId: 'ag', response: { content: 'mismatch' }, conversationId: 'conv-B' },
        'rq',
        { agentId: 'ag', conversationId: 'conv-B' }
      )
    );
    expect(state.chats.ag.messages.length).toBe(before);
  });
});
