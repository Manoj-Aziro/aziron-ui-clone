import { useCallback, useEffect, useRef, useState } from 'react';

import { IconDotsVertical, IconFolderCode } from '@tabler/icons-react';

import { AgentIcon } from '@/components/agent-icon';
import { AgentChatSidebar } from '@/components/agent/AgentChatSidebar';
import { useAgentSidebar } from '@/components/app-layout';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipTrigger } from '@/components/ui/tooltip';
import { ResizableLayout } from '@/layouts/resize-layout';
import { cn } from '@/lib/utils';
import { getAgents } from '@/services/apiService';
import { getAgentAvatar } from '@/utils/agent-assets';
import PropTypes from 'prop-types';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AGENT_ID, AGNT_CHAT_PAN_STAT, CHAT_ID, PAR } from '@/constants/sidebar-left-constant';
import { useEffectEvent } from 'react';
import { useAppSelector } from '@/hooks/useRedux';

function formatCreatedDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function AgentCard({ agent, isSelected = false, onSelect }) {
  const agentName = agent.name || 'Untitled agent';
  const agentDescription = agent.description || 'No description available for this agent yet.';
  const providerLabel = agent.provider || 'unknown';
  const modelLabel = agent.model || '—';
  const agentId = agent.id;

  const avatar = getAgentAvatar(agent);
  const createdDate = formatCreatedDate(agent.created_at);

  const chatState = useAppSelector((state) => state.chat.agentChats);

  const descriptionRef = useRef(null);

  const loc = useLocation();
  const navigate = useNavigate();

  const handleSelect = () => {
    if (onSelect) {
      onSelect(agent);

      const params = new URLSearchParams(loc.search);
      params.set(AGENT_ID, agentId);
      params.set(AGNT_CHAT_PAN_STAT, PAR);

      if (chatState[agentId]) {
        params.set(CHAT_ID, chatState[agentId].conversationId);
      } else {
        params.delete(CHAT_ID);
      }

      navigate({ pathname: loc.pathname, search: `?${params.toString()}` });
    }
  };

  const handleKeyDown = (event) => {
    if (!onSelect) {
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(agent);
    }
  };

  return (
    <Card
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-pressed={onSelect ? isSelected : undefined}
      onClick={onSelect ? handleSelect : undefined}
      onKeyDown={onSelect ? handleKeyDown : undefined}
      className={cn(
        // ensure a consistent minimum width so cards don't collapse when sidebars shrink
        // include a transparent border by default so hover/selected borders don't shift layout
        'min-w-[20rem] w-full flex h-full flex-col justify-between border border-border',
        onSelect &&
          'cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:shadow-lg hover:border-primary/60 hover:ring-1 hover:ring-ring',
        isSelected && 'border-primary/60 shadow-lg ring-1 ring-ring'
      )}
    >
      <CardHeader className="flex flex-row items-start gap-3 p-2">
        <AgentIcon avatar={avatar} />

        <div className="space-y-2 min-w-0 flex-1">
          <CardTitle className="text-lg font-semibold truncate">{agentName}</CardTitle>

          <Tooltip>
            <TooltipTrigger asChild>
              <CardDescription
                ref={descriptionRef}
                tabIndex={0}
                className={cn('line-clamp-3 leading-5 min-w-0 break-words')}
              >
                {agentDescription}
              </CardDescription>
            </TooltipTrigger>
          </Tooltip>
        </div>

        {/* RIGHT SIDE OPTIONS MENU */}
        <div className="ml-auto flex items-start">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="More options"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent/50"
                onClick={(e) => e.stopPropagation()}
              >
                <IconDotsVertical className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
              align="end"
              className="rounded-md bg-neutral-900 border border-neutral-800 text-center"
            >
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  navigate({
                    pathname: `/agents/${agentId}/edit`,
                    search: `?back=${loc.pathname}`,
                  });
                }}
                className="rounded-sm text-white hover:bg-neutral-800 focus:bg-neutral-800 border-0 hover:border-0"
              >
                Edit
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>
      <CardFooter className="flex items-center justify-between border-t border-border p-2 min-w-0">
        <span className="text-xs text-foreground truncate">
          {createdDate ? (
            <span className="text-xs text-muted-foreground">{createdDate}</span>
          ) : null}
        </span>
        <span className="text-xs text-muted-foreground truncate">
          <b>{providerLabel}</b> - {modelLabel}
        </span>
      </CardFooter>
    </Card>
  );
}

function AgentsSkeleton() {
  return (
    <div className="grid items-stretch gap-6 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
      {Array.from({ length: 10 }).map((_, index) => (
        <Card
          key={index}
          className="min-w-[20rem] w-full flex h-full flex-col justify-between border border-border"
        >
          <CardHeader className="flex flex-row items-start gap-3 p-2">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <div className="flex-1 space-y-2 min-w-0">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </CardHeader>

          <CardFooter className="flex items-center justify-between border-t border-border/50 p-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-16" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

function Agents() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [agents, setAgents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const {
    selectedAgent,
    selectAgent,
    clearAgentSelection,
    openCreateAgentDialog,
    isAgentSidebarOpen,
    rightSidebarContainerRef,
  } = useAgentSidebar();

  const chatState = useAppSelector((state) => state.chat.agentChats);
  //  Open AgentChatSidebar during page refreshes.
  const setAgntIfInSp = useEffectEvent((data) => {
    const agntIdSp = searchParams.get(AGENT_ID);

    if (!agntIdSp) return;

    const agId = data.filter((e) => e.id === agntIdSp);

    if (!agId) return;

    selectAgent(agId[0]);
  });

  useEffect(() => {
    let isMounted = true;

    const fetchAgents = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await getAgents();
        const data = Array.isArray(response?.data) ? response.data : [];

        if (isMounted) {
          setAgents(data);

          setAgntIfInSp(data);
        }
      } catch (fetchError) {
        if (isMounted) {
          const message =
            fetchError instanceof Error ? fetchError.message : 'Unable to load agents right now.';
          setError(message);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchAgents();

    return () => {
      isMounted = false;
    };
  }, []);

  const hasAgents = agents.length > 0;

  useEffect(() => {
    if (!selectedAgent) {
      return;
    }

    const isStillPresent = agents.some((agent) => agent.id === selectedAgent.id);

    if (!isStillPresent) {
      clearAgentSelection();
    }
  }, [agents, selectedAgent, clearAgentSelection]);

  const handleAgentSelect = useCallback(
    (agent) => {
      if (agent) {
        selectAgent(agent);

        if (chatState[agent.id]) {
          // Without setTimeout, searchParams wouldn't update.
          setTimeout(() => {
            const { conversationId } = chatState[agent.id];
            searchParams.set(CHAT_ID, conversationId);
            searchParams.set(AGNT_CHAT_PAN_STAT, PAR);
            searchParams.set(AGENT_ID, agent.id);

            setSearchParams(searchParams, { replace: true });
          }, 0);
        } else {
          setTimeout(() => {
            searchParams.delete(CHAT_ID);
            searchParams.set(AGNT_CHAT_PAN_STAT, PAR);
            searchParams.set(AGENT_ID, agent.id);

            setSearchParams(searchParams, { replace: true });
          }, 0);
        }
      }
    },
    [selectAgent, chatState, searchParams, setSearchParams]
  );

  const isSidebarOpen = Boolean(
    isAgentSidebarOpen && selectedAgent && rightSidebarContainerRef?.current
  );

  return (
    <ResizableLayout>
      <ResizableLayout.LeftPanel>
        <section className="space-y-6 px-4 py-6 lg:px-8">
          <header className="space-y-2">
            <h1 className="text-3xl font-semibold text-foreground">Agents</h1>
            <p className="text-muted-foreground">
              Manage your roster of AI agents and review their configurations in one place.
            </p>
          </header>

          {isLoading ? (
            <AgentsSkeleton />
          ) : error ? (
            <Card className="border-destructive/40 bg-destructive/5 text-destructive">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Unable to load agents</CardTitle>
                <CardDescription className="text-destructive/80">{error}</CardDescription>
              </CardHeader>
            </Card>
          ) : hasAgents ? (
            <div className="grid items-stretch gap-3 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
              {agents.map((agent) => (
                <AgentCard
                  key={agent.id}
                  agent={agent}
                  isSelected={selectedAgent?.id === agent.id}
                  onSelect={handleAgentSelect}
                />
              ))}
            </div>
          ) : (
            <Empty className="border border-dashed border-border/70 bg-card/50">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <IconFolderCode className="h-10 w-10 text-muted-foreground" />
                </EmptyMedia>
                <EmptyTitle>No agents yet</EmptyTitle>
                <EmptyDescription>
                  Create your first agent to start building conversational and workflow experiences.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  type="button"
                  className="bg-[#4468AE] dark:text-[#E0E6FF] hover:bg-[#4468AE]/85"
                  onClick={openCreateAgentDialog}
                >
                  Create Agent
                </Button>
              </EmptyContent>
            </Empty>
          )}
        </section>
      </ResizableLayout.LeftPanel>

      {isSidebarOpen && (
        <ResizableLayout.RightPanel isSelectedAgent={Boolean(selectedAgent)} className="flex">
          <AgentChatSidebar
            key={selectedAgent.id}
            agent={selectedAgent}
            onClose={clearAgentSelection}
            className="flex"
          />
        </ResizableLayout.RightPanel>
      )}
    </ResizableLayout>
  );
}

export default Agents;

AgentCard.propTypes = {
  agent: PropTypes.object.isRequired,
  isSelected: PropTypes.bool,
  onSelect: PropTypes.func,
};
