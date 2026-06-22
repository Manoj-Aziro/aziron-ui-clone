import { getAgents, getConversationDetail, getConversationHistory } from '@/services/apiService';
import { queryClient } from './queryUtils';
import { toast } from 'sonner';
import { sortTopFiveConversations } from '@/components/agent/utils';
import { setAgentConversationHistory } from '@/redux/slices/agentChatSlice';
import { normalizeConversationMessages } from '@/utils/conversation-util';

export async function resolveHistorySelection(historyItem) {
  if (!historyItem?.id) {
    return null;
  }

  const response = await getConversationDetail(historyItem.id);
  const conversationData = response?.data ?? response;
  const isAgentMatch = conversationData?.agent_id === historyItem.agent_id;

  if (!conversationData || !isAgentMatch) {
    throw new Error('Conversation not available for this agent.');
  }

  let cachedAgents = queryClient.getQueryData(['agents']);

  if (!cachedAgents) {
    const { data } = await getAgents();

    cachedAgents = Array.isArray(data) ? data : [];
    queryClient.setQueryData(['agents'], cachedAgents);
  }

  const cachedAgent = cachedAgents.find((agent) => agent.id === historyItem.agent_id);

  if (!cachedAgent) {
    throw new Error('Agent associated with this conversation is not available.');
  }

  const normalizedMessages = normalizeConversationMessages(conversationData);

  return {
    agent: cachedAgent,
    conversationData,
    normalizedMessages,
  };
}

export async function handleHistorySelect(
  historyItem,
  dispatch,
  selectAgent,
  navigate,
  currentPath
) {
  if (!historyItem?.id) {
    return;
  }

  try {
    if (typeof currentPath === 'string' && !currentPath.startsWith('/agents')) {
      navigate('/agents', {
        state: {
          pendingHistorySelection: {
            id: historyItem.id,
            agent_id: historyItem.agent_id,
          },
        },
      });
      return;
    }

    const selection = await resolveHistorySelection(historyItem);

    if (!selection) {
      return;
    }

    selectAgent(selection.agent);

    dispatch(
      setAgentConversationHistory({
        agentId: historyItem.agent_id,
        messages: selection.normalizedMessages,
        conversationId: selection.conversationData.id,
      })
    );
  } catch (error) {
    console.error('Failed to load conversation history', error);
    toast.error(error?.message || 'Failed to load conversation history.');
  }
}

export async function getAndProcessConvHistory() {
  const response = await getConversationHistory();
  const payload = response?.data ?? response;
  const conversationsData = Array.isArray(payload?.conversations)
    ? payload.conversations
    : Array.isArray(payload)
      ? payload
      : [];

  const newSorted = sortTopFiveConversations(conversationsData);

  return newSorted;
}
