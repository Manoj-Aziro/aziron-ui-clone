import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAgents: vi.fn(),
  getConversationDetail: vi.fn(),
  getConversationHistory: vi.fn(),
  getQueryData: vi.fn(),
  setQueryData: vi.fn(),
  toastError: vi.fn(),
  sortTopFiveConversations: vi.fn((x) => x),
  setAgentConversationHistory: vi.fn((p) => ({ type: 'agentChat/setHistory', payload: p })),
  normalizeConversationMessages: vi.fn(() => [{ id: 'm1' }]),
}));

vi.mock('@/services/apiService', () => ({
  getAgents: (...a) => mocks.getAgents(...a),
  getConversationDetail: (...a) => mocks.getConversationDetail(...a),
  getConversationHistory: (...a) => mocks.getConversationHistory(...a),
}));

vi.mock('../queryUtils', () => ({
  queryClient: {
    getQueryData: (...a) => mocks.getQueryData(...a),
    setQueryData: (...a) => mocks.setQueryData(...a),
  },
}));

vi.mock('sonner', () => ({ toast: { error: (...a) => mocks.toastError(...a) } }));

vi.mock('@/components/agent/utils', () => ({
  sortTopFiveConversations: (...a) => mocks.sortTopFiveConversations(...a),
}));

vi.mock('@/redux/slices/agentChatSlice', () => ({
  setAgentConversationHistory: (...a) => mocks.setAgentConversationHistory(...a),
}));

vi.mock('@/utils/conversation-util', () => ({
  normalizeConversationMessages: (...a) => mocks.normalizeConversationMessages(...a),
}));

import {
  resolveHistorySelection,
  handleHistorySelect,
  getAndProcessConvHistory,
} from '../conv-hist-utils';

describe('resolveHistorySelection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.normalizeConversationMessages.mockReturnValue([{ id: 'm1' }]);
  });

  it('returns null when the history item has no id', async () => {
    await expect(resolveHistorySelection(null)).resolves.toBeNull();
    await expect(resolveHistorySelection({})).resolves.toBeNull();
  });

  it('throws when the conversation agent does not match', async () => {
    mocks.getConversationDetail.mockResolvedValue({ data: { agent_id: 'other' } });
    await expect(resolveHistorySelection({ id: 'c1', agent_id: 'a1' })).rejects.toThrow(
      'Conversation not available for this agent.'
    );
  });

  it('throws when conversation data is missing', async () => {
    mocks.getConversationDetail.mockResolvedValue({ data: null });
    await expect(resolveHistorySelection({ id: 'c1', agent_id: 'a1' })).rejects.toThrow(
      'Conversation not available for this agent.'
    );
  });

  it('uses cached agents when present', async () => {
    mocks.getConversationDetail.mockResolvedValue({ data: { id: 'c1', agent_id: 'a1' } });
    mocks.getQueryData.mockReturnValue([{ id: 'a1', name: 'Agent One' }]);

    const result = await resolveHistorySelection({ id: 'c1', agent_id: 'a1' });

    expect(mocks.getAgents).not.toHaveBeenCalled();
    expect(result.agent).toEqual({ id: 'a1', name: 'Agent One' });
    expect(result.normalizedMessages).toEqual([{ id: 'm1' }]);
    expect(result.conversationData).toEqual({ id: 'c1', agent_id: 'a1' });
  });

  it('fetches agents and caches them when cache is empty', async () => {
    mocks.getConversationDetail.mockResolvedValue({ id: 'c1', agent_id: 'a2' });
    mocks.getQueryData.mockReturnValue(undefined);
    mocks.getAgents.mockResolvedValue({ data: [{ id: 'a2' }] });

    const result = await resolveHistorySelection({ id: 'c1', agent_id: 'a2' });

    expect(mocks.getAgents).toHaveBeenCalled();
    expect(mocks.setQueryData).toHaveBeenCalledWith(['agents'], [{ id: 'a2' }]);
    expect(result.agent).toEqual({ id: 'a2' });
  });

  it('falls back to an empty agents array when getAgents returns non-array data', async () => {
    mocks.getConversationDetail.mockResolvedValue({ id: 'c1', agent_id: 'a3' });
    mocks.getQueryData.mockReturnValue(undefined);
    mocks.getAgents.mockResolvedValue({ data: null });

    await expect(resolveHistorySelection({ id: 'c1', agent_id: 'a3' })).rejects.toThrow(
      'Agent associated with this conversation is not available.'
    );
    expect(mocks.setQueryData).toHaveBeenCalledWith(['agents'], []);
  });

  it('throws when the matching agent is not in the cache', async () => {
    mocks.getConversationDetail.mockResolvedValue({ id: 'c1', agent_id: 'a1' });
    mocks.getQueryData.mockReturnValue([{ id: 'different' }]);
    await expect(resolveHistorySelection({ id: 'c1', agent_id: 'a1' })).rejects.toThrow(
      'Agent associated with this conversation is not available.'
    );
  });
});

describe('handleHistorySelect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.normalizeConversationMessages.mockReturnValue([{ id: 'm1' }]);
  });

  it('returns early without an id', async () => {
    const navigate = vi.fn();
    await handleHistorySelect(null, vi.fn(), vi.fn(), navigate, '/x');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('navigates to /agents with pending selection when not already on /agents', async () => {
    const navigate = vi.fn();
    await handleHistorySelect(
      { id: 'c1', agent_id: 'a1' },
      vi.fn(),
      vi.fn(),
      navigate,
      '/dashboard'
    );
    expect(navigate).toHaveBeenCalledWith('/agents', {
      state: { pendingHistorySelection: { id: 'c1', agent_id: 'a1' } },
    });
  });

  it('selects agent and dispatches history when on /agents', async () => {
    mocks.getConversationDetail.mockResolvedValue({ data: { id: 'c1', agent_id: 'a1' } });
    mocks.getQueryData.mockReturnValue([{ id: 'a1', name: 'A' }]);
    const dispatch = vi.fn();
    const selectAgent = vi.fn();
    const navigate = vi.fn();

    await handleHistorySelect(
      { id: 'c1', agent_id: 'a1' },
      dispatch,
      selectAgent,
      navigate,
      '/agents'
    );

    expect(navigate).not.toHaveBeenCalled();
    expect(selectAgent).toHaveBeenCalledWith({ id: 'a1', name: 'A' });
    expect(mocks.setAgentConversationHistory).toHaveBeenCalledWith({
      agentId: 'a1',
      messages: [{ id: 'm1' }],
      conversationId: 'c1',
    });
    expect(dispatch).toHaveBeenCalled();
  });

  it('proceeds when currentPath is not a string', async () => {
    mocks.getConversationDetail.mockResolvedValue({ data: { id: 'c1', agent_id: 'a1' } });
    mocks.getQueryData.mockReturnValue([{ id: 'a1' }]);
    const selectAgent = vi.fn();
    await handleHistorySelect(
      { id: 'c1', agent_id: 'a1' },
      vi.fn(),
      selectAgent,
      vi.fn(),
      undefined
    );
    expect(selectAgent).toHaveBeenCalled();
  });

  it('toasts on error during selection', async () => {
    mocks.getConversationDetail.mockResolvedValue({ data: { agent_id: 'mismatch' } });
    await handleHistorySelect({ id: 'c1', agent_id: 'a1' }, vi.fn(), vi.fn(), vi.fn(), '/agents');
    expect(mocks.toastError).toHaveBeenCalledWith('Conversation not available for this agent.');
  });

  it('toasts a default message when the error has no message', async () => {
    mocks.getConversationDetail.mockRejectedValue({});
    await handleHistorySelect({ id: 'c1', agent_id: 'a1' }, vi.fn(), vi.fn(), vi.fn(), '/agents');
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load conversation history.');
  });
});

describe('getAndProcessConvHistory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sortTopFiveConversations.mockImplementation((x) => x);
  });

  it('reads conversations from response.data.conversations', async () => {
    mocks.getConversationHistory.mockResolvedValue({ data: { conversations: [{ id: '1' }] } });
    const result = await getAndProcessConvHistory();
    expect(mocks.sortTopFiveConversations).toHaveBeenCalledWith([{ id: '1' }]);
    expect(result).toEqual([{ id: '1' }]);
  });

  it('reads conversations from a bare array payload', async () => {
    mocks.getConversationHistory.mockResolvedValue([{ id: '2' }]);
    await getAndProcessConvHistory();
    expect(mocks.sortTopFiveConversations).toHaveBeenCalledWith([{ id: '2' }]);
  });

  it('defaults to an empty array for an unexpected payload shape', async () => {
    mocks.getConversationHistory.mockResolvedValue({ data: { foo: 'bar' } });
    await getAndProcessConvHistory();
    expect(mocks.sortTopFiveConversations).toHaveBeenCalledWith([]);
  });
});
