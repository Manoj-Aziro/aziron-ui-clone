import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  convertVaultMentions: vi.fn((msg) => msg),
  buildVoiceModeRequestMessage: vi.fn((msg) => `voice:${msg}`),
  extractErrorMessage: vi.fn(() => 'pretty error'),
  isAbortError: vi.fn(() => false),
}));

vi.mock('@/utils/vault-mentions', () => ({
  convertVaultMentions: (...args) => mocks.convertVaultMentions(...args),
}));
vi.mock('@/lib/live-voice-config', () => ({
  buildVoiceModeRequestMessage: (...args) => mocks.buildVoiceModeRequestMessage(...args),
}));
vi.mock('@/utils/chat-error-utils', () => ({
  extractErrorMessage: (...args) => mocks.extractErrorMessage(...args),
  isAbortError: (...args) => mocks.isAbortError(...args),
}));
vi.mock('@/utils/agent-util', () => ({
  resolveAgentStreamContent: () => '',
  resolveAgentStreamEventType: () => 'stream_complete',
  resolveAgentStreamPayload: () => ({}),
}));
vi.mock('../slices/chat/preview-utils', () => ({
  buildDocumentPreviewPayload: vi.fn((x) => x),
  normalizePreviewContent: vi.fn(() => ({ documentData: null })),
}));
vi.mock('@/components/flow-builder/utils', () => ({ generateId: () => 'gid-1' }));
vi.mock('@/lib/backendUrl', () => ({ joinBackendUrl: (p) => p }));
vi.mock('@/utils/mergeStreamText', () => ({ default: (a, b) => `${a}${b}` }));
vi.mock('@/constants/agents-constants', () => ({ EMPTY_RESPONSE_FALLBACK: 'fallback' }));

import { sendAgentMessage } from '../agentMessageThunk';

describe('sendAgentMessage thunk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns rejected payload when fetch throws regular error', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('boom'));

    const action = await sendAgentMessage({ agentId: 'a1', message: 'hello' })(
      vi.fn(),
      () => ({ auth: { token: 't' }, agentChat: { chats: { a1: {} } } }),
      undefined
    );

    expect(action.type).toBe('chat/sendAgentMessage/rejected');
    expect(action.payload).toEqual({ agentId: 'a1', error: 'pretty error' });
    expect(mocks.extractErrorMessage).toHaveBeenCalled();
  });

  it('returns rejected payload with null error on abort errors', async () => {
    mocks.isAbortError.mockReturnValue(true);
    global.fetch = vi.fn().mockRejectedValue(new Error('aborted'));

    const action = await sendAgentMessage({ agentId: 'a2', message: 'hello' })(
      vi.fn(),
      () => ({ auth: { token: 't' }, agentChat: { chats: { a2: {} } } }),
      undefined
    );

    expect(action.type).toBe('chat/sendAgentMessage/rejected');
    expect(action.payload).toEqual({ agentId: 'a2', error: null });
  });
});
