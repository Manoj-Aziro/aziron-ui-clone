import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Mocks for all dependencies of conv-hist-utils.js ---
vi.mock('@/services/apiService', () => ({
  getAgents: vi.fn(),
  getConversationDetail: vi.fn(),
  getConversationHistory: vi.fn(),
}));

vi.mock('../queryUtils', () => ({
  queryClient: {
    getQueryData: vi.fn(),
    setQueryData: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
  },
}));

vi.mock('@/components/agent/utils', () => ({
  sortTopFiveConversations: vi.fn(),
}));

vi.mock('@/redux/slices/agentChatSlice', () => ({
  setAgentConversationHistory: vi.fn((payload) => ({
    type: 'agentChat/setAgentConversationHistory',
    payload,
  })),
}));

vi.mock('@/utils/conversation-util', () => ({
  normalizeConversationMessages: vi.fn(),
}));

import {
  resolveHistorySelection,
  handleHistorySelect,
  getAndProcessConvHistory,
} from '../conv-hist-utils';

import {
  getAgents,
  getConversationDetail,
  getConversationHistory,
} from '@/services/apiService';
import { queryClient } from '../queryUtils';
import { toast } from 'sonner';
import { sortTopFiveConversations } from '@/components/agent/utils';
import { setAgentConversationHistory } from '@/redux/slices/agentChatSlice';
import { normalizeConversationMessages } from '@/utils/conversation-util';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('resolveHistorySelection', () => {
  it('returns null when historyItem has no id', async () => {
    expect(await resolveHistorySelection(null)).toBeNull();
    expect(await resolveHistorySelection(undefined)).toBeNull();
    expect(await resolveHistorySelection({})).toBeNull();
    expect(getConversationDetail).not.toHaveBeenCalled();
  });

  it('throws when no conversation data is returned', async () => {
    getConversationDetail.mockResolvedValue({ data: null });
    await expect(
      resolveHistorySelection({ id: 'c1', agent_id: 'a1' })
    ).rejects.toThrow('Conversation not available for this agent.');
  });

  it('throws when agent id does not match', async () => {
    getConversationDetail.mockResolvedValue({
      data: { id: 'c1', agent_id: 'other' },
    });
    await expect(
      resolveHistorySelection({ id: 'c1', agent_id: 'a1' })
    ).rejects.toThrow('Conversation not available for this agent.');
  });

  it('uses cached agents and resolves selection successfully', async () => {
    const conversationData = { id: 'c1', agent_id: 'a1' };
    getConversationDetail.mockResolvedValue({ data: conversationData });
    const cachedAgents = [{ id: 'a1', name: 'Agent One' }];
    queryClient.getQueryData.mockReturnValue(cachedAgents);
    normalizeConversationMessages.mockReturnValue([{ role: 'user' }]);

    const result = await resolveHistorySelection({ id: 'c1', agent_id: 'a1' });

    expect(getAgents).not.toHaveBeenCalled();
    expect(result).toEqual({
      agent: { id: 'a1', name: 'Agent One' },
      conversationData,
      normalizedMessages: [{ role: 'user' }],
    });
    expect(normalizeConversationMessages).toHaveBeenCalledWith(conversationData);
  });

  it('falls back to response itself when no .data field present', async () => {
    const conversationData = { id: 'c2', agent_id: 'a2' };
    getConversationDetail.mockResolvedValue(conversationData);
    queryClient.getQueryData.mockReturnValue([{ id: 'a2', name: 'Two' }]);
    normalizeConversationMessages.mockReturnValue([]);

    const result = await resolveHistorySelection({ id: 'c2', agent_id: 'a2' });
    expect(result.agent).toEqual({ id: 'a2', name: 'Two' });
    expect(result.conversationData).toBe(conversationData);
  });

  it('fetches agents when cache empty and stores them', async () => {
    const conversationData = { id: 'c1', agent_id: 'a1' };
    getConversationDetail.mockResolvedValue({ data: conversationData });
    queryClient.getQueryData.mockReturnValue(undefined);
    getAgents.mockResolvedValue({ data: [{ id: 'a1', name: 'Fetched' }] });
    normalizeConversationMessages.mockReturnValue([]);

    const result = await resolveHistorySelection({ id: 'c1', agent_id: 'a1' });

    expect(getAgents).toHaveBeenCalledTimes(1);
    expect(queryClient.setQueryData).toHaveBeenCalledWith(
      ['agents'],
      [{ id: 'a1', name: 'Fetched' }]
    );
    expect(result.agent).toEqual({ id: 'a1', name: 'Fetched' });
  });

  it('uses empty array when getAgents returns non-array data', async () => {
    const conversationData = { id: 'c1', agent_id: 'a1' };
    getConversationDetail.mockResolvedValue({ data: conversationData });
    queryClient.getQueryData.mockReturnValue(undefined);
    getAgents.mockResolvedValue({ data: null });
    normalizeConversationMessages.mockReturnValue([]);

    await expect(
      resolveHistorySelection({ id: 'c1', agent_id: 'a1' })
    ).rejects.toThrow('Agent associated with this conversation is not available.');
    expect(queryClient.setQueryData).toHaveBeenCalledWith(['agents'], []);
  });

  it('throws when cached agent not found', async () => {
    const conversationData = { id: 'c1', agent_id: 'a1' };
    getConversationDetail.mockResolvedValue({ data: conversationData });
    queryClient.getQueryData.mockReturnValue([{ id: 'zzz' }]);

    await expect(
      resolveHistorySelection({ id: 'c1', agent_id: 'a1' })
    ).rejects.toThrow('Agent associated with this conversation is not available.');
  });
});

describe('handleHistorySelect', () => {
  let dispatch;
  let selectAgent;
  let navigate;

  beforeEach(() => {
    dispatch = vi.fn();
    selectAgent = vi.fn();
    navigate = vi.fn();
  });

  it('returns early when historyItem has no id', async () => {
    await handleHistorySelect(null, dispatch, selectAgent, navigate, '/agents');
    expect(navigate).not.toHaveBeenCalled();
    expect(getConversationDetail).not.toHaveBeenCalled();
  });

  it('navigates to /agents with pending selection when not on agents path', async () => {
    await handleHistorySelect(
      { id: 'c1', agent_id: 'a1' },
      dispatch,
      selectAgent,
      navigate,
      '/dashboard'
    );

    expect(navigate).toHaveBeenCalledWith('/agents', {
      state: {
        pendingHistorySelection: { id: 'c1', agent_id: 'a1' },
      },
    });
    expect(getConversationDetail).not.toHaveBeenCalled();
  });

  it('resolves and dispatches when already on /agents path', async () => {
    const conversationData = { id: 'c1', agent_id: 'a1' };
    getConversationDetail.mockResolvedValue({ data: conversationData });
    queryClient.getQueryData.mockReturnValue([{ id: 'a1', name: 'Agent' }]);
    normalizeConversationMessages.mockReturnValue([{ role: 'assistant' }]);

    await handleHistorySelect(
      { id: 'c1', agent_id: 'a1' },
      dispatch,
      selectAgent,
      navigate,
      '/agents'
    );

    expect(navigate).not.toHaveBeenCalled();
    expect(selectAgent).toHaveBeenCalledWith({ id: 'a1', name: 'Agent' });
    expect(setAgentConversationHistory).toHaveBeenCalledWith({
      agentId: 'a1',
      messages: [{ role: 'assistant' }],
      conversationId: 'c1',
    });
    expect(dispatch).toHaveBeenCalledWith({
      type: 'agentChat/setAgentConversationHistory',
      payload: {
        agentId: 'a1',
        messages: [{ role: 'assistant' }],
        conversationId: 'c1',
      },
    });
  });

  it('proceeds to resolve when currentPath is not a string', async () => {
    const conversationData = { id: 'c1', agent_id: 'a1' };
    getConversationDetail.mockResolvedValue({ data: conversationData });
    queryClient.getQueryData.mockReturnValue([{ id: 'a1', name: 'Agent' }]);
    normalizeConversationMessages.mockReturnValue([]);

    await handleHistorySelect(
      { id: 'c1', agent_id: 'a1' },
      dispatch,
      selectAgent,
      navigate,
      undefined
    );

    expect(navigate).not.toHaveBeenCalled();
    expect(selectAgent).toHaveBeenCalled();
  });

  it('does not dispatch and toasts when resolution throws (agent mismatch)', async () => {
    getConversationDetail.mockResolvedValue({ data: { id: 'c1', agent_id: 'mismatch' } });

    await handleHistorySelect(
      { id: 'c1', agent_id: 'a1' },
      dispatch,
      selectAgent,
      navigate,
      '/agents'
    );

    expect(dispatch).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Conversation not available for this agent.');
  });

  it('catches errors and shows toast with error message', async () => {
    getConversationDetail.mockRejectedValue(new Error('boom'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await handleHistorySelect(
      { id: 'c1', agent_id: 'a1' },
      dispatch,
      selectAgent,
      navigate,
      '/agents'
    );

    expect(errSpy).toHaveBeenCalledWith(
      'Failed to load conversation history',
      expect.any(Error)
    );
    expect(toast.error).toHaveBeenCalledWith('boom');
    errSpy.mockRestore();
  });

  it('uses default toast message when error has no message', async () => {
    getConversationDetail.mockRejectedValue({});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await handleHistorySelect(
      { id: 'c1', agent_id: 'a1' },
      dispatch,
      selectAgent,
      navigate,
      '/agents'
    );

    expect(toast.error).toHaveBeenCalledWith('Failed to load conversation history.');
    errSpy.mockRestore();
  });
});

describe('getAndProcessConvHistory', () => {
  it('sorts conversations from payload.conversations array', async () => {
    getConversationHistory.mockResolvedValue({
      data: { conversations: [{ id: 1 }, { id: 2 }] },
    });
    sortTopFiveConversations.mockReturnValue([{ id: 1 }]);

    const result = await getAndProcessConvHistory();

    expect(sortTopFiveConversations).toHaveBeenCalledWith([{ id: 1 }, { id: 2 }]);
    expect(result).toEqual([{ id: 1 }]);
  });

  it('uses payload itself when it is an array (no .conversations)', async () => {
    getConversationHistory.mockResolvedValue({ data: [{ id: 3 }] });
    sortTopFiveConversations.mockReturnValue([{ id: 3 }]);

    const result = await getAndProcessConvHistory();

    expect(sortTopFiveConversations).toHaveBeenCalledWith([{ id: 3 }]);
    expect(result).toEqual([{ id: 3 }]);
  });

  it('falls back to response when there is no .data wrapper', async () => {
    getConversationHistory.mockResolvedValue([{ id: 4 }]);
    sortTopFiveConversations.mockReturnValue([{ id: 4 }]);

    await getAndProcessConvHistory();
    expect(sortTopFiveConversations).toHaveBeenCalledWith([{ id: 4 }]);
  });

  it('defaults to empty array when payload is neither shape', async () => {
    getConversationHistory.mockResolvedValue({ data: { foo: 'bar' } });
    sortTopFiveConversations.mockReturnValue([]);

    await getAndProcessConvHistory();
    expect(sortTopFiveConversations).toHaveBeenCalledWith([]);
  });

  it('defaults to empty array when response is null', async () => {
    getConversationHistory.mockResolvedValue(null);
    sortTopFiveConversations.mockReturnValue([]);

    await getAndProcessConvHistory();
    expect(sortTopFiveConversations).toHaveBeenCalledWith([]);
  });
});
