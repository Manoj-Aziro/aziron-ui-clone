import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';

import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import AppBreadcrumbs from './Breadcrumbs';

import { SidebarLeft } from '@/components/sidebar-left';
import KnowledgeHubInitial from '@/components/knowledge-hub/KnowledgeHub';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { useBreadcrumbs } from '@/hooks/useBreadcrumbs';
import LanguageSelect from './LanguageSelect';
import ThemeControls from './ThemeControls';
import { AgentSidebarContext } from './useAgentSidebar';

export function AppLayout({ children }) {
  const location = useLocation();
  const pathname = location.pathname;
  // const breadcrumbItems = getBreadcrumbItems(pathname);
  const breadcrumbItems = useBreadcrumbs();

  const navigate = useNavigate();
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [isAgentSidebarOpen, setIsAgentSidebarOpen] = useState(false);
  const rightSidebarContainerRef = useRef(null);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(false);

  const openCreateAgentDialog = useCallback(() => {
    navigate({ pathname: '/create-agent', search: `?back=${location.pathname}` });
  }, [location.pathname, navigate]);

  const handleAgentSidebarClose = useCallback(() => {
    setIsAgentSidebarOpen(false);
    setSelectedAgent(null);
  }, []);

  const handleAgentSelect = useCallback(
    (agent) => {
      if (!agent) {
        handleAgentSidebarClose();
        return;
      }

      setSelectedAgent(agent);
      setIsAgentSidebarOpen(true);
    },
    [handleAgentSidebarClose]
  );

  const canKeepSidebarOpen = pathname.startsWith('/agents') || pathname.startsWith('/flows');
  const effectiveSelectedAgent = canKeepSidebarOpen ? selectedAgent : null;
  const effectiveIsAgentSidebarOpen = canKeepSidebarOpen ? isAgentSidebarOpen : false;

  // Close left sidebar automatically when navigating to settings routes
  useEffect(() => {
    if (pathname?.startsWith('/settings')) {
      setLeftSidebarOpen(false);
    }
  }, [pathname]);

  const agentSidebarContextValue = useMemo(
    () => ({
      selectedAgent: effectiveSelectedAgent,
      isAgentSidebarOpen: effectiveIsAgentSidebarOpen,
      selectAgent: handleAgentSelect,
      clearAgentSelection: handleAgentSidebarClose,
      openCreateAgentDialog,
      rightSidebarContainerRef,
      leftSidebarOpen,
      setLeftSidebarOpen,
    }),
    [
      effectiveSelectedAgent,
      effectiveIsAgentSidebarOpen,
      handleAgentSelect,
      handleAgentSidebarClose,
      openCreateAgentDialog,
      rightSidebarContainerRef,
      leftSidebarOpen,
      setLeftSidebarOpen,
    ]
  );

  const isRightSidebarVisible = effectiveIsAgentSidebarOpen && Boolean(effectiveSelectedAgent);

  const content = children ?? <Outlet />;
  const rightSidebarContainerClassName = isRightSidebarVisible
    ? 'flex h-full min-h-0 flex-shrink-0'
    : 'hidden';

  return (
    <AgentSidebarContext.Provider value={agentSidebarContextValue}>
      <SidebarProvider
        className="h-svh overflow-hidden"
        open={leftSidebarOpen}
        onOpenChange={setLeftSidebarOpen}
      >
        <SidebarLeft />

        <SidebarInset className={cn('min-h-0 overflow-hidden')}>
          <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
            <header className="flex items-center gap-2 border-b px-4 py-2">
              <div className="flex flex-1 items-center gap-3">
                <SidebarCollapseToggle />

                <div className="flex flex-1 flex-col gap-1">
                  <AppBreadcrumbs items={breadcrumbItems} />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <LanguageSelect />

                <ThemeControls />
              </div>
            </header>

            <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto">{content}</div>
            </div>
          </div>
        </SidebarInset>

        <div ref={rightSidebarContainerRef} className={rightSidebarContainerClassName} />
      </SidebarProvider>

      {/* Global Knowledge Hub Creation Modal - Only render on routes that don't already have KnowledgeHubInitial */}
      {!pathname.startsWith('/knowledge-hub') && (
        <KnowledgeHubInitial isTitleBtn={true} modalOnly={true} />
      )}
    </AgentSidebarContext.Provider>
  );
}

AppLayout.propTypes = {
  children: PropTypes.node,
};
