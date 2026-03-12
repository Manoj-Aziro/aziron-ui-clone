import { CONV_HISTORY } from '@/constants';
import { queryClient } from '@/lib/queryUtils';
import { cn } from '@/lib/utils';
import { setAgentConversationHistory } from '@/redux/slices/chatSlice';
import { getConversationDetail, getConversationHistory } from '@/services/apiService';
import { useQuery } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { normalizeConversationMessages, sortTopFiveConversations } from './agent/utils';
import { useAgentSidebar } from './app-layout';
import StateRenderer from './state-renderer';
import { Button } from './ui/button';
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from './ui/sidebar';

async function handleHistorySelect(historyItem, dispatch, selectAgent) {
  if (!historyItem?.id) {
    return;
  }

  try {
    const response = await getConversationDetail(historyItem.id);

    const cachedAgents = queryClient.getQueryData(['agents']);

    const cachedAgent = cachedAgents?.find((agent) => agent.id === historyItem.agent_id);

    selectAgent(cachedAgent);

    const conversationData = response?.data ?? response;
    const isAgentMatch = conversationData?.agent_id === historyItem.agent_id;

    if (!conversationData || !isAgentMatch) {
      throw new Error('Conversation not available for this agent.');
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
  }
}

async function getAndProcessConvHistory() {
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

export default function ConvHistory() {
  const dispatch = useDispatch();

  const { selectAgent } = useAgentSidebar();

  const { state } = useSidebar();

  const {
    data: agntHist,
    isLoading,
    error,
  } = useQuery({
    queryKey: [CONV_HISTORY],
    queryFn: async () => await getAndProcessConvHistory(),
    refetchInterval: 2 * 60 * 1000,
  });

  if (state === 'collapsed') return null;

  return (
    <SidebarGroup className={cn('p-0')}>
      <SidebarGroupLabel>RECENT</SidebarGroupLabel>

      <StateRenderer isLoading={isLoading} error={error}>
        <SidebarMenu className="max-h-48 overflow-y-auto">
          <SidebarMenuItem>
            <SidebarMenuSub>
              {agntHist?.map((hist) => (
                <SidebarMenuSubItem key={hist.id}>
                  <SidebarMenuSubButton asChild className={cn('justify-start bg-transparent')}>
                    <Button
                      variant="outline"
                      className="w-full text-left border-none"
                      onClick={() => handleHistorySelect(hist, dispatch, selectAgent)}
                    >
                      <span className="truncate text-sm">{hist.title}</span>
                    </Button>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
            </SidebarMenuSub>
          </SidebarMenuItem>
        </SidebarMenu>
      </StateRenderer>
    </SidebarGroup>
  );
}
