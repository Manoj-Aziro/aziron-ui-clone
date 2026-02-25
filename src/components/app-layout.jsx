import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Plus } from 'lucide-react';

import { SidebarLeft } from '@/components/sidebar-left';
import { ThemeToggle } from '@/components/theme-toggle';
import { APP_NAME } from '@/constants';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';

const ROUTE_BREADCRUMBS = {
  '/dashboard': [{ title: 'Home', href: '/dashboard' }, { title: 'Dashboard' }],
  '/agents': [{ title: 'Home', href: '/agents' }, { title: 'Agents' }],
  '/flows': [{ title: 'Home', href: '/agents' }, { title: 'Flows' }],
  '/storage': [{ title: 'Platform', href: '/storage' }, { title: 'Storage' }],
  '/logs': [{ title: 'Platform', href: '/storage' }, { title: 'Logs' }],
  '/vaults': [{ title: 'Platform', href: '/storage' }, { title: 'Vaults' }],
  '/connectors': [{ title: 'Platform', href: '/storage' }, { title: 'Connectors' }],
  '/templates': [{ title: 'Platform', href: '/storage' }, { title: 'Templates' }],
  '/usage': [{ title: 'Manage', href: '/usage' }, { title: 'Usage' }],
  '/resources': [{ title: 'Manage', href: '/usage' }, { title: 'Resources' }],
  '/create-agent': [{ title: 'Agents', href: '/agents' }, { title: 'Create Agent' }],
  '/knowledge-hub': [{ title: 'Knowledge Hub', href: '/knowledge-hub' }],
};

const AgentSidebarContext = createContext(null);

export function useAgentSidebar() {
  const context = useContext(AgentSidebarContext);

  if (context === null) {
    if (import.meta.env?.DEV) {
      console.warn('useAgentSidebar called without AppLayout provider context.');
    }

    return {
      selectedAgent: null,
      isAgentSidebarOpen: false,
      isAgentSidebarExpanded: false,
      selectAgent: () => {},
      clearAgentSelection: () => {},
      toggleAgentSidebarExpand: () => {},
      openCreateAgentDialog: () => {},
      rightSidebarContainerRef: { current: null },
      leftSidebarOpen: true,
      setLeftSidebarOpen: () => {},
    };
  }

  return context;
}

function normalizePath(pathname) {
  return pathname.replace(/\/+$/, '') || '/dashboard';
}

function getBreadcrumbItems(pathname) {
  const normalizedPath = normalizePath(pathname);

  return ROUTE_BREADCRUMBS[normalizedPath] ?? ROUTE_BREADCRUMBS['/dashboard'];
}

export function AppLayout({ children }) {
  const location = useLocation();
  const pathname = location.pathname;
  const breadcrumbItems = getBreadcrumbItems(pathname);
  const navigate = useNavigate();
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [isAgentSidebarOpen, setIsAgentSidebarOpen] = useState(false);
  const [isAgentSidebarExpanded, setIsAgentSidebarExpanded] = useState(false);
  const rightSidebarContainerRef = useRef(null);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(false);

  const openCreateAgentDialog = useCallback(() => {
    navigate('/create-agent');
  }, [navigate]);

  const handleAgentSidebarClose = useCallback(() => {
    setIsAgentSidebarOpen(false);
    setSelectedAgent(null);
    setIsAgentSidebarExpanded(false);
  }, []);

  const handleAgentSelect = useCallback(
    (agent) => {
      if (!agent) {
        handleAgentSidebarClose();
        return;
      }

      setSelectedAgent(agent);
      setIsAgentSidebarOpen(true);
      setIsAgentSidebarExpanded(false);
    },
    [handleAgentSidebarClose]
  );

  const handleAgentSidebarExpandToggle = useCallback(() => {
    setIsAgentSidebarExpanded((previous) => !previous);
  }, []);

  const canKeepSidebarOpen = pathname.startsWith('/agents') || pathname.startsWith('/flows');
  const effectiveSelectedAgent = canKeepSidebarOpen ? selectedAgent : null;
  const effectiveIsAgentSidebarOpen = canKeepSidebarOpen ? isAgentSidebarOpen : false;
  const effectiveIsAgentSidebarExpanded = canKeepSidebarOpen ? isAgentSidebarExpanded : false;

  // Close left sidebar automatically when navigating to settings page
  useEffect(() => {
    if (pathname === '/settings') {
      setLeftSidebarOpen(false);
    }
  }, [pathname]);

  const agentSidebarContextValue = useMemo(
    () => ({
      selectedAgent: effectiveSelectedAgent,
      isAgentSidebarOpen: effectiveIsAgentSidebarOpen,
      isAgentSidebarExpanded: effectiveIsAgentSidebarExpanded,
      toggleAgentSidebarExpand: handleAgentSidebarExpandToggle,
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
      effectiveIsAgentSidebarExpanded,
      handleAgentSelect,
      handleAgentSidebarClose,
      handleAgentSidebarExpandToggle,
      openCreateAgentDialog,
      rightSidebarContainerRef,
      leftSidebarOpen,
      setLeftSidebarOpen,
    ]
  );

  const isRightSidebarVisible = effectiveIsAgentSidebarOpen && Boolean(effectiveSelectedAgent);
  const isRightSidebarExpanded = effectiveIsAgentSidebarExpanded;

  const content = children ?? <Outlet />;
  const rightSidebarContainerClassName = isRightSidebarVisible
    ? cn('flex h-full min-h-0 flex-shrink-0', isRightSidebarExpanded ? 'flex-1' : undefined)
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
            <header className="flex h-16 items-center gap-2 border-b px-4">
              <div className="flex flex-1 items-center gap-3">
                <SidebarCollapseToggle />
                <div className="flex flex-1 flex-col gap-1">
                  <span className="text-xs font-medium uppercase text-muted-foreground">
                    {APP_NAME}
                  </span>
                  <Breadcrumb>
                    <BreadcrumbList>
                      {breadcrumbItems.map((item, index) => {
                        const key = `${item.title}-${index}`;
                        const isLast = index === breadcrumbItems.length - 1;

                        return (
                          <Fragment key={key}>
                            <BreadcrumbItem>
                              {isLast ? (
                                <BreadcrumbPage>{item.title}</BreadcrumbPage>
                              ) : (
                                <span className="text-muted-foreground">{item.title}</span>
                              )}
                            </BreadcrumbItem>
                            {!isLast ? <BreadcrumbSeparator /> : null}
                          </Fragment>
                        );
                      })}
                    </BreadcrumbList>
                  </Breadcrumb>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  className="gap-2 bg-[#4468AE] dark:text-[#E0E6FF] hover:bg-[#4468AE]/85"
                  onClick={openCreateAgentDialog}
                  size="sm"
                >
                  <Plus className="h-4 w-4" />
                  Create Agent
                </Button>
                <ThemeToggle />
              </div>
            </header>
            <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto">{content}</div>
            </div>
          </div>
        </SidebarInset>
        <div ref={rightSidebarContainerRef} className={rightSidebarContainerClassName} />
      </SidebarProvider>
    </AgentSidebarContext.Provider>
  );
}

AppLayout.propTypes = {
  children: PropTypes.node,
};
