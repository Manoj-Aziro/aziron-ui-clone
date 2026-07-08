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
    body: '{"message":"hi","stream":true}',
    streamType: 'agent',
  }),
  buildUserMessageAttachments: vi.fn().mockReturnValue(undefined),
  generateId: vi.fn(() => 'stream-id'),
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

describe('sendAgentMessage streaming setup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.convertVaultMentions.mockImplementation((msg) => msg);
    mocks.buildVoiceModeRequestMessage.mockImplementation((msg) => `voice:${msg}`);
    mocks.prepareAgentStream.mockResolvedValue({
      endpoint: '/api/v1/agents/a1/stream',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"message":"hi","stream":true}',
      streamType: 'agent',
    });
    mocks.buildUserMessageAttachments.mockReturnValue(undefined);
    mocks.generateId.mockReturnValue('stream-id');
  });

  it('sets up stream for regular agent with base endpoint', async () => {
    await run({ agentId: 'a1', message: 'hi' });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ agentId: 'a1', conversationId: null })
    );
    expect(mocks.setActiveStream).toHaveBeenCalled();
  });

  it('sets up stream for knowledge hub agent', async () => {
    const descriptor = {
      endpoint: 'BASE/api/v1/vectordb/khub/chat',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"message":"q"}',
      streamType: 'agent',
    };
    mocks.prepareAgentStream.mockResolvedValue(descriptor);

    const agent = { isKnowledgeHub: true, collectionId: 'col1', fileId: 'f1' };
    const action = await run({
      agentId: 'khub',
      message: 'q',
      agent,
    });

    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ agentId: 'khub', agent })
    );
    expect(mocks.setActiveStream).toHaveBeenCalledWith({
      requestId: 'stream-id',
      streamType: 'agent',
      descriptor,
    });
    expect(action.payload).toEqual({ requestId: 'stream-id', conversationId: null });
  });

  it('sets up stream with existing conversation id', async () => {
    const descriptor = {
      endpoint: 'BASE/api/v1/agents/a2/stream/conv-1',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      streamType: 'agent',
    };
    mocks.prepareAgentStream.mockResolvedValue(descriptor);

    const action = await run(
      { agentId: 'a2', message: 'hi' },
      { state: makeState({ conversationId: 'conv-1' }) }
    );

    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: 'conv-1' })
    );
    expect(action.payload.conversationId).toBe('conv-1');
  });

  it('sets up stream with requested conversation id overriding existing', async () => {
    const action = await run(
      { agentId: 'a3', message: 'hi', conversationId: 'req-conv' },
      { state: makeState({ conversationId: 'old-conv' }) }
    );
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: 'req-conv' })
    );
    expect(action.payload.conversationId).toBe('req-conv');
  });

  it('forwards voice mode and voice summary setup', async () => {
    const dispatch = vi.fn((a) => a);
    await run({ agentId: 'a5', message: 'hi', agent: {}, voiceMode: true }, { dispatch });

    expect(mocks.buildVoiceModeRequestMessage).toHaveBeenCalledWith('hi');
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'voice:hi', voiceMode: true })
    );
  });

  it('includes file metadata ids in stream setup', async () => {
    await run({
      agentId: 'a6',
      message: 'hi',
      fileMetadataIds: ['fm1', 'fm2'],
    });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ fileMetadataIds: ['fm1', 'fm2'] })
    );
  });

  it('includes web search and database config in stream setup', async () => {
    await run({
      agentId: 'a7',
      message: 'search',
      webSearchEnabled: true,
      databaseIds: ['db1'],
      vectordbCollections: ['col1'],
    });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({
        webSearchEnabled: true,
        databaseIds: ['db1'],
        vectordbCollections: ['col1'],
      })
    );
  });

  it('passes token and signal to prepareAgentStream', async () => {
    await run({ agentId: 'a8', message: 'hi' });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({
        token: 'tok',
        signal: expect.any(Object),
      })
    );
  });

  it('fulfills with requestId and conversationId', async () => {
    mocks.generateId.mockReturnValue('my-req-id');
    const action = await run({ agentId: 'a9', message: 'hi' });
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload).toEqual({
      requestId: 'my-req-id',
      conversationId: null,
    });
  });

  it('dispatches setActiveStream with the returned descriptor', async () => {
    const descriptor = {
      endpoint: '/custom/endpoint',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"custom":true}',
      streamType: 'agent',
    };
    mocks.prepareAgentStream.mockResolvedValue(descriptor);

    await run({ agentId: 'a10', message: 'hi' });

    expect(mocks.setActiveStream).toHaveBeenCalledWith({
      requestId: 'stream-id',
      streamType: 'agent',
      descriptor,
    });
  });

  it('registers stream controller before dispatching setActiveStream', async () => {
    const callOrder = [];
    mocks.registerStreamController.mockImplementation(() => callOrder.push('register'));
    mocks.setActiveStream.mockImplementation((payload) => {
      callOrder.push('setActiveStream');
      return { type: 'chat/setActiveStream', payload };
    });

    await run({ agentId: 'a11', message: 'hi' });
    expect(callOrder).toEqual(['register', 'setActiveStream']);
  });

  it('rejects when prepareAgentStream throws', async () => {
    mocks.prepareAgentStream.mockRejectedValue(new Error('prep failed'));
    const action = await run({ agentId: 'a12', message: 'hi' });
    expect(action.type).toBe('chat/sendAgentMessage/rejected');
  });

  it('passes vault keys through to message conversion', async () => {
    await run({ agentId: 'a13', message: '@vault/doc', vaultKeys: ['key1'] });
    expect(mocks.convertVaultMentions).toHaveBeenCalledWith('@vault/doc', ['key1']);
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ message: '@vault/doc' })
    );
  });

  it('combines voice mode with vault mentions correctly', async () => {
    mocks.convertVaultMentions.mockReturnValue('resolved-mention');
    await run({ agentId: 'a14', message: 'raw', voiceMode: true, vaultKeys: ['k1'] });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'voice:resolved-mention', voiceMode: true })
    );
  });

  it('builds file attachments and passes them to addUserMessage', async () => {
    const attachments = [{ name: 'test.pdf', fileMetadataId: 'fm1' }];
    mocks.buildUserMessageAttachments.mockReturnValue(attachments);

    await run({ agentId: 'a15', message: 'hi', fileMetadataIds: ['fm1'] });
    expect(mocks.addUserMessage).toHaveBeenCalledWith({
      message: 'hi',
      fileAttachments: attachments,
    });
  });

  it('does not dispatch addUserMessage for whitespace-only message without files', async () => {
    mocks.buildUserMessageAttachments.mockReturnValue(undefined);
    await run({ agentId: 'a16', message: '   ' });
    expect(mocks.addUserMessage).not.toHaveBeenCalled();
  });
});
