import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  convertVaultMentions: vi.fn((msg) => msg),
  buildVoiceModeRequestMessage: vi.fn((msg) => `voice:${msg}`),
  extractErrorMessage: vi.fn(() => 'pretty error'),
  isAbortError: vi.fn(() => false),
  createAgent: vi.fn(),
  invalidateQueries: vi.fn(),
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
vi.mock('@/constants/agents-constants', () => ({
  AGNTS_KEY: 'agents-key',
  EMPTY_RESPONSE_FALLBACK: 'fallback',
}));
vi.mock('@/services/apiService', () => ({
  createAgent: (...args) => mocks.createAgent(...args),
}));
vi.mock('@/lib/queryUtils', () => ({
  queryClient: { invalidateQueries: (...args) => mocks.invalidateQueries(...args) },
}));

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

  it('includes web search and vector overrides in the stream payload', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({
          read: vi.fn().mockResolvedValueOnce({ done: true }),
        }),
      },
    });

    const action = await sendAgentMessage({
      agentId: 'a3',
      message: 'search this',
      webSearchEnabled: true,
      databaseIds: ['db-1'],
      vectordbCollections: ['col-1', 'col-2'],
    })(vi.fn(), () => ({ auth: { token: 't' }, agentChat: { chats: { a3: {} } } }), undefined);

    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body).toMatchObject({
      message: 'search this',
      stream: true,
      web_search_enabled: true,
      database_ids: ['db-1'],
      vectordb_collections: ['col-1', 'col-2'],
    });
  });

  it('hydrates vectordb_collections from selected database ids when UI sends none', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            collections: [{ id: 'col-a' }, { id: 'col-b' }],
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        body: {
          getReader: () => ({
            read: vi.fn().mockResolvedValueOnce({ done: true }),
          }),
        },
      });

    const action = await sendAgentMessage({
      agentId: 'a4',
      message: 'search this too',
      databaseIds: ['db-1'],
      vectordbCollections: [],
    })(vi.fn(), () => ({ auth: { token: 't' }, agentChat: { chats: { a4: {} } } }), undefined);

    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(global.fetch.mock.calls[0][0]).toBe('/api/v1/vectordb/db-1/collections');

    const body = JSON.parse(global.fetch.mock.calls[1][1].body);
    expect(body).toMatchObject({
      message: 'search this too',
      stream: true,
      database_ids: ['db-1'],
      vectordb_collections: ['col-a', 'col-b'],
    });
  });
});
