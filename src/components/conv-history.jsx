import { CONV_HISTORY } from '@/constants';
import { queryClient } from '@/lib/queryUtils';
import { cn } from '@/lib/utils';
import { setAgentConversationHistory } from '@/redux/slices/chatSlice';
import { getAgents, getConversationDetail, getConversationHistory } from '@/services/apiService';
import { useQuery } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { normalizeConversationMessages, sortTopFiveConversations } from './agent/utils';
import { useAgentSidebar } from './app-layout';
import StateRenderer from './state-renderer';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from './ui/sidebar';
import { ChevronRight, History } from 'lucide-react';
import { toast } from 'sonner';

export async function handleHistorySelect(historyItem, dispatch, selectAgent, navigate, currentPath) {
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

export default function ConvHistory() {
  const dispatch = useDispatch();

  const { selectAgent } = useAgentSidebar();

  const sidebar = useSidebar();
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

  // Handler to open sidebar when collapsed (same pattern as nav-main)
  const handleCollapsedClick = (e) => {
    if (sidebar?.state === 'collapsed' && !sidebar?.isMobile) {
      e.preventDefault();
      if (e.nativeEvent && typeof e.nativeEvent.stopImmediatePropagation === 'function') {
        e.nativeEvent.stopImmediatePropagation();
      }
      sidebar.setOpen(true);
    }
  };

  return (
    <SidebarGroup className={cn('p-0')}>
      <SidebarGroupLabel>HISTORY</SidebarGroupLabel>

      <SidebarMenu>
        <Collapsible asChild defaultOpen={true} className="group/collapsible">
          <SidebarMenuItem>
            <CollapsibleTrigger asChild>
              <SidebarMenuButton tooltip="Recent Conversations" onClick={handleCollapsedClick}>
                <History />
                <span>Recent Conversations</span>
                <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
              </SidebarMenuButton>
            </CollapsibleTrigger>

            <CollapsibleContent>
              <StateRenderer
                isLoading={sidebar?.state !== 'collapsed' && isLoading}
                error={sidebar?.state !== 'collapsed' && error}
              >
                <SidebarMenuSub className="max-h-48 overflow-y-auto">
                  {agntHist?.map((hist) => (
                    <SidebarMenuSubItem key={hist.id}>
                      <SidebarMenuSubButton
                        className={cn('justify-start cursor-pointer')}
                        onClick={() =>
                          handleHistorySelect(hist, dispatch, selectAgent, navigate, pathname)
                        }
                      >
                        <span className="truncate text-sm">{hist.title}</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  ))}
                </SidebarMenuSub>
              </StateRenderer>
            </CollapsibleContent>
          </SidebarMenuItem>
        </Collapsible>
      </SidebarMenu>
    </SidebarGroup>
  );
}
