import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  convertVaultMentions: vi.fn((msg) => msg),
  buildVoiceModeRequestMessage: vi.fn((msg) => `voice:${msg}`),
  setActiveAgent: vi.fn((payload) => ({ type: 'chat/setActiveAgent', payload })),
  addUserMessage: vi.fn((payload) => ({ type: 'chat/addUserMessage', payload })),
  setActiveStream: vi.fn((payload) => ({ type: 'chat/setActiveStream', payload })),
  registerStreamController: vi.fn(),
  prepareAgentStream: vi.fn().mockResolvedValue({
    endpoint: '/api/v1/agents/a1/stream',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    streamType: 'agent',
  }),
  buildUserMessageAttachments: vi.fn().mockReturnValue(undefined),
  generateId: vi.fn(() => 'gen-id'),
}));

vi.mock('@/utils/vault-mentions', () => ({
  convertVaultMentions: (...args) => mocks.convertVaultMentions(...args),
}));
vi.mock('@/lib/live-voice-config', () => ({
  buildVoiceModeRequestMessage: (...args) => mocks.buildVoiceModeRequestMessage(...args),
}));
vi.mock('@/redux/slices/chatSlice', () => ({
  setActiveAgent: (...args) => mocks.setActiveAgent(...args),
  addUserMessage: (...args) => mocks.addUserMessage(...args),
  setActiveStream: (...args) => mocks.setActiveStream(...args),
}));
vi.mock('@/lib/activeStreamRegistry', () => ({
  registerStreamController: (...args) => mocks.registerStreamController(...args),
}));
vi.mock('@/utils/agent-stream-request', () => ({
  prepareAgentStream: (...args) => mocks.prepareAgentStream(...args),
  buildUserMessageAttachments: (...args) => mocks.buildUserMessageAttachments(...args),
}));
vi.mock('@/components/flow-builder/utils', () => ({
  generateId: (...args) => mocks.generateId(...args),
}));

import { sendAgentMessage } from '../agentMessageThunk';

const makeState = (overrides = {}) => ({
  auth: { token: 'tok' },
  chat: {
    activeAgentId: 'a1',
    chat: {
      conversationId: null,
      uploadedFiles: [],
      ...overrides,
    },
  },
});

const run = (arg, { dispatch = vi.fn((a) => a), state } = {}) =>
  sendAgentMessage(arg)(dispatch, () => state ?? makeState(), undefined);

describe('sendAgentMessage thunk - coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.convertVaultMentions.mockImplementation((msg) => msg);
    mocks.buildVoiceModeRequestMessage.mockImplementation((msg) => `voice:${msg}`);
    mocks.prepareAgentStream.mockResolvedValue({
      endpoint: '/api/v1/agents/a1/stream',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      streamType: 'agent',
    });
    mocks.buildUserMessageAttachments.mockReturnValue(undefined);
    mocks.generateId.mockReturnValue('gen-id');
  });

  it('handles null conversationId in state', async () => {
    const action = await run(
      { agentId: 'a1', message: 'hi' },
      { state: makeState({ conversationId: null }) }
    );
    expect(action.payload.conversationId).toBeNull();
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: null })
    );
  });

  it('defaults uploadedFiles to empty array when missing from state', async () => {
    await run({ agentId: 'a1', message: 'hi' });
    expect(mocks.buildUserMessageAttachments).toHaveBeenCalledWith({
      uploadedFiles: [],
      fileAttachments: null,
      fileMetadataIds: null,
    });
  });

  it('passes uploadedFiles from state to buildUserMessageAttachments', async () => {
    const uploadedFiles = [{ name: 'doc.pdf', fileMetadataId: 'fm1' }];
    await run(
      { agentId: 'a1', message: 'hi', fileMetadataIds: ['fm1'] },
      { state: makeState({ uploadedFiles }) }
    );
    expect(mocks.buildUserMessageAttachments).toHaveBeenCalledWith({
      uploadedFiles,
      fileAttachments: null,
      fileMetadataIds: ['fm1'],
    });
  });

  it('passes fileAttachments when provided', async () => {
    const fileAttachments = [{ name: 'a.pdf' }];
    await run({ agentId: 'a1', message: 'hi', fileAttachments });
    expect(mocks.buildUserMessageAttachments).toHaveBeenCalledWith({
      uploadedFiles: [],
      fileAttachments,
      fileMetadataIds: null,
    });
  });

  it('forwards fileMetadataIds to prepareAgentStream', async () => {
    await run({ agentId: 'a1', message: 'hi', fileMetadataIds: ['fm1', 'fm2'] });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ fileMetadataIds: ['fm1', 'fm2'] })
    );
  });

  it('forwards webSearchEnabled to prepareAgentStream', async () => {
    await run({ agentId: 'a1', message: 'hi', webSearchEnabled: true });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ webSearchEnabled: true })
    );
  });

  it('forwards databaseIds to prepareAgentStream', async () => {
    await run({ agentId: 'a1', message: 'hi', databaseIds: ['db1', 'db2'] });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ databaseIds: ['db1', 'db2'] })
    );
  });

  it('forwards vectordbCollections to prepareAgentStream', async () => {
    await run({ agentId: 'a1', message: 'hi', vectordbCollections: ['col1'] });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ vectordbCollections: ['col1'] })
    );
  });

  it('forwards vaultKeys to convertVaultMentions', async () => {
    await run({ agentId: 'a1', message: 'hi @vault', vaultKeys: ['vk1', 'vk2'] });
    expect(mocks.convertVaultMentions).toHaveBeenCalledWith('hi @vault', ['vk1', 'vk2']);
  });

  it('applies both vault mentions and voice mode transforms', async () => {
    mocks.convertVaultMentions.mockReturnValue('vault-converted');
    await run({ agentId: 'a1', message: 'raw @vault', voiceMode: true, vaultKeys: ['k1'] });
    expect(mocks.convertVaultMentions).toHaveBeenCalledWith('raw @vault', ['k1']);
    expect(mocks.buildVoiceModeRequestMessage).toHaveBeenCalledWith('vault-converted');
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'voice:vault-converted' })
    );
  });

  it('generates unique requestId via generateId', async () => {
    mocks.generateId.mockReturnValueOnce('id-1');
    const r1 = await run({ agentId: 'a1', message: 'hi' });
    expect(r1.payload.requestId).toBe('id-1');

    mocks.generateId.mockReturnValueOnce('id-2');
    const r2 = await run({ agentId: 'a2', message: 'hi' });
    expect(r2.payload.requestId).toBe('id-2');
  });

  it('calls registerStreamController with the requestId and an AbortController', async () => {
    await run({ agentId: 'a1', message: 'hi' });
    expect(mocks.registerStreamController).toHaveBeenCalledTimes(1);
    expect(mocks.registerStreamController).toHaveBeenCalledWith(
      'gen-id',
      expect.any(AbortController)
    );
  });

  it('returns rejected payload when prepareAgentStream rejects', async () => {
    mocks.prepareAgentStream.mockRejectedValueOnce(new Error('network'));
    const action = await run({ agentId: 'a1', message: 'hi' });
    expect(action.type).toBe('chat/sendAgentMessage/rejected');
  });

  it('does not dispatch addUserMessage when both message and fileAttachments are falsy', async () => {
    mocks.buildUserMessageAttachments.mockReturnValue(undefined);
    await run({ agentId: 'a1', message: '   ' });
    expect(mocks.addUserMessage).not.toHaveBeenCalled();
  });

  it('dispatches addUserMessage when message has content even without files', async () => {
    await run({ agentId: 'a1', message: 'real message' });
    expect(mocks.addUserMessage).toHaveBeenCalledTimes(1);
    expect(mocks.addUserMessage).toHaveBeenCalledWith({
      message: 'real message',
      fileAttachments: undefined,
    });
  });

  it('passes the agent object to setActiveAgent', async () => {
    const agent = { id: 'a1', name: 'Agent 1', isKnowledgeHub: false };
    await run({ agentId: 'a1', message: 'hi', agent });
    expect(mocks.setActiveAgent).toHaveBeenCalledWith({ agent });
  });

  it('forwards all params to prepareAgentStream in the correct order', async () => {
    const agent = { id: 'a99' };
    await run({
      agentId: 'a99',
      message: 'go',
      agent,
      fileMetadataIds: ['m1'],
      voiceMode: true,
      webSearchEnabled: false,
      databaseIds: ['d1'],
      vectordbCollections: ['c1'],
      conversationId: 'conv-x',
    });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith({
      agentId: 'a99',
      agent,
      message: 'voice:go',
      fileMetadataIds: ['m1'],
      voiceMode: true,
      webSearchEnabled: false,
      databaseIds: ['d1'],
      vectordbCollections: ['c1'],
      conversationId: 'conv-x',
      token: 'tok',
      signal: expect.any(Object),
    });
  });

  it('skips voice mode when voiceMode is false/undefined', async () => {
    await run({ agentId: 'a1', message: 'hi' });
    expect(mocks.buildVoiceModeRequestMessage).not.toHaveBeenCalled();
  });

  it('defaults _files and _fileAttachments to null when not provided', async () => {
    await run({ agentId: 'a1', message: 'hi' });
    expect(mocks.buildUserMessageAttachments).toHaveBeenCalledWith(
      expect.objectContaining({
        fileAttachments: null,
        fileMetadataIds: null,
      })
    );
  });

  it('uses token from auth state', async () => {
    const state = {
      auth: { token: 'special-token' },
      chat: { activeAgentId: 'a1', chat: { conversationId: null, uploadedFiles: [] } },
    };
    await run({ agentId: 'a1', message: 'hi' }, { state });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ token: 'special-token' })
    );
  });
});
