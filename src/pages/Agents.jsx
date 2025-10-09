/* eslint-disable react/prop-types */
import { useCallback, useEffect, useRef, useState } from 'react';

import { IconFolderCode } from '@tabler/icons-react';

import { useAgentSidebar } from '@/components/app-layout';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getAgents } from '@/services/apiService';
import { cn } from '@/lib/utils';
import { getAgentAvatar } from '@/utils/agent-assets';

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
  const avatar = getAgentAvatar(agent);
  const createdDate = formatCreatedDate(agent.created_at);
  const descriptionRef = useRef(null);
  const [isDescriptionOverflowing, setIsDescriptionOverflowing] = useState(false);

  useEffect(() => {
    const element = descriptionRef.current;

    if (!element) {
      return undefined;
    }

    const updateOverflowState = () => {
      if (!descriptionRef.current) return;

      const { scrollHeight, clientHeight } = descriptionRef.current;
      const isOverflowing = scrollHeight - clientHeight > 1;
      setIsDescriptionOverflowing((previous) =>
        previous === isOverflowing ? previous : isOverflowing
      );
    };

    updateOverflowState();

    if (typeof ResizeObserver !== 'function') {
      return undefined;
    }

    const resizeObserver = new ResizeObserver(updateOverflowState);
    resizeObserver.observe(element);

    return () => {
      resizeObserver.disconnect();
    };
  }, [agentDescription]);

  const handleSelect = () => {
    if (onSelect) {
      onSelect(agent);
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
        'min-w-[20rem] w-full flex h-full flex-col justify-between border border-transparent',
        onSelect &&
        'cursor-pointer transition-shadow transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:shadow-lg hover:border-primary/60 hover:ring-1 hover:ring-ring',
        isSelected && 'border-primary/60 shadow-lg ring-1 ring-ring'
      )}
    >
      <CardHeader className="flex flex-row items-start gap-4 pb-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
          {avatar.type === 'icon' && avatar.Component ? (
            <avatar.Component
              role="img"
              aria-label={avatar.ariaLabel}
              className={cn('h-8 w-8 text-emerald-500', avatar.className)}
            />
          ) : (
            <img src={avatar.src} alt={avatar.alt} className="h-8 w-8 object-contain" />
          )}
        </div>
        <div className="space-y-2 min-w-0">
          <CardTitle className="text-xl">{agentName}</CardTitle>
          <Tooltip>
            <TooltipTrigger asChild>
              <CardDescription
                ref={descriptionRef}
                className={cn(
                  'line-clamp-3 leading-6 min-w-0 break-words',
                  isDescriptionOverflowing ? 'cursor-help' : undefined
                )}
                tabIndex={isDescriptionOverflowing ? 0 : undefined}
              >
                {agentDescription}
              </CardDescription>
            </TooltipTrigger>
            {isDescriptionOverflowing ? (
              <TooltipContent className="max-w-xs whitespace-pre-line leading-6">
                {agentDescription}
              </TooltipContent>
            ) : null}
          </Tooltip>
          <CardDescription>
            {createdDate ? (
              <p className="text-xs text-muted-foreground">Created {createdDate}</p>
            ) : null}
          </CardDescription>
        </div>
      </CardHeader>
      <CardFooter className="flex items-center justify-between border-t border-border/50 pt-4 min-w-0">
        <span className="text-sm font-medium capitalize text-foreground truncate">{providerLabel}</span>
        <span className="text-sm text-muted-foreground truncate">{modelLabel}</span>
      </CardFooter>
    </Card>
  );
}

function AgentsSkeleton() {
  return (
    <div className="grid items-stretch gap-6 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
      {Array.from({ length: 3 }).map((_, index) => (
        <Card key={index} className="flex h-full flex-col justify-between">
          <CardHeader className="flex flex-row items-start gap-4 pb-4">
            <Skeleton className="h-12 w-12 rounded-xl" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-5 w-3/5" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-3 pt-0">
            <Skeleton className="h-4 w-1/2" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-7 w-24 rounded-full" />
              <Skeleton className="h-7 w-28 rounded-full" />
            </div>
          </CardContent>
          <CardFooter className="flex items-center justify-between border-t border-border/50 pt-4">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-16" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

function Agents() {
  const [agents, setAgents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const { selectedAgent, selectAgent, clearAgentSelection, openCreateAgentDialog } =
    useAgentSidebar();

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
      }
    },
    [selectAgent]
  );

  return (
    <section className="space-y-6">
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
        <div className="grid items-stretch gap-6 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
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
            <Button type="button" onClick={openCreateAgentDialog}>
              Create Agent
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </section>
  );
}

export default Agents;
