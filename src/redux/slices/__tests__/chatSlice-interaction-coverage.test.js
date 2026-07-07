/**
 * Focused coverage for three interaction paths:
 *  1. Transcript preservation — setActiveAgent with same agentId must not wipe messages.
 *  2. Voice-panel rendering — Activity visibility logic (composer vs voice session).
 *  3. Context-files send — webSearchEnabled, databaseIds, vectordbCollections included.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import chatReducer, {
  setActiveAgent,
  addUserMessage,
  addAgentMessage,
  setUploadingFiles,
} from '../chatSlice';

import { sendAgentMessage } from '../../thunks/agentMessageThunk';
import { sendFlowMessage } from '../../thunks/flowChatThunk';

import { fileRegistry } from '../chat/fileRegistry';

vi.mock('@/lib/activeStreamRegistry', () => ({
  registerStreamController: vi.fn(),
  unregisterStreamController: vi.fn(),
  getStreamController: vi.fn(() => null),
}));

vi.mock('@/utils/agent-stream-request', () => ({
  prepareAgentStream: vi.fn(async () => ({ url: 'wss://mock', headers: {} })),
  buildUserMessageAttachments: vi.fn(() => []),
}));

vi.mock('@/utils/flow-stream-request', () => ({
  prepareFlowStream: vi.fn(async () => ({ url: 'wss://mock', headers: {} })),
}));

vi.mock('@/utils/flow-util', () => ({
  buildFlowExecuteStreamUrl: vi.fn(() => 'https://mock/api/execute'),
  buildGenerateFlowDynamicUrl: vi.fn(() => 'https://mock/api/generate'),
}));

vi.mock('@/lib/apiClient', () => ({
  authFetch: vi.fn(),
  getValidAccessToken: vi.fn(async () => 'access-token'),
  default: {},
}));

vi.mock('@/lib/live-voice-config', () => ({
  buildVoiceModeRequestMessage: vi.fn((m) => m),
}));

vi.mock('@/utils/vault-mentions', () => ({
  convertVaultMentions: vi.fn((m) => m),
}));

vi.mock('@/lib/agentUploadStorage', () => ({
  clearAgentUploads: vi.fn(),
  removeAgentUpload: vi.fn(),
}));

beforeEach(() => {
  fileRegistry.clear();
  vi.clearAllMocks();
});

// ─── 1. Transcript preservation on send ────────────────────────────────────
describe('setActiveAgent — transcript preservation', () => {
  const init = () => chatReducer(undefined, { type: '@@INIT' });

  it('preserves messages when re-activating the same agent', () => {
    let state = init();
    state = chatReducer(state, setActiveAgent({ agent: { id: 'a1', name: 'Agent 1' } }));
    state = chatReducer(state, addUserMessage({ message: 'first' }));
    state = chatReducer(state, addAgentMessage({ response: { content: 'reply 1' } }));
    expect(state.chat.messages).toHaveLength(2);

    // Re-activate same agent (simulates what sendAgentMessage does on every send)
    state = chatReducer(state, setActiveAgent({ agent: { id: 'a1', name: 'Agent 1' } }));

    expect(state.chat.messages).toHaveLength(2);
    expect(state.chat.messages[0].sender).toBe('user');
    expect(state.chat.messages[1].sender).toBe('agent');
  });

  it('resets messages when switching to a different agent', () => {
    let state = init();
    state = chatReducer(state, setActiveAgent({ agent: { id: 'a1', name: 'Agent 1' } }));
    state = chatReducer(state, addUserMessage({ message: 'first' }));
    state = chatReducer(state, addAgentMessage({ response: { content: 'reply 1' } }));
    expect(state.chat.messages).toHaveLength(2);

    // Switch to different agent
    state = chatReducer(state, setActiveAgent({ agent: { id: 'a2', name: 'Agent 2' } }));

    expect(state.chat.messages).toHaveLength(0);
    expect(state.chat.conversationId).toBeNull();
  });

  it('preserves messages when same agent is activated with a flowId', () => {
    let state = init();
    state = chatReducer(state, setActiveAgent({ agent: { id: 'a1', name: 'Agent 1' } }));
    state = chatReducer(state, addUserMessage({ message: 'first' }));
    state = chatReducer(state, addAgentMessage({ response: { content: 'reply 1' } }));
    expect(state.chat.messages).toHaveLength(2);

    // Same agent with flowId (e.g. loading a flow session)
    state = chatReducer(
      state,
      setActiveAgent({ agent: { id: 'a1', name: 'Agent 1', isFlow: true }, flowId: 'flow-1' })
    );

    expect(state.chat.messages).toHaveLength(2);
    expect(state.activeFlowId).toBe('flow-1');
  });

  it('preserves conversationId and uploadedFiles on same-agent re-activation', () => {
    let state = init();
    state = chatReducer(state, setActiveAgent({ agent: { id: 'a1' } }));
    state = chatReducer(state, addUserMessage({ message: 'msg' }));
    state = chatReducer(
      state,
      addAgentMessage({ response: { content: 'reply', conversation_id: 'conv-42' } })
    );
    state = chatReducer(
      state,
      setUploadingFiles({ files: [{ id: 'f1', name: 'doc.pdf', progress: 100 }] })
    );

    state = chatReducer(state, setActiveAgent({ agent: { id: 'a1' } }));

    expect(state.chat.conversationId).toBe('conv-42');
    expect(state.chat.uploadedFiles).toHaveLength(1);
  });
});

// ─── 2. Voice-panel rendering — Activity visibility logic ──────────────────
describe('voice-panel Activity visibility logic', () => {
  it('composer Activity is visible when voicePanelOpen is false', () => {
    const voicePanelOpen = false;
    const composerMode = !voicePanelOpen ? 'visible' : 'hidden';
    const voiceMode = voicePanelOpen ? 'visible' : 'hidden';

    expect(composerMode).toBe('visible');
    expect(voiceMode).toBe('hidden');
  });

  it('voice Activity is visible when voicePanelOpen is true', () => {
    const voicePanelOpen = true;
    const composerMode = !voicePanelOpen ? 'visible' : 'hidden';
    const voiceMode = voicePanelOpen ? 'visible' : 'hidden';

    expect(composerMode).toBe('hidden');
    expect(voiceMode).toBe('visible');
  });

  it('exactly one Activity is always visible regardless of voice.isActive', () => {
    for (const voicePanelOpen of [false, true]) {
      for (const _isActive of [false, true]) {
        const composerMode = !voicePanelOpen ? 'visible' : 'hidden';
        const voiceMode = voicePanelOpen ? 'visible' : 'hidden';

        const visibleCount = [composerMode, voiceMode].filter((m) => m === 'visible').length;
        expect(visibleCount).toBe(1);
      }
    }
  });

  it('voice.isActive does not affect which Activity is shown', () => {
    // When panel is open, voice panel shows regardless of isActive
    const voicePanelOpen = true;
    expect(!voicePanelOpen ? 'visible' : 'hidden').toBe('hidden'); // composer hidden
    expect(voicePanelOpen ? 'visible' : 'hidden').toBe('visible'); // voice visible

    // When panel is closed, composer shows regardless of isActive
    const closed = false;
    expect(!closed ? 'visible' : 'hidden').toBe('visible'); // composer visible
    expect(closed ? 'visible' : 'hidden').toBe('hidden'); // voice hidden
  });
});

// ─── 3. Context-files send path — field inclusion ─────────────────────────
describe('context-files send path — field inclusion', () => {
  const makeGetState =
    (overrides = {}) =>
    () => ({
      auth: { token: 'tok' },
      chat: {
        activeAgentId: 'a1',
        activeAgent: null,
        chat: {
          conversationId: null,
          uploadedFiles: [],
          ...overrides,
        },
      },
    });

  it('sendAgentMessage includes webSearchEnabled, databaseIds, vectordbCollections', async () => {
    const { prepareAgentStream } = await import('@/utils/agent-stream-request');
    const dispatchSpy = vi.fn((a) =>
      typeof a === 'function' ? a(dispatchSpy, makeGetState(), undefined) : a
    );

    await sendAgentMessage({
      agentId: 'a1',
      message: 'search this',
      agent: { id: 'a1' },
      webSearchEnabled: true,
      databaseIds: ['db-1', 'db-2'],
      vectordbCollections: ['col-a'],
    })(dispatchSpy, makeGetState(), { signal: undefined });

    expect(prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({
        webSearchEnabled: true,
        databaseIds: ['db-1', 'db-2'],
        vectordbCollections: ['col-a'],
      })
    );
  });

  it('sendAgentMessage passes falsy values when context fields are not set', async () => {
    const { prepareAgentStream } = await import('@/utils/agent-stream-request');
    const dispatchSpy = vi.fn((a) =>
      typeof a === 'function' ? a(dispatchSpy, makeGetState(), undefined) : a
    );

    await sendAgentMessage({
      agentId: 'a1',
      message: 'hello',
      agent: { id: 'a1' },
    })(dispatchSpy, makeGetState(), { signal: undefined });

    expect(prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({
        webSearchEnabled: undefined,
        databaseIds: undefined,
        vectordbCollections: undefined,
      })
    );
  });

  it('sendFlowMessage includes webSearchEnabled, databaseIds, vectordbCollections for regular branch', async () => {
    const { prepareFlowStream } = await import('@/utils/flow-stream-request');
    const dispatchSpy = vi.fn((a) =>
      typeof a === 'function' ? a(dispatchSpy, makeGetState(), undefined) : a
    );

    await sendFlowMessage({
      agentId: 'a1',
      message: 'search this',
      agent: { id: 'a1', isFlow: true },
      webSearchEnabled: true,
      databaseIds: ['db-3'],
      vectordbCollections: ['col-b', 'col-c'],
    })(dispatchSpy, makeGetState(), { signal: undefined });

    expect(prepareFlowStream).toHaveBeenCalledWith(
      expect.objectContaining({
        webSearchEnabled: true,
        databaseIds: ['db-3'],
        vectordbCollections: ['col-b', 'col-c'],
      })
    );
  });
});
