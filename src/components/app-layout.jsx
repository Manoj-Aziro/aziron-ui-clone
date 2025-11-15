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
import { Outlet, useLocation } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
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
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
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
import { ThemeToggle } from '@/components/theme-toggle';
import { APP_NAME } from '@/constants';
import { cn } from '@/lib/utils';

const ROUTE_BREADCRUMBS = {
  '/dashboard': [{ title: 'Home', href: '/dashboard' }, { title: 'Dashboard' }],
  '/agents': [{ title: 'Home', href: '/agents' }, { title: 'Agents' }],
  '/flows': [{ title: 'Home', href: '/agents' }, { title: 'Flows' }],
  '/storage': [{ title: 'Platform', href: '/storage' }, { title: 'Storage' }],
  '/logs': [{ title: 'Platform', href: '/storage' }, { title: 'Logs' }],
  '/environmental-variables': [{ title: 'Platform', href: '/storage' }, { title: 'Environmental' }],
  '/connectors': [{ title: 'Platform', href: '/storage' }, { title: 'Connectors' }],
  '/templates': [{ title: 'Platform', href: '/storage' }, { title: 'Templates' }],
  '/usage': [{ title: 'Manage', href: '/usage' }, { title: 'Usage' }],
  '/resources': [{ title: 'Manage', href: '/usage' }, { title: 'Resources' }],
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
      closeCreateAgentDialog: () => {},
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
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [isAgentSidebarOpen, setIsAgentSidebarOpen] = useState(false);
  const [isAgentSidebarExpanded, setIsAgentSidebarExpanded] = useState(false);
  const [isCreateAgentDialogOpen, setIsCreateAgentDialogOpen] = useState(false);
  const rightSidebarContainerRef = useRef(null);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);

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
    const canKeepSidebarOpen =
      pathname.startsWith('/agents') || pathname.startsWith('/flows');

    if (!canKeepSidebarOpen) {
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
      rightSidebarContainerRef,
      leftSidebarOpen,
      setLeftSidebarOpen,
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
      rightSidebarContainerRef,
      leftSidebarOpen,
      setLeftSidebarOpen,
    ]
  );

  const isRightSidebarVisible = isAgentSidebarOpen && Boolean(selectedAgent);
  const isRightSidebarExpanded = isAgentSidebarExpanded;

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
        <SidebarInset
          className={cn(
            'min-h-0 overflow-hidden',
            isRightSidebarVisible
              ? isRightSidebarExpanded
                ? 'hidden'
                : 'hidden lg:flex'
              : undefined
          )}
        >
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
                        <Button
                          type="submit"
                          className="bg-[#4468AE] dark:text-[#E0E6FF] hover:bg-[#4468AE]/85"
                        >
                          Create Agent
                        </Button>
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
        <div ref={rightSidebarContainerRef} className={rightSidebarContainerClassName} />
      </SidebarProvider>
    </AgentSidebarContext.Provider>
  );
}
