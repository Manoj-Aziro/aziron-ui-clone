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
    body: JSON.stringify({ message: 'test', stream: true }),
    streamType: 'agent',
  }),
  buildUserMessageAttachments: vi.fn().mockReturnValue(undefined),
  generateId: vi.fn(() => 'gid-1'),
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

describe('sendAgentMessage thunk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prepareAgentStream.mockResolvedValue({
      endpoint: '/api/v1/agents/a1/stream',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'test', stream: true }),
      streamType: 'agent',
    });
    mocks.buildUserMessageAttachments.mockReturnValue(undefined);
  });

  it('dispatches setActiveAgent with the agent', async () => {
    const agent = { id: 'a1', name: 'Test Agent' };
    await run({ agentId: 'a1', message: 'hi', agent });
    expect(mocks.setActiveAgent).toHaveBeenCalledWith({ agent });
  });

  it('dispatches addUserMessage with the message', async () => {
    await run({ agentId: 'a1', message: 'hello world' });
    expect(mocks.addUserMessage).toHaveBeenCalledWith({
      message: 'hello world',
      fileAttachments: undefined,
    });
  });

  it('calls prepareAgentStream with correct parameters', async () => {
    const agent = { id: 'a1' };
    await run({
      agentId: 'a1',
      message: 'test msg',
      agent,
      fileMetadataIds: ['fm1'],
      voiceMode: false,
      webSearchEnabled: true,
      databaseIds: ['db1'],
      vectordbCollections: ['col1'],
    });
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith({
      agentId: 'a1',
      agent,
      message: 'test msg',
      fileMetadataIds: ['fm1'],
      voiceMode: false,
      webSearchEnabled: true,
      databaseIds: ['db1'],
      vectordbCollections: ['col1'],
      conversationId: null,
      token: 'tok',
      signal: expect.any(Object),
    });
  });

  it('dispatches setActiveStream with the descriptor', async () => {
    const descriptor = {
      endpoint: '/api/v1/agents/a1/stream',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"msg":"hi"}',
      streamType: 'agent',
    };
    mocks.prepareAgentStream.mockResolvedValue(descriptor);

    await run({ agentId: 'a1', message: 'hi' });

    expect(mocks.setActiveStream).toHaveBeenCalledWith({
      requestId: 'gid-1',
      streamType: 'agent',
      descriptor,
    });
  });

  it('registers the stream controller', async () => {
    await run({ agentId: 'a1', message: 'hi' });
    expect(mocks.registerStreamController).toHaveBeenCalledWith('gid-1', expect.any(Object));
  });

  it('returns requestId and conversationId on success', async () => {
    const action = await run({ agentId: 'a1', message: 'hi' });
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload).toEqual({
      requestId: 'gid-1',
      conversationId: null,
    });
  });

  it('uses requested conversationId over existing one', async () => {
    const action = await run(
      { agentId: 'a1', message: 'hi', conversationId: 'req-conv' },
      { state: makeState({ conversationId: 'existing-conv' }) }
    );
    expect(action.payload.conversationId).toBe('req-conv');
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: 'req-conv' })
    );
  });

  it('uses existing conversationId when none requested', async () => {
    const action = await run(
      { agentId: 'a1', message: 'hi' },
      { state: makeState({ conversationId: 'existing-conv' }) }
    );
    expect(action.payload.conversationId).toBe('existing-conv');
  });

  it('applies voice mode transform to the message', async () => {
    await run({ agentId: 'a1', message: 'raw', voiceMode: true });
    expect(mocks.buildVoiceModeRequestMessage).toHaveBeenCalledWith('raw');
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'voice:raw', voiceMode: true })
    );
  });

  it('converts vault mentions in the message', async () => {
    mocks.convertVaultMentions.mockReturnValue('converted msg');
    await run({ agentId: 'a1', message: '@vault/file', vaultKeys: ['k1'] });
    expect(mocks.convertVaultMentions).toHaveBeenCalledWith('@vault/file', ['k1']);
    expect(mocks.prepareAgentStream).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'converted msg' })
    );
  });

  it('passes file attachments from buildUserMessageAttachments', async () => {
    const fileAttachments = [{ name: 'test.pdf', fileMetadataId: 'fm1' }];
    mocks.buildUserMessageAttachments.mockReturnValue(fileAttachments);

    await run({ agentId: 'a1', message: 'hi', fileMetadataIds: ['fm1'] });
    expect(mocks.addUserMessage).toHaveBeenCalledWith({
      message: 'hi',
      fileAttachments,
    });
  });

  it('does not dispatch addUserMessage when message is empty and no file attachments', async () => {
    mocks.buildUserMessageAttachments.mockReturnValue(undefined);
    await run({ agentId: 'a1', message: '' });
    expect(mocks.addUserMessage).not.toHaveBeenCalled();
  });

  it('dispatches addUserMessage when message is empty but file attachments exist', async () => {
    const fileAttachments = [{ name: 'file.pdf' }];
    mocks.buildUserMessageAttachments.mockReturnValue(fileAttachments);
    await run({ agentId: 'a1', message: '', fileMetadataIds: ['fm1'] });
    expect(mocks.addUserMessage).toHaveBeenCalledWith({
      message: '',
      fileAttachments,
    });
  });

  it('returns rejected payload when prepareAgentStream throws', async () => {
    mocks.prepareAgentStream.mockRejectedValue(new Error('stream prep failed'));

    const action = await run({ agentId: 'a1', message: 'hi' });
    expect(action.type).toBe('chat/sendAgentMessage/rejected');
  });
});
