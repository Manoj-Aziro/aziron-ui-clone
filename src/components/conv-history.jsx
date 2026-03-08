import { useAppSelector } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import { setAgentConversationHistory } from '@/redux/slices/chatSlice';
import { getConversationDetail, getConversationHistory } from '@/services/apiService';
import { useQuery } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { normalizeConversationMessages, processConversationHistory } from './agent/utils';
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

async function handleHistorySelect(historyItem, dispatch, selectedAgent, authenticatedUserId) {
  if (!historyItem?.id) {
    return;
  }

  try {
    const response = await getConversationDetail(historyItem.id);
    const conversationData = response?.data ?? response;
    const isAgentMatch = conversationData?.agent_id === selectedAgent.id;
    const isUserMatch = authenticatedUserId
      ? conversationData?.user_id === authenticatedUserId
      : true;
    if (!conversationData || !isAgentMatch || !isUserMatch) {
      throw new Error('Conversation not available for this agent.');
    }
    const normalizedMessages = normalizeConversationMessages(conversationData);

    dispatch(
      setAgentConversationHistory({
        agentId: selectedAgent.id,
        messages: normalizedMessages,
        conversationId: conversationData.id,
      })
    );
  } catch (error) {
    console.error('Failed to load conversation history', error);
  }
}

async function getAndProcessConvHistory(selectedAgent, authenticatedUserId) {
  const response = await getConversationHistory();
  const payload = response?.data ?? response;
  const conversationsData = Array.isArray(payload?.conversations)
    ? payload.conversations
    : Array.isArray(payload)
      ? payload
      : [];

  const sorted = processConversationHistory(
    conversationsData,
    selectedAgent.id,
    authenticatedUserId
  );

  return sorted;
}

export default function ConvHistory() {
  const dispatch = useDispatch();
  const authenticatedUserId = useAppSelector(
    (state) => state.auth?.user?.id || state.auth?.user?.user_id || state.auth?.user?.userId || null
  );
  const { agentChats } = useSelector((state) => state.chat);

  const { selectedAgent } = useAgentSidebar();

  const { state } = useSidebar();

  const {
    data: agntHist,
    isFetching,
    isError,
  } = useQuery({
    queryKey: ['conv-history', selectedAgent?.id],
    queryFn: async () => await getAndProcessConvHistory(selectedAgent, authenticatedUserId),
    enabled: !!selectedAgent,
  });

  const isRecent = isFetching ? true : agntHist?.length > 0;

  if (state === 'collapsed') return null;

  if (!selectedAgent) return null;

  return (
    <SidebarGroup className={cn('p-0')}>
      <SidebarGroupLabel>RECENT</SidebarGroupLabel>

      {!isRecent && <div className="text-xs text-muted-foreground">No recent conversations</div>}

      {isRecent && (
        <StateRenderer isLoading={isFetching} error={isError}>
          <SidebarMenu className="max-h-48 overflow-y-auto">
            <SidebarMenuItem>
              <SidebarMenuSub>
                {agntHist?.map((hist) => (
                  <SidebarMenuSubItem key={hist.id}>
                    <SidebarMenuSubButton
                      asChild
                      className={cn(
                        'justify-start bg-transparent',
                        agentChats?.[selectedAgent.id]?.conversationId === hist.id && 'bg-primary'
                      )}
                    >
                      <Button
                        variant="outline"
                        className="w-full text-left border-none"
                        onClick={() =>
                          handleHistorySelect(hist, dispatch, selectedAgent, authenticatedUserId)
                        }
                      >
                        <span className="truncate text-sm">{hist.text}</span>{' '}
                      </Button>
                    </SidebarMenuSubButton>
                  </SidebarMenuSubItem>
                ))}
              </SidebarMenuSub>
            </SidebarMenuItem>
          </SidebarMenu>
        </StateRenderer>
      )}
    </SidebarGroup>
  );
}
