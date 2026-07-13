import { beforeEach, describe, expect, it } from 'vitest';

import chatReducer, {
  addAgentMessage,
  addUserMessage,
  resetChat,
  setCurrentQuery,
  setUploadingFiles,
  clearUploadedFiles,
  removeUploadedFile,
  updateFilesUploadProgress,
} from '../chatSlice';
import { fileRegistry } from '../chat/fileRegistry';

describe('chatSlice reducer basics', () => {
  beforeEach(() => {
    fileRegistry.clear();
  });

  it('adds user and agent messages and updates conversation id', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      addUserMessage({ message: 'hello', fileAttachments: [{ name: 'x' }] })
    );
    state = chatReducer(
      state,
      addAgentMessage({
        response: { content: 'world', model: 'gpt', conversation_id: 'conv-1' },
      })
    );

    expect(state.chat.messages).toHaveLength(2);
    expect(state.chat.messages[0].sender).toBe('user');
    expect(state.chat.messages[1].sender).toBe('agent');
    expect(state.chat.conversationId).toBe('conv-1');
    expect(state.chat.status).toBe('succeeded');
  });

  it('preserves draft input when an agent response is added', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });
    state = chatReducer(state, setCurrentQuery('draft typed during response'));

    state = chatReducer(
      state,
      addAgentMessage({
        response: { content: 'world', model: 'gpt', conversation_id: 'conv-1' },
      })
    );

    expect(state.chat.currentQuery).toBe('draft typed during response');
  });

  it('tracks uploaded files and removes registry entries on removal/clear/reset', () => {
    const fileA = new File(['a'], 'a.txt', { type: 'text/plain' });
    const fileB = new File(['b'], 'b.txt', { type: 'text/plain' });
    const refA = fileRegistry.register(fileA, 'ref-a');
    const refB = fileRegistry.register(fileB, 'ref-b');

    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(
      state,
      setUploadingFiles({
        files: [
          { id: 'f1', name: 'a.txt', progress: 0, fileRefId: refA },
          { id: 'f2', name: 'b.txt', progress: 0, fileRefId: refB },
        ],
      })
    );

    state = chatReducer(
      state,
      updateFilesUploadProgress({
        fileIds: ['f1'],
        progress: 60,
      })
    );

    expect(state.chat.uploadedFiles.find((f) => f.id === 'f1').progress).toBe(60);

    state = chatReducer(state, removeUploadedFile({ fileId: 'f1' }));
    expect(fileRegistry.get('ref-a')).toBeNull();
    expect(fileRegistry.get('ref-b')).toBeTruthy();

    state = chatReducer(state, clearUploadedFiles());
    expect(state.chat.uploadedFiles).toEqual([]);
    expect(fileRegistry.get('ref-b')).toBeNull();

    const refC = fileRegistry.register(new File(['c'], 'c.txt', { type: 'text/plain' }), 'ref-c');
    state = chatReducer(
      state,
      setUploadingFiles({
        files: [{ id: 'f3', name: 'c.txt', progress: 0, fileRefId: refC }],
      })
    );

    state = chatReducer(state, resetChat());
    expect(state.chat.messages).toEqual([]);
    expect(fileRegistry.get('ref-c')).toBeNull();
  });

  it('resets chat state via resetChat', () => {
    let state = chatReducer(undefined, { type: '@@INIT' });

    state = chatReducer(state, addUserMessage({ message: 'test' }));
    expect(state.chat.messages).toHaveLength(1);

    state = chatReducer(state, resetChat());
    expect(state.chat.messages).toHaveLength(0);
    expect(state.chat.status).toBe('idle');
    expect(state.chat.conversationId).toBeNull();
  });
});
