import { useState } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { DASHBOARD_CONV_HISTORY } from '@/constants';
import { cn } from '@/lib/utils';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, History, Loader2, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';

import { getDashboardConversations, deleteDashboardConversation } from '@/services/searchService';
import { clearConversation } from '@/redux/slices/dashboardChatSlice';
import StateRenderer from '../state-renderer';
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '../ui/sidebar';

// Normalize the /search/conversations response into a flat list for the sidebar.
const processDashboardConversations = (body) => {
  const list = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
  return list
    .map((conversation) => ({
      id: conversation?.id,
      title: conversation?.title?.trim() || 'New Chat',
      updatedAt: conversation?.updated_at ?? conversation?.last_message_at ?? null,
    }))
    .filter((conversation) => conversation.id);
};

export default function DashboardConvHistory() {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const [deletingId, setDeletingId] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const sidebar = useSidebar();
  const isCollapsed = sidebar?.state === 'collapsed';
  const isMobile = sidebar?.isMobile ?? false;
  const activeConversationId = useSelector((state) => state.dashboardChat?.activeConversationId);

  const {
    data: conversations,
    isLoading,
    error,
  } = useQuery({
    queryKey: [DASHBOARD_CONV_HISTORY],
    queryFn: async () => processDashboardConversations(await getDashboardConversations()),
    refetchInterval: 2 * 60 * 1000,
  });

  const handleMobileMenuClick = () => {
    if (isMobile && sidebar?.setOpenMobile) {
      sidebar.setOpenMobile(false);
    }
  };

  const handleCollapsedClick = (e) => {
    if (sidebar?.state === 'collapsed' && !sidebar?.isMobile) {
      e.preventDefault();
      if (e.nativeEvent && typeof e.nativeEvent.stopImmediatePropagation === 'function') {
        e.nativeEvent.stopImmediatePropagation();
      }
      sidebar.setOpen(true);
    }
  };

  const handleSelect = (conversationId) => {
    // Navigate to the conversation route; the Dashboard page loads its messages
    // from the server (source of truth) when they aren't already in local state.
    navigate(`/dashboard/${conversationId}`);
    handleMobileMenuClick();
  };

  const handleDelete = async (conversation) => {
    setDeletingId(conversation.id);
    // Optimistically drop it from the sidebar immediately.
    const previous = queryClient.getQueryData([DASHBOARD_CONV_HISTORY]);
    queryClient.setQueryData([DASHBOARD_CONV_HISTORY], (old) =>
      (Array.isArray(old) ? old : []).filter((item) => item.id !== conversation.id)
    );
    try {
      await deleteDashboardConversation(conversation.id);
      // Clear any local chat state and, if we're viewing it, drop to a new chat.
      dispatch(clearConversation({ conversationId: conversation.id }));
      if (conversation.id === activeConversationId) {
        navigate('/dashboard');
      }
      queryClient.invalidateQueries({ queryKey: [DASHBOARD_CONV_HISTORY] });
    } catch (deleteError) {
      console.error('Failed to delete conversation', deleteError);
      toast.error(deleteError?.message || 'Failed to delete conversation.');
      // Restore the optimistic removal on failure.
      queryClient.setQueryData([DASHBOARD_CONV_HISTORY], previous);
    } finally {
      setDeletingId(null);
    }
  };

  if (isCollapsed) {
    return (
      <SidebarGroup className={cn('p-0')}>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              type="button"
              tooltip={t('history.recentConversations')}
              aria-label={t('history.recentConversations')}
              onClick={handleCollapsedClick}
              className="justify-center"
            >
              <History />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroup>
    );
  }

  return (
    <SidebarGroup className={cn('p-0')}>
      <SidebarMenu>
        <Collapsible
          asChild
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          className="group/collapsible"
        >
          <SidebarMenuItem>
            <CollapsibleTrigger asChild>
              <SidebarMenuButton
                tooltip={t('history.recentConversations')}
                onClick={handleCollapsedClick}
              >
                <History />
                <span>{t('history.recentConversations')}</span>
                <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
              </SidebarMenuButton>
            </CollapsibleTrigger>

            <CollapsibleContent>
              <StateRenderer isLoading={isLoading} error={error}>
                <SidebarMenuSub className="max-h-48 overflow-y-auto">
                  {conversations?.length ? (
                    conversations.map((conversation) => (
                      <SidebarMenuSubItem key={conversation.id}>
                        <div className="flex items-center w-full gap-1 group/hist-item">
                          <SidebarMenuSubButton
                            isActive={conversation.id === activeConversationId}
                            className={cn('flex-1 justify-start cursor-pointer min-w-0')}
                            onClick={() => handleSelect(conversation.id)}
                          >
                            <span className="truncate text-sm">{conversation.title}</span>
                          </SidebarMenuSubButton>
                          <button
                            type="button"
                            aria-label={`Delete ${conversation.title || 'conversation'}`}
                            disabled={deletingId === conversation.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(conversation);
                            }}
                            className="shrink-0 p-1 mr-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                          >
                            {deletingId === conversation.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </SidebarMenuSubItem>
                    ))
                  ) : (
                    <div className="px-2 py-1 text-xs text-muted-foreground">
                      {t('history.noConversations')}
                    </div>
                  )}
                </SidebarMenuSub>
              </StateRenderer>
            </CollapsibleContent>
          </SidebarMenuItem>
        </Collapsible>
      </SidebarMenu>
    </SidebarGroup>
  );
}
