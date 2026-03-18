import { CONV_HISTORY } from '@/constants';
import { queryClient } from '@/lib/queryUtils';
import { cn } from '@/lib/utils';
import { setAgentConversationHistory } from '@/redux/slices/chatSlice';
import { getConversationDetail, getConversationHistory } from '@/services/apiService';
import { useQuery } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { normalizeConversationMessages, sortTopFiveConversations } from './agent/utils';
import { useAgentSidebar } from './app-layout';
import StateRenderer from './state-renderer';
import { Button } from './ui/button';
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from './ui/sidebar';
import { HistoryIcon } from 'lucide-react';

async function handleHistorySelect(historyItem, dispatch, selectAgent, navigate, currentPath) {
  if (!historyItem?.id) {
    return;
  }

  try {
    // If we're not on the Agents page, navigate there so the agent sidebar and chat are visible
    if (typeof currentPath === 'string' && !currentPath.startsWith('/agents')) {
      navigate('/agents');
    }

    await new Promise((resolve) => setTimeout(resolve, 300));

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
  const navigate = useNavigate();
  const { pathname } = useLocation();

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
      <SidebarGroupLabel>
        <span>
          <HistoryIcon />
        </span>
        RECENT
      </SidebarGroupLabel>

      <StateRenderer isLoading={isLoading} error={error}>
        <SidebarMenu className="max-h-48 overflow-y-auto">
          <SidebarMenuItem>
            {agntHist?.map((hist) => (
              <SidebarMenuSubItem key={hist.id}>
                <SidebarMenuSubButton asChild className={cn('justify-start bg-transparent')}>
                  <Button
                    variant="outline"
                    className="w-full text-left border-none"
                    onClick={() =>
                      handleHistorySelect(hist, dispatch, selectAgent, navigate, pathname)
                    }
                  >
                    <span className="truncate text-sm">{hist.title}</span>
                  </Button>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            ))}
          </SidebarMenuItem>
        </SidebarMenu>
      </StateRenderer>
    </SidebarGroup>
  );
}
