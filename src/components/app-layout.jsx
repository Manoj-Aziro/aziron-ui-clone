import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SidebarInset, SidebarProvider, SidebarTrigger, useSidebar } from '@/components/ui/sidebar';
import { Textarea } from '@/components/ui/textarea';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Plus } from 'lucide-react';

import { SidebarLeft } from '@/components/sidebar-left';
import { AgentChatSidebar } from '@/components/agent-chat-sidebar';
import { ThemeToggle } from '@/components/theme-toggle';
import { APP_NAME } from '@/constants';
import { cn } from '@/lib/utils';

const ROUTE_BREADCRUMBS = {
  '/dashboard': [
    { title: 'Home', href: '/dashboard' },
    { title: 'Dashboard' },
  ],
  '/agents': [
    { title: 'Home', href: '/agents' },
    { title: 'Agents' },
  ],
  '/flows': [
    { title: 'Home', href: '/agents' },
    { title: 'Flows' },
  ],
  '/storage': [
    { title: 'Platform', href: '/storage' },
    { title: 'Storage' },
  ],
  '/logs': [
    { title: 'Platform', href: '/storage' },
    { title: 'Logs' },
  ],
  '/environmental-variables': [
    { title: 'Platform', href: '/storage' },
    { title: 'Environmental' },
  ],
  '/connectors': [
    { title: 'Platform', href: '/storage' },
    { title: 'Connectors' },
  ],
  '/templates': [
    { title: 'Platform', href: '/storage' },
    { title: 'Templates' },
  ],
  '/usage': [
    { title: 'Manage', href: '/usage' },
    { title: 'Usage' },
  ],
  '/resources': [
    { title: 'Manage', href: '/usage' },
    { title: 'Resources' },
  ],
};

// Right sidebar definitions per route; extend to plug in route-specific panels.
const RIGHT_SIDEBAR_CONFIGS = [
  {
    id: 'agents',
    match: (pathname) => pathname.startsWith('/agents'),
    resolve: ({ agents }) => {
      const isVisible = agents.isOpen && Boolean(agents.selectedAgent);

      return {
        id: 'agents',
        isVisible,
        isExpanded: agents.isExpanded,
        element: isVisible ? (
          <AgentChatSidebar
            key="agents-sidebar"
            agent={agents.selectedAgent}
            onClose={agents.onClose}
            isExpanded={agents.isExpanded}
            onToggleExpand={agents.onToggleExpand}
          />
        ) : null,
      };
    },
  },
];

const AgentSidebarContext = createContext(null);

export function useAgentSidebar() {
  const context = useContext(AgentSidebarContext);

  if (context === null) {
    if (import.meta.env?.DEV) {
      // eslint-disable-next-line no-console
      console.warn('useAgentSidebar called without AppLayout provider context.');
    }

    return {
      selectedAgent: null,
      isAgentSidebarOpen: false,
      isAgentSidebarExpanded: false,
      selectAgent: () => { },
      clearAgentSelection: () => { },
      toggleAgentSidebarExpand: () => { },
      openCreateAgentDialog: () => { },
      closeCreateAgentDialog: () => { },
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

function SidebarCollapseToggle() {
  const { state, toggleSidebar } = useSidebar();
  const Icon = state === 'collapsed' ? PanelLeftOpen : PanelLeftClose;
  const label = state === 'collapsed' ? 'Expand sidebar' : 'Collapse sidebar';

  return (
    <Button
      variant="ghost"
      size="icon"
      className="hidden h-9 w-9 rounded-lg border border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground md:inline-flex"
      onClick={toggleSidebar}
      aria-label={label}
    >
      <Icon className="h-4 w-4" />
      <span className="sr-only">{label}</span>
    </Button>
  );
}

export function AppLayout({ children }) {
  const location = useLocation();
  const pathname = location.pathname;
  const breadcrumbItems = getBreadcrumbItems(pathname);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [isAgentSidebarOpen, setIsAgentSidebarOpen] = useState(false);
  const [isAgentSidebarExpanded, setIsAgentSidebarExpanded] = useState(false);
  const [isCreateAgentDialogOpen, setIsCreateAgentDialogOpen] = useState(false);

  const openCreateAgentDialog = useCallback(() => {
    setIsCreateAgentDialogOpen(true);
  }, []);

  const closeCreateAgentDialog = useCallback(() => {
    setIsCreateAgentDialogOpen(false);
  }, []);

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

  useEffect(() => {
    if (!pathname.startsWith('/agents')) {
      handleAgentSidebarClose();
    }
  }, [pathname, handleAgentSidebarClose]);

  const agentSidebarContextValue = useMemo(
    () => ({
      selectedAgent,
      isAgentSidebarOpen,
      isAgentSidebarExpanded,
      toggleAgentSidebarExpand: handleAgentSidebarExpandToggle,
      selectAgent: handleAgentSelect,
      clearAgentSelection: handleAgentSidebarClose,
      openCreateAgentDialog,
      closeCreateAgentDialog,
    }),
    [
      selectedAgent,
      isAgentSidebarOpen,
      isAgentSidebarExpanded,
      handleAgentSelect,
      handleAgentSidebarClose,
      handleAgentSidebarExpandToggle,
      openCreateAgentDialog,
      closeCreateAgentDialog,
    ]
  );

  const activeRightSidebar = useMemo(() => {
    const matchingConfig = RIGHT_SIDEBAR_CONFIGS.find((config) => config.match(pathname));

    if (!matchingConfig) {
      return null;
    }

    return matchingConfig.resolve({
      pathname,
      agents: {
        selectedAgent,
        isOpen: isAgentSidebarOpen,
        isExpanded: isAgentSidebarExpanded,
        onClose: handleAgentSidebarClose,
        onToggleExpand: handleAgentSidebarExpandToggle,
      },
    });
  }, [
    pathname,
    selectedAgent,
    isAgentSidebarOpen,
    isAgentSidebarExpanded,
    handleAgentSidebarClose,
    handleAgentSidebarExpandToggle,
  ]);

  const isRightSidebarVisible = Boolean(activeRightSidebar?.isVisible);
  const isRightSidebarExpanded = Boolean(activeRightSidebar?.isExpanded);
  const rightSidebarElement = activeRightSidebar?.element ?? null;

  const content = children ?? <Outlet />;

  return (
    <AgentSidebarContext.Provider value={agentSidebarContextValue}>
      <SidebarProvider className="h-svh overflow-hidden">
        <SidebarLeft />
        <SidebarInset
          className={cn(
            'min-h-0 overflow-hidden',
            isRightSidebarVisible ? (isRightSidebarExpanded ? 'hidden' : 'hidden lg:flex') : undefined
          )}
        >
          <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
            <header className="flex h-16 items-center gap-2 border-b px-4">
              <SidebarTrigger className="md:hidden" />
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
                <Dialog open={isCreateAgentDialogOpen} onOpenChange={setIsCreateAgentDialogOpen}>
                  <DialogTrigger asChild>
                    <Button
                      className="gap-2 bg-[#4468AE] dark:text-[#E0E6FF] hover:bg-[#4468AE]/85"
                      onClick={openCreateAgentDialog}
                      size="sm"
                    >
                      <Plus className="h-4 w-4" />
                      Create Agent
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Create an Agent</DialogTitle>
                      <DialogDescription>
                        Describe your agent so we can prepare the right workspace.
                      </DialogDescription>
                    </DialogHeader>
                    <form className="space-y-4" onSubmit={(event) => event.preventDefault()}>
                      <div className="space-y-2">
                        <Label htmlFor="agent-name">Agent name</Label>
                        <Input id="agent-name" placeholder="Agent name" autoFocus />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="agent-description">Description</Label>
                        <Textarea
                          id="agent-description"
                          placeholder="Share a short description"
                          rows={4}
                        />
                      </div>
                      <DialogFooter>
                        <DialogClose asChild>
                          <Button variant="outline" type="button">
                            Cancel
                          </Button>
                        </DialogClose>
                        <Button type="submit" className="bg-[#4468AE] dark:text-[#E0E6FF] hover:bg-[#4468AE]/85">Create Agent</Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
                <ThemeToggle />
              </div>
            </header>
            <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto">{content}</div>
            </div>
          </div>
        </SidebarInset>
        {rightSidebarElement}
      </SidebarProvider>
    </AgentSidebarContext.Provider>
  );
}
