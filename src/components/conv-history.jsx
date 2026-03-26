import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { CONV_HISTORY } from '@/constants';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, History } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import StateRenderer from './state-renderer';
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
import { getAndProcessConvHistory, handleHistorySelect } from '@/lib/conv-hist-utils';
import { useAgentSidebar } from './app-layout/useAgentSidebar';

export default function ConvHistory() {
  const { t } = useTranslation('common');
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
      <SidebarGroupLabel>{t('history.title')}</SidebarGroupLabel>

      <SidebarMenu>
        <Collapsible asChild defaultOpen={true} className="group/collapsible">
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
