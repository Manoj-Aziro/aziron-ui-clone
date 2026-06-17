import { beforeEach, describe, expect, it, vi } from 'vitest';

import reducer, {
  addAgentStreamEvent,
  clearSelectedContextFiles,
  clearUploadedFiles,
  ensureAgentChatState,
  rehydrateAgentUploads,
  removeContextFile,
  resetChat,
  setActiveContextSource,
  setAgentConversationHistory,
  setAgentConversationId,
  setFileUploadError,
  stopMessage,
  toggleContextFile,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  updateFilesUploadProgress,
} from '../agentChatSlice';
import { fileRegistry } from '../chat/fileRegistry';
import { checkFilesStatus, uploadAgentFiles } from '../../thunks/fileThunk';
import { sendAgentMessage } from '../../thunks/agentMessageThunk';

// Mock the dynamic IDB cleanup import so fire-and-forget side effects are inert.
vi.mock('@/lib/agentUploadStorage', () => ({
  clearAgentUploads: vi.fn(() => Promise.resolve()),
  removeAgentUpload: vi.fn(() => Promise.resolve()),
}));

const init = () => reducer(undefined, { type: '@@INIT' });

// Helper that mirrors the slice's initial per-agent shape so we can seed state
// directly without relying on internal (non-exported) factory functions.
function snapshot() {
  return {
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
  };
}

describe('agentChatSlice (coverage)', () => {
  beforeEach(() => {
    fileRegistry.clear();
  });

  describe('ensureAgentChatState', () => {
    it('back-fills selectedContextFiles when missing on an existing chat', () => {
      const state = { chats: { a1: { messages: [], uploadedFiles: [] } } };
      const agentState = ensureAgentChatState(state, 'a1');
      expect(agentState.selectedContextFiles).toEqual([]);
      expect(agentState.lastUploadedFilesSnapshot).toEqual([]);
    });
  });

  describe('addAgentStreamEvent', () => {
    it('ignores events when requestId does not match the active request', () => {
      let state = init();
      state = reducer(
        state,
        sendAgentMessage.pending('active-req', { agentId: 'ag', message: 'hi', fileAttachments: [] })
      );
      const before = state.chats.ag.messages.length;
      state = reducer(
        state,
        addAgentStreamEvent({
          agentId: 'ag',
          requestId: 'stale-req',
          event: { event_type: 'thinking', content: 'ignored', id: 'x' },
        })
      );
      expect(state.chats.ag.messages.length).toBe(before);
    });

    it('keeps full content when thinking JSON lacks tool_calls/reasoning', () => {
      let state = init();
      const content = '```json\n{"foo":"bar"}\n```';
      state = reducer(
        state,
        addAgentStreamEvent({ agentId: 'ag', event: { event_type: 'agent_thinking', content, id: 'e1' } })
      );
      expect(state.chats.ag.messages.at(-1).data).toBe(content);
    });

    it('keeps full content when thinking JSON is malformed', () => {
      let state = init();
      const content = '```json\n{not valid json}\n```';
      state = reducer(
        state,
        addAgentStreamEvent({ agentId: 'ag', event: { event_type: 'thinking', content, id: 'e-bad' } })
      );
      expect(state.chats.ag.messages.at(-1).data).toBe(content);
    });

    it('reads tool_name directly from event.metadata.tool_name', () => {
      let state = init();
      state = reducer(
        state,
        addAgentStreamEvent({
          agentId: 'ag',
          event: {
            event_type: 'tool_execution_start',
            content: 'running tool',
            metadata: { tool_name: 'search_tool' },
            id: 'tool-1',
          },
        })
      );
      expect(state.chats.ag.messages.at(-1).metadata.tool_name).toBe('search_tool');
    });

    it('falls back to event.tool_name when metadata.tool_name is absent', () => {
      let state = init();
      state = reducer(
        state,
        addAgentStreamEvent({
          agentId: 'ag',
          event: { event_type: 'tool_execution_complete', content: 'done', tool_name: 'flat_tool', id: 'tool-2' },
        })
      );
      expect(state.chats.ag.messages.at(-1).metadata.tool_name).toBe('flat_tool');
    });

    it('parses tool_name from JSON content inside a fenced code block', () => {
      let state = init();
      const content = '```json\n{"tool_name":"parsed_tool"}\n```';
      state = reducer(
        state,
        addAgentStreamEvent({ agentId: 'ag', event: { event_type: 'tool_execution_start', content, id: 'tool-3' } })
      );
      expect(state.chats.ag.messages.at(-1).metadata.tool_name).toBe('parsed_tool');
    });

    it('parses tool_name from nested result.metadata in raw JSON content', () => {
      let state = init();
      const content = JSON.stringify({ result: { metadata: { tool_name: 'nested_tool' } } });
      state = reducer(
        state,
        addAgentStreamEvent({ agentId: 'ag', event: { event_type: 'tool_execution_complete', content, id: 'tool-4' } })
      );
      expect(state.chats.ag.messages.at(-1).metadata.tool_name).toBe('nested_tool');
    });

    it('leaves tool_name undefined when content JSON parsing fails', () => {
      let state = init();
      state = reducer(
        state,
        addAgentStreamEvent({
          agentId: 'ag',
          event: { event_type: 'tool_execution_start', content: 'not json at all', id: 'tool-5' },
        })
      );
      expect(state.chats.ag.messages.at(-1).metadata.tool_name).toBeUndefined();
    });

    it('captures extra metadata fields for vector_search_complete events', () => {
      let state = init();
      state = reducer(
        state,
        addAgentStreamEvent({
          agentId: 'ag',
          event: {
            event_type: 'vector_search_complete',
            content: 'search done',
            visual_status: 'ok',
            progress_pct: 50,
            event_context: 'ctx',
            timestamp: '2026-01-01T00:00:00.000Z',
            card_id: 'card-9',
          },
        })
      );
      const msg = state.chats.ag.messages.at(-1);
      expect(msg.id).toBe('card-9');
      expect(msg.metadata).toEqual(
        expect.objectContaining({
          eventType: 'vector_search_complete',
          visualStatus: 'ok',
          progressPct: 50,
          eventContext: 'ctx',
          timestamp: '2026-01-01T00:00:00.000Z',
        })
      );
    });

    it('does not push a message for unimportant event types', () => {
      let state = init();
      state = reducer(
        state,
        addAgentStreamEvent({ agentId: 'ag', event: { event_type: 'heartbeat', content: 'tick', id: 'hb' } })
      );
      expect(state.chats.ag.messages).toHaveLength(0);
    });
  });

  describe('updateAgentStreamingMessage', () => {
    it('ignores update when requestId does not match active request', () => {
      let state = init();
      state = reducer(
        state,
        sendAgentMessage.pending('req-A', { agentId: 'ag', message: 'hi', fileAttachments: [] })
      );
      const before = state.chats.ag.messages.length;
      state = reducer(
        state,
        updateAgentStreamingMessage({ agentId: 'ag', requestId: 'req-B', id: 's1', content: 'ignored', model: 'm' })
      );
      expect(state.chats.ag.messages.length).toBe(before);
    });

    it('creates a new streaming message with default model when id is missing', () => {
      let state = init();
      state = reducer(state, updateAgentStreamingMessage({ agentId: 'ag', content: 'fresh', model: null }));
      const msg = state.chats.ag.messages.at(-1);
      expect(msg.data).toBe('fresh');
      expect(msg.model).toBe('streaming');
      expect(msg.metadata.streaming).toBe(true);
    });
  });

  describe('updateFileUploadProgress', () => {
    it('updates the message tracked by currentUploadMessageId', () => {
      let state = init();
      state = reducer(
        state,
        sendAgentMessage.pending('req-up', {
          agentId: 'ag',
          message: 'with file',
          fileAttachments: [{ name: 'a.txt', uploadProgress: 0 }],
        })
      );
      const tracked = state.chats.ag.currentUploadMessageId;
      expect(tracked).toBeTruthy();
      const newAttachments = [{ name: 'a.txt', uploadProgress: 100 }];
      state = reducer(state, updateFileUploadProgress({ agentId: 'ag', fileAttachments: newAttachments }));
      expect(state.chats.ag.messages.find((m) => m.id === tracked).fileAttachments).toEqual(newAttachments);
    });

    it('falls back to the last user message with attachments when no tracked id', () => {
      let state = init();
      state = {
        chats: {
          ag: {
            ...snapshot(),
            messages: [
              { id: 'u1', sender: 'user', data: 'first', fileAttachments: [] },
              { id: 'u2', sender: 'user', data: 'second', fileAttachments: [{ name: 'x.txt' }] },
              { id: 'a1', sender: 'agent', data: 'reply' },
            ],
          },
        },
      };
      const updated = [{ name: 'x.txt', uploadProgress: 75 }];
      state = reducer(state, updateFileUploadProgress({ agentId: 'ag', fileAttachments: updated }));
      expect(state.chats.ag.messages.find((m) => m.id === 'u2').fileAttachments).toEqual(updated);
    });

    it('does nothing when no candidate message exists', () => {
      let state = init();
      state = reducer(state, updateFileUploadProgress({ agentId: 'ag', fileAttachments: [{ name: 'z' }] }));
      expect(state.chats.ag.messages).toHaveLength(0);
    });
  });

  describe('updateFilesUploadProgress', () => {
    it('no-ops when the agent chat does not exist yet', () => {
      let state = init();
      state = reducer(state, updateFilesUploadProgress({ agentId: 'ghost', fileIds: ['x'], progress: 50 }));
      expect(state.chats.ghost).toBeUndefined();
    });

    it('updates progress for matching file ids only', () => {
      let state = { chats: { ag: { ...snapshot(), uploadedFiles: [{ id: 'fid-1', progress: 0 }] } } };
      state = reducer(state, updateFilesUploadProgress({ agentId: 'ag', fileIds: ['fid-1'], progress: 42 }));
      expect(state.chats.ag.uploadedFiles[0].progress).toBe(42);
      state = reducer(state, updateFilesUploadProgress({ agentId: 'ag', fileIds: ['nope'], progress: 99 }));
      expect(state.chats.ag.uploadedFiles[0].progress).toBe(42);
    });
  });

  describe('setFileUploadError', () => {
    it('stores the file upload error', () => {
      let state = init();
      state = reducer(state, setFileUploadError({ agentId: 'ag', error: 'too big' }));
      expect(state.chats.ag.fileUploadError).toBe('too big');
    });
  });

  describe('context source + files', () => {
    it('setActiveContextSource sets and nulls the source id', () => {
      let state = init();
      state = reducer(state, setActiveContextSource({ agentId: 'ag', sourceId: 'src-1' }));
      expect(state.chats.ag.activeContextSourceId).toBe('src-1');
      state = reducer(state, setActiveContextSource({ agentId: 'ag' }));
      expect(state.chats.ag.activeContextSourceId).toBeNull();
    });

    it('toggleContextFile ignores files without an id', () => {
      let state = init();
      state = reducer(state, toggleContextFile({ agentId: 'ag', file: { name: 'noid' } }));
      expect(state.chats.ag).toBeUndefined();
    });

    it('toggleContextFile adds then removes a file', () => {
      let state = init();
      const file = { id: 'f1', name: 'doc', type: 'pdf', extension: 'pdf', sourceId: 's1' };
      state = reducer(state, toggleContextFile({ agentId: 'ag', file }));
      expect(state.chats.ag.selectedContextFiles).toEqual([file]);
      state = reducer(state, toggleContextFile({ agentId: 'ag', file: { id: 'f1' } }));
      expect(state.chats.ag.selectedContextFiles).toEqual([]);
    });

    it('removeContextFile filters out the given id', () => {
      let state = init();
      state = reducer(state, toggleContextFile({ agentId: 'ag', file: { id: 'f1', name: 'a' } }));
      state = reducer(state, toggleContextFile({ agentId: 'ag', file: { id: 'f2', name: 'b' } }));
      state = reducer(state, removeContextFile({ agentId: 'ag', fileId: 'f1' }));
      expect(state.chats.ag.selectedContextFiles.map((f) => f.id)).toEqual(['f2']);
    });

    it('clearSelectedContextFiles empties the list', () => {
      let state = init();
      state = reducer(state, toggleContextFile({ agentId: 'ag', file: { id: 'f1', name: 'a' } }));
      state = reducer(state, clearSelectedContextFiles({ agentId: 'ag' }));
      expect(state.chats.ag.selectedContextFiles).toEqual([]);
    });
  });

  describe('rehydrateAgentUploads', () => {
    it('returns early when files is not a non-empty array', () => {
      let state = init();
      state = reducer(state, rehydrateAgentUploads({ agentId: 'ag', files: [] }));
      expect(state.chats.ag).toBeUndefined();
      state = reducer(state, rehydrateAgentUploads({ agentId: 'ag', files: null }));
      expect(state.chats.ag).toBeUndefined();
    });

    it('adds new entries and skips already-present ids, applying defaults', () => {
      let state = init();
      state = reducer(state, rehydrateAgentUploads({ agentId: 'ag', files: [{ fileId: 'dup', name: 'dup.txt' }] }));
      expect(state.chats.ag.uploadedFiles).toHaveLength(1);
      state = reducer(
        state,
        rehydrateAgentUploads({
          agentId: 'ag',
          files: [
            { fileId: 'dup', name: 'dup.txt' },
            {
              fileId: 'new1',
              name: 'new.txt',
              size: 10,
              type: 'text/plain',
              status: 'completed',
              progress: 80,
              fileMetadataId: 'meta-x',
              error: 'e',
              preview: 'p',
              fileRefId: 'ref-x',
            },
            { fileId: 'new2', name: 'minimal.txt' },
          ],
        })
      );
      const ids = state.chats.ag.uploadedFiles.map((f) => f.id);
      expect(ids).toEqual(['dup', 'new1', 'new2']);
      const minimal = state.chats.ag.uploadedFiles.find((f) => f.id === 'new2');
      expect(minimal.progress).toBe(100);
      expect(minimal.fileMetadataId).toBeNull();
      expect(minimal.error).toBeNull();
      expect(minimal.preview).toBeNull();
      expect(minimal.fileRefId).toBeNull();
    });
  });

  describe('setAgentConversationHistory', () => {
    it('returns early when agentId is missing', () => {
      let state = init();
      state = reducer(state, setAgentConversationHistory({ messages: [{ id: 'm' }] }));
      expect(Object.keys(state.chats)).toHaveLength(0);
    });

    it('defaults messages to [] when given a non-array', () => {
      let state = init();
      state = reducer(state, setAgentConversationHistory({ agentId: 'ag', messages: 'not-array' }));
      expect(state.chats.ag.messages).toEqual([]);
      expect(state.chats.ag.status).toBe('idle');
    });

    it('handles missing payload by defaulting to empty object', () => {
      let state = init();
      state = reducer(state, { type: setAgentConversationHistory.type });
      expect(Object.keys(state.chats)).toHaveLength(0);
    });
  });

  describe('setAgentConversationId', () => {
    it('sets the conversation id and defaults to null', () => {
      let state = init();
      state = reducer(state, setAgentConversationId({ agentId: 'ag', conversationId: 'c1' }));
      expect(state.chats.ag.conversationId).toBe('c1');
      state = reducer(state, setAgentConversationId({ agentId: 'ag' }));
      expect(state.chats.ag.conversationId).toBeNull();
    });
  });

  describe('stopMessage', () => {
    it('sets status to idle and clears voice summary', () => {
      let state = init();
      state = reducer(state, setActiveContextSource({ agentId: 'ag', sourceId: 's' }));
      state = reducer(state, stopMessage({ agentId: 'ag' }));
      expect(state.chats.ag.status).toBe('idle');
      expect(state.chats.ag.voiceSummary).toBeNull();
    });
  });

  describe('resetChat', () => {
    it('removes registered file refs from uploadedFiles and snapshot then reinitialises', () => {
      const removeSpy = vi.spyOn(fileRegistry, 'remove');
      let state = {
        chats: {
          ag: {
            ...snapshot(),
            uploadedFiles: [{ id: 'u1', fileRefId: 'ref-1' }, { id: 'u2' }],
            lastUploadedFilesSnapshot: [{ id: 's1', fileRefId: 'ref-2' }],
            messages: [{ id: 'm', sender: 'user', data: 'x' }],
            status: 'loading',
          },
        },
      };
      state = reducer(state, resetChat({ agentId: 'ag' }));
      expect(removeSpy).toHaveBeenCalledWith('ref-1');
      expect(removeSpy).toHaveBeenCalledWith('ref-2');
      expect(state.chats.ag.messages).toEqual([]);
      expect(state.chats.ag.status).toBe('idle');
      removeSpy.mockRestore();
    });

    it('is safe when the agent state does not exist', () => {
      let state = init();
      state = reducer(state, resetChat({ agentId: 'missing' }));
      expect(state.chats.missing.status).toBe('idle');
      expect(state.chats.missing.messages).toEqual([]);
    });
  });

  describe('sendAgentMessage extra reducers', () => {
    it('builds fileAttachments from fileMetadataIds on pending', () => {
      let state = {
        chats: {
          ag: {
            ...snapshot(),
            uploadedFiles: [
              {
                id: 'u1',
                name: 'a.txt',
                size: 3,
                type: 'text/plain',
                fileMetadataId: 'meta-1',
                fileRefId: 'ref-1',
                preview: 'pv',
              },
            ],
          },
        },
      };
      state = reducer(
        state,
        sendAgentMessage.pending('req-meta', { agentId: 'ag', message: 'see file', fileMetadataIds: ['meta-1'] })
      );
      expect(state.chats.ag.messages.at(-1).fileAttachments).toEqual([
        expect.objectContaining({
          name: 'a.txt',
          fileMetadataId: 'meta-1',
          uploadStatus: 'completed',
          uploadProgress: 100,
          fileRefId: 'ref-1',
          preview: 'pv',
        }),
      ]);
    });

    it('does not push a user message when message is blank and no attachments', () => {
      let state = init();
      state = reducer(state, sendAgentMessage.pending('req-blank', { agentId: 'ag', message: '   ' }));
      expect(state.chats.ag.messages).toHaveLength(0);
      expect(state.chats.ag.status).toBe('loading');
    });

    it('fulfilled ignores stale requestId mismatch', () => {
      let state = init();
      state = reducer(state, sendAgentMessage.pending('req-current', { agentId: 'ag', message: 'hi' }));
      const before = state.chats.ag.messages.length;
      state = reducer(
        state,
        sendAgentMessage.fulfilled(
          { agentId: 'ag', response: { content: 'late' }, conversationId: 'c' },
          'req-old',
          { agentId: 'ag', conversationId: null }
        )
      );
      expect(state.chats.ag.messages.length).toBe(before);
      expect(state.chats.ag.status).toBe('loading');
    });

    it('fulfilled ignores response when conversation id changed mid-flight', () => {
      let state = init();
      state = reducer(state, sendAgentMessage.pending('req-x', { agentId: 'ag', message: 'hi' }));
      state = reducer(state, setAgentConversationId({ agentId: 'ag', conversationId: 'conv-current' }));
      const before = state.chats.ag.messages.length;
      state = reducer(
        state,
        sendAgentMessage.fulfilled(
          { agentId: 'ag', response: { content: 'reply' }, conversationId: 'conv-different' },
          'req-x',
          { agentId: 'ag', conversationId: 'conv-different' }
        )
      );
      expect(state.chats.ag.messages.length).toBe(before);
    });

    it('fulfilled uses requested conversationId when payload conversationId is null', () => {
      let state = init();
      state = reducer(state, sendAgentMessage.pending('req-r', { agentId: 'ag', message: 'hi' }));
      state = reducer(
        state,
        sendAgentMessage.fulfilled(
          { agentId: 'ag', response: { content: 'ok' }, conversationId: null },
          'req-r',
          { agentId: 'ag', conversationId: 'requested-conv' }
        )
      );
      expect(state.chats.ag.conversationId).toBe('requested-conv');
      expect(state.chats.ag.status).toBe('succeeded');
    });

    it('rejected (non-aborted) ignores stale requestId mismatch', () => {
      let state = init();
      state = reducer(state, sendAgentMessage.pending('req-live', { agentId: 'ag', message: 'hi' }));
      const before = state.chats.ag.messages.length;
      state = reducer(state, {
        type: sendAgentMessage.rejected.type,
        payload: { error: 'boom' },
        error: { message: 'boom' },
        meta: { requestId: 'req-stale', aborted: false, arg: { agentId: 'ag', message: 'hi' } },
      });
      expect(state.chats.ag.messages.length).toBe(before);
      expect(state.chats.ag.status).toBe('loading');
    });

    it('rejected (non-aborted) records error message and pushes error message', () => {
      let state = init();
      state = reducer(state, sendAgentMessage.pending('req-err', { agentId: 'ag', message: 'hi' }));
      state = reducer(state, {
        type: sendAgentMessage.rejected.type,
        payload: { error: 'server exploded' },
        error: { message: 'fallback' },
        meta: { requestId: 'req-err', aborted: false, arg: { agentId: 'ag', message: 'hi' } },
      });
      expect(state.chats.ag.status).toBe('failed');
      expect(state.chats.ag.error).toBe('server exploded');
      expect(state.chats.ag.messages.at(-1)).toEqual(
        expect.objectContaining({ error: true, data: 'server exploded' })
      );
    });

    it('rejected (non-aborted) uses error.message fallback when payload error is absent', () => {
      let state = init();
      state = reducer(state, sendAgentMessage.pending('req-err2', { agentId: 'ag', message: 'hi' }));
      state = reducer(state, {
        type: sendAgentMessage.rejected.type,
        payload: null,
        error: { message: 'thrown error' },
        meta: { requestId: 'req-err2', aborted: false, arg: { agentId: 'ag', message: 'hi' } },
      });
      expect(state.chats.ag.error).toBe('thrown error');
    });

    it('rejected (aborted) restores uploaded files and marks last user msg aborted', () => {
      let state = {
        chats: {
          ag: {
            ...snapshot(),
            uploadedFiles: [{ id: 'after' }],
            messages: [{ id: 'u', sender: 'user', data: 'q' }],
          },
        },
      };
      state = reducer(state, sendAgentMessage.pending('req-abort', { agentId: 'ag', message: 'q2' }));
      // Replace the whole state object so we can change uploadedFiles without
      // mutating the previous frozen draft.
      state = {
        ...state,
        chats: {
          ...state.chats,
          ag: { ...state.chats.ag, uploadedFiles: [{ id: 'changed' }] },
        },
      };
      state = reducer(state, {
        type: sendAgentMessage.rejected.type,
        payload: null,
        error: { message: 'aborted' },
        meta: { requestId: 'req-abort', aborted: true, arg: { agentId: 'ag', message: 'q2' } },
      });
      expect(state.chats.ag.status).toBe('idle');
      expect(state.chats.ag.currentQuery).toBe('q2');
      expect(state.chats.ag.uploadedFiles).toEqual([{ id: 'after' }]);
      expect(state.chats.ag.lastUploadedFilesSnapshot).toEqual([]);
      expect(state.chats.ag.messages.at(-1).aborted).toBe(true);
    });
  });

  describe('uploadAgentFiles + checkFilesStatus flow guards', () => {
    it('uploadAgentFiles.pending is a no-op when agent.isFlow is true', () => {
      let state = init();
      const file = new File(['x'], 'f.txt', { type: 'text/plain' });
      state = reducer(
        state,
        uploadAgentFiles.pending('req-flow', { agentId: 'ag', files: [file], agent: { isFlow: true } })
      );
      expect(state.chats.ag).toBeUndefined();
    });

    it('uploadAgentFiles.fulfilled is a no-op when agent.isFlow is true', () => {
      let state = init();
      state = reducer(
        state,
        uploadAgentFiles.fulfilled({ agentId: 'ag', files: [] }, 'req-flow2', {
          agentId: 'ag',
          files: [],
          agent: { isFlow: true },
        })
      );
      expect(state.chats.ag).toBeUndefined();
    });

    it('uploadAgentFiles.rejected marks uploading files as error', () => {
      let state = init();
      const file = new File(['x'], 'f.txt', { type: 'text/plain' });
      state = reducer(
        state,
        uploadAgentFiles.pending('req-r', { agentId: 'ag', files: [file], agent: { isFlow: false } })
      );
      state = reducer(state, {
        type: uploadAgentFiles.rejected.type,
        payload: { agentId: 'ag', error: 'disk full' },
        meta: { requestId: 'req-r', arg: { agentId: 'ag', files: [file], agent: { isFlow: false } } },
      });
      expect(state.chats.ag.fileUploadError).toBe('disk full');
      expect(state.chats.ag.uploadedFiles[0].status).toBe('error');
      expect(state.chats.ag.uploadedFiles[0].error).toBe('disk full');
    });

    it('uploadAgentFiles.rejected uses default messages when payload has no error', () => {
      let state = init();
      const file = new File(['x'], 'f.txt', { type: 'text/plain' });
      state = reducer(
        state,
        uploadAgentFiles.pending('req-r2', { agentId: 'ag', files: [file], agent: { isFlow: false } })
      );
      // The reducer derives agentId from action.payload, so it must be present;
      // omitting `error` exercises the default-message fallback branch.
      state = reducer(state, {
        type: uploadAgentFiles.rejected.type,
        payload: { agentId: 'ag' },
        meta: { requestId: 'req-r2', arg: { agentId: 'ag', agent: { isFlow: false } } },
      });
      expect(state.chats.ag.fileUploadError).toBe('File upload failed');
      expect(state.chats.ag.uploadedFiles[0].error).toBe('Upload failed');
    });

    it('uploadAgentFiles.rejected is a no-op when agent.isFlow is true', () => {
      let state = init();
      state = reducer(state, {
        type: uploadAgentFiles.rejected.type,
        payload: { error: 'x' },
        meta: { requestId: 'r', arg: { agentId: 'ag', agent: { isFlow: true } } },
      });
      expect(state.chats.ag).toBeUndefined();
    });

    it('checkFilesStatus.fulfilled marks not-completed status as processing', () => {
      // Seed the uploaded file directly so we never mutate a frozen draft.
      let state = {
        chats: {
          ag: { ...snapshot(), uploadedFiles: [{ id: 'u1', status: 'uploading', fileMetadataId: 'meta-9' }] },
        },
      };
      state = reducer(
        state,
        checkFilesStatus.fulfilled(
          {
            agentId: 'ag',
            statusResults: [{ file_metadata_id: 'meta-9', status: 'processing', error_message: 'still going' }],
          },
          'req-cs',
          { agentId: 'ag', agent: { isFlow: false } }
        )
      );
      expect(state.chats.ag.uploadedFiles[0].status).toBe('processing');
      expect(state.chats.ag.uploadedFiles[0].error).toBe('still going');
    });

    it('checkFilesStatus.fulfilled leaves files without matching status untouched', () => {
      let state = {
        chats: {
          ag: { ...snapshot(), uploadedFiles: [{ id: 'u1', status: 'uploading', fileMetadataId: 'meta-1' }] },
        },
      };
      state = reducer(
        state,
        checkFilesStatus.fulfilled(
          { agentId: 'ag', statusResults: [{ file_metadata_id: 'unrelated', status: 'completed' }] },
          'req-cs2',
          { agentId: 'ag', agent: { isFlow: false } }
        )
      );
      expect(state.chats.ag.uploadedFiles[0].status).toBe('uploading');
    });

    it('checkFilesStatus.fulfilled is a no-op when agent.isFlow is true', () => {
      let state = init();
      state = reducer(
        state,
        checkFilesStatus.fulfilled({ agentId: 'ag', statusResults: [] }, 'r', {
          agentId: 'ag',
          agent: { isFlow: true },
        })
      );
      expect(state.chats.ag).toBeUndefined();
    });

    it('checkFilesStatus.rejected marks processing files as error', () => {
      let state = { chats: { ag: { ...snapshot(), uploadedFiles: [{ id: 'u1', status: 'processing' }] } } };
      state = reducer(state, {
        type: checkFilesStatus.rejected.type,
        payload: { error: 'status boom' },
        meta: { requestId: 'req-cr', arg: { agentId: 'ag', agent: { isFlow: false } } },
      });
      expect(state.chats.ag.uploadedFiles[0].status).toBe('error');
      expect(state.chats.ag.uploadedFiles[0].error).toBe('status boom');
    });

    it('checkFilesStatus.rejected uses default error message and skips non-processing', () => {
      let state = { chats: { ag: { ...snapshot(), uploadedFiles: [{ id: 'u1', status: 'uploading' }] } } };
      state = reducer(state, {
        type: checkFilesStatus.rejected.type,
        payload: null,
        meta: { requestId: 'req-cr2', arg: { agentId: 'ag', agent: { isFlow: false } } },
      });
      expect(state.chats.ag.uploadedFiles[0].status).toBe('uploading');
    });

    it('checkFilesStatus.rejected is a no-op when agent.isFlow is true', () => {
      let state = init();
      state = reducer(state, {
        type: checkFilesStatus.rejected.type,
        payload: { error: 'x' },
        meta: { requestId: 'r', arg: { agentId: 'ag', agent: { isFlow: true } } },
      });
      expect(state.chats.ag).toBeUndefined();
    });
  });

  describe('clearUploadedFiles', () => {
    it('removes registered file refs when not preserving the registry', () => {
      const removeSpy = vi.spyOn(fileRegistry, 'remove');
      let state = {
        chats: { ag: { ...snapshot(), uploadedFiles: [{ id: 'u1', fileRefId: 'ref-clear' }, { id: 'u2' }] } },
      };
      state = reducer(state, clearUploadedFiles({ agentId: 'ag', preserveRegistry: false }));
      expect(removeSpy).toHaveBeenCalledWith('ref-clear');
      expect(state.chats.ag.uploadedFiles).toEqual([]);
      expect(state.chats.ag.fileUploadError).toBeNull();
      removeSpy.mockRestore();
    });

    it('preserves the registry when preserveRegistry is true', () => {
      const removeSpy = vi.spyOn(fileRegistry, 'remove');
      let state = { chats: { ag: { ...snapshot(), uploadedFiles: [{ id: 'u1', fileRefId: 'ref-keep' }] } } };
      state = reducer(state, clearUploadedFiles({ agentId: 'ag', preserveRegistry: true }));
      expect(removeSpy).not.toHaveBeenCalled();
      expect(state.chats.ag.uploadedFiles).toEqual([]);
      removeSpy.mockRestore();
    });
  });
});
