import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';

import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';

import { SidebarLeft } from '@/components/sidebar-left';
import KnowledgeHubInitial from '@/components/knowledge-hub/KnowledgeHub';
import { AppNotifications } from '@/components/notification';
import { isNotificationSystemEnabled } from '@/config/featureFlags';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { useBreadcrumbs } from '@/hooks/useBreadcrumbs';
import LanguageSelect from './LanguageSelect';
import { AgentSidebarContext } from './useAgentSidebar';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '../ui/breadcrumb';
import { ENV_VALUE } from '@/constants';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../ui/button';

const HeaderActionsContext = createContext(null);
const LEFT_SIDEBAR_OPEN_STORAGE_KEY = 'aziron:left-sidebar-open';

function getSidebarScope(pathname) {
  if (pathname.startsWith('/agents')) {
    return 'agents';
  }

  if (pathname.startsWith('/marketplace')) {
    return 'marketplace';
  }

  if (pathname.startsWith('/flows') || pathname.startsWith('/create-flow')) {
    return 'flows';
  }

  return 'other';
}

export function useHeaderActions() {
  const context = useContext(HeaderActionsContext);

  if (context === null) {
    if (import.meta.env?.DEV) {
      console.warn('useHeaderActions called without AppLayout provider context.');
    }

    return {
      headerRightContent: null,
      setHeaderRightContent: () => {},
      breadcrumbOverride: null,
      setBreadcrumbOverride: () => {},
      hideAppHeader: false,
      setHideAppHeader: () => {},
    };
  }

  return context;
}

export function useAgentSidebar() {
  const context = useContext(AgentSidebarContext);

  if (context === null) {
    if (import.meta.env?.DEV) {
      console.warn('useAgentSidebar called without AppLayout provider context.');
    }
    return {
      selectedAgent: null,
      isAgentSidebarOpen: false,
      selectAgent: () => {},
      clearAgentSelection: () => {},
      openCreateAgentDialog: () => {},
      rightSidebarContainerRef: { current: null },
      leftSidebarOpen: true,
      setLeftSidebarOpen: () => {},
    };
  }

  return context;
}

export function AppLayout({ children }) {
  const location = useLocation();
  const pathname = location.pathname;
  const currentSidebarScope = getSidebarScope(pathname);
  // const breadcrumbItems = getBreadcrumbItems(pathname);
  const breadcrumbItems = useBreadcrumbs();

  const navigate = useNavigate();
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [selectedAgentScope, setSelectedAgentScope] = useState(null);
  const [isAgentSidebarOpen, setIsAgentSidebarOpen] = useState(false);
  const rightSidebarContainerRef = useRef(null);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(() => {
    if (typeof window === 'undefined') {
      return false;
    }

    const saved = window.localStorage.getItem(LEFT_SIDEBAR_OPEN_STORAGE_KEY);
    return saved === 'true';
  });
  const [headerRightContent, setHeaderRightContent] = useState(null);
  const [breadcrumbOverride, setBreadcrumbOverride] = useState(null);
  const [hideAppHeader, setHideAppHeader] = useState(false);
  const openCreateAgentDialog = useCallback(() => {
    navigate({ pathname: '/create-agent', search: `?back=${location.pathname}` });
  }, [location.pathname, navigate]);

  const handleAgentSidebarClose = useCallback(() => {
    setIsAgentSidebarOpen(false);
    setSelectedAgent(null);
    setSelectedAgentScope(null);
  }, []);

  const handleAgentSelect = useCallback(
    (agent) => {
      if (!agent) {
        handleAgentSidebarClose();
        return;
      }

      setSelectedAgent(agent);
      setSelectedAgentScope(currentSidebarScope);
      setIsAgentSidebarOpen(true);
    },
    [currentSidebarScope, handleAgentSidebarClose]
  );

  const canKeepSidebarOpen =
    pathname.startsWith('/agents') ||
    pathname.startsWith('/flows') ||
    pathname.startsWith('/create-flow') ||
    pathname.startsWith('/marketplace');
  const isSelectionInCurrentScope = selectedAgentScope === currentSidebarScope;
  const effectiveSelectedAgent =
    canKeepSidebarOpen && isSelectionInCurrentScope ? selectedAgent : null;
  const effectiveIsAgentSidebarOpen =
    canKeepSidebarOpen && isSelectionInCurrentScope ? isAgentSidebarOpen : false;

  // Close left sidebar automatically when navigating to settings routes
  useEffect(() => {
    if (pathname?.startsWith('/settings')) {
      setLeftSidebarOpen(false);
    }
  }, [pathname]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(LEFT_SIDEBAR_OPEN_STORAGE_KEY, String(leftSidebarOpen));
    } catch {
      // Ignore storage failures (for example quota exceeded or denied access)
    }
  }, [leftSidebarOpen]);

  // Clear any page-level header actions when route changes
  useEffect(() => {
    setHeaderRightContent(null);
    setBreadcrumbOverride(null);
    setHideAppHeader(false);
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

  const showLanguageSelector = import.meta.env.VITE_ENV !== ENV_VALUE;

  return (
    <AgentSidebarContext.Provider value={agentSidebarContextValue}>
      <HeaderActionsContext.Provider
        value={{
          headerRightContent,
          setHeaderRightContent,
          breadcrumbOverride,
          setBreadcrumbOverride,
          hideAppHeader,
          setHideAppHeader,
        }}
      >
        <SidebarProvider
          className="h-svh overflow-hidden"
          open={leftSidebarOpen}
          onOpenChange={setLeftSidebarOpen}
        >
          <SidebarLeft />
          <SidebarInset className={cn('min-h-0 overflow-hidden')}>
            <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
              <div
                aria-hidden={hideAppHeader}
                className={cn(
                  'overflow-hidden transition-[max-height,opacity,transform] duration-200 ease-out motion-reduce:transform-none motion-reduce:transition-none',
                  hideAppHeader
                    ? 'pointer-events-none max-h-0 -translate-y-2 opacity-0'
                    : 'max-h-24 translate-y-0 opacity-100'
                )}
              >
                <header className="flex flex-col sm:flex-row sm:justify-between gap-1 border-b sm:pr-4 py-2 px-4 bg-card">
                  <div className={cn('flex', headerRightContent ? 'w-[40%]' : 'w-[100%]')}>
                    <div className="flex flex-1 items-center gap-3">
                      {headerRightContent ? (
                        <>
                          {' '}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="py-2 h-8 w-8"
                            onClick={() => navigate(-1)}
                          >
                            <ArrowLeft size={16} className="text-muted-foreground" />
                          </Button>
                          <div className="h-5 w-px bg-border dark:bg-[#334155]" />
                        </>
                      ) : (
                        <SidebarCollapseToggle />
                      )}
                      <div className="flex flex-col gap-1">
                        <Breadcrumb>
                          <BreadcrumbList>
                            {breadcrumbItems?.map((item, index) => {
                              const key = `${item.title}-${index}`;
                              const isLast = index === breadcrumbItems.length - 1;
                              const overrideNode = isLast ? breadcrumbOverride?.node : null;
                              const effectiveTitle =
                                isLast && breadcrumbOverride?.title
                                  ? breadcrumbOverride.title
                                  : item.title;

                              return (
                                <Fragment key={key}>
                                  <BreadcrumbItem>
                                    {overrideNode ? (
                                      overrideNode
                                    ) : isLast ? (
                                      <BreadcrumbPage>{effectiveTitle}</BreadcrumbPage>
                                    ) : item.href ? (
                                      <Link
                                        to={item.href}
                                        className="text-muted-foreground hover:underline"
                                      >
                                        {effectiveTitle}
                                      </Link>
                                    ) : (
                                      <span className="text-muted-foreground">
                                        {effectiveTitle}
                                      </span>
                                    )}
                                  </BreadcrumbItem>

                                  {!isLast && <BreadcrumbSeparator />}
                                </Fragment>
                              );
                            })}
                          </BreadcrumbList>
                        </Breadcrumb>
                      </div>
                    </div>
                    {!headerRightContent && showLanguageSelector && <LanguageSelect />}
                  </div>

                  {/* Right-aligned slot for per-page header controls (e.g. flow header) */}
                  {headerRightContent && (
                    <div className="flex flex-1 items-center gap-2 flex-wrap justify-between w-[100%]">
                      {headerRightContent}
                    </div>
                  )}
                  {isNotificationSystemEnabled && (
                    <div className="flex items-center gap-2">
                      <AppNotifications />
                    </div>
                  )}
                </header>
              </div>
              <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto">{content}</div>
              </div>
            </div>
          </SidebarInset>
          <div ref={rightSidebarContainerRef} className={rightSidebarContainerClassName} />
        </SidebarProvider>
      </HeaderActionsContext.Provider>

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
