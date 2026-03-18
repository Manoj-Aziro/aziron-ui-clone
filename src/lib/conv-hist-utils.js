import { getAgents, getConversationDetail, getConversationHistory } from '@/services/apiService';
import { queryClient } from './queryUtils';
import { toast } from 'sonner';
import { sortTopFiveConversations } from '@/components/agent/utils';
import { setAgentConversationHistory } from '@/redux/slices/chatSlice';
import { normalizeConversationMessages } from '@/utils/conversation-util';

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
    // If we're not on the Agents page, navigate there so the agent sidebar and chat are visible
    if (typeof currentPath === 'string' && !currentPath.startsWith('/agents')) {
      navigate('/agents');
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    const response = await getConversationDetail(historyItem.id);

    let cachedAgents = queryClient.getQueryData(['agents']);

    if (!cachedAgents) {
      const { data } = await getAgents();

      cachedAgents = Array.isArray(data) ? data : [];
    }

    const cachedAgent = cachedAgents?.find((agent) => agent.id === historyItem.agent_id);

    if (!cachedAgent) {
      return toast.error('Agent associated with this conversation is not available.');
    }

    selectAgent(cachedAgent);

    const conversationData = response?.data ?? response;
    const isAgentMatch = conversationData?.agent_id === historyItem.agent_id;

    if (!conversationData || !isAgentMatch) {
      return toast.error('Conversation not available for this agent.');
    }
    const normalizedMessages = normalizeConversationMessages(conversationData);

    dispatch(
      setAgentConversationHistory({
        agentId: historyItem.agent_id,
        messages: normalizedMessages,
        conversationId: conversationData.id,
      })
    );
  } catch (error) {
    console.error('Failed to load conversation history', error);
    toast.error('Failed to load conversation history.');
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
