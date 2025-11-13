/* eslint-disable react/prop-types */
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useRef, useState } from 'react';

import { IconDotsVertical, IconTopologyStar3 } from '@tabler/icons-react';

import { Button } from '@/components/ui/button';
import {
  Card,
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
import { getFlows } from '@/services/apiService';
import { cn } from '@/lib/utils';
import { useAgentSidebar } from '@/components/app-layout';
import { toast } from 'sonner';
import { AgentChatSidebar } from '@/components/agent-chat-sidebar';

function formatDate(value) {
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

function FlowCard({ flow, isSelected = false, onSelect }) {
  const flowName = flow.name || 'Untitled flow';
  const flowDescription = flow.description || 'No description available for this flow yet.';
  const version = flow.version ? `v${flow.version}` : '—';
  const startNode = flow.start_node || 'Not configured';
  const nodes = Array.isArray(flow.nodes) ? flow.nodes : [];
  const nodeCount = nodes.length;
  const highlightedNodes = nodes.slice(0, 3);
  const lastUpdatedDate = formatDate(flow.updated_at || flow.created_at);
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
  }, [flowDescription]);

  const handleSelect = () => {
    if (onSelect) {
      onSelect(flow);
    }
  };

  const handleKeyDown = (event) => {
    if (!onSelect) {
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(flow);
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
        'min-w-[20rem] w-full flex h-full flex-col justify-between border border-border',
        onSelect &&
          'cursor-pointer transition-shadow transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:shadow-lg hover:border-primary/60 hover:ring-1 hover:ring-ring',
        isSelected && 'border-primary/60 shadow-lg ring-1 ring-ring'
      )}
    >
      <CardHeader className="space-y-4 p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-primary">
            <IconTopologyStar3 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="text-lg font-semibold">{flowName}</CardTitle>
            <Tooltip>
              <TooltipTrigger asChild>
                <CardDescription
                  ref={descriptionRef}
                  className={cn(
                    'line-clamp-3 leading-5 min-w-0 break-words',
                    isDescriptionOverflowing ? 'cursor-help' : undefined
                  )}
                  tabIndex={isDescriptionOverflowing ? 0 : undefined}
                >
                  {flowDescription}
                </CardDescription>
              </TooltipTrigger>
              {isDescriptionOverflowing ? (
                <TooltipContent className="max-w-xs whitespace-pre-line leading-6">
                  {flowDescription}
                </TooltipContent>
              ) : null}
            </Tooltip>
          </div>
          <div className="ml-auto flex items-start gap-2">
            <span className="inline-flex min-w-[3rem] items-center justify-center rounded-full border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {version}
            </span>
            <button
              type="button"
              aria-label="More options"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <IconDotsVertical className="h-4 w-4" />
            </button>
          </div>
        </div>
        {nodeCount > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {highlightedNodes.map((node) => (
              <span
                key={node.id}
                className="rounded-full border border-border/60 bg-accent/30 px-2 py-0.5 text-xs text-muted-foreground"
              >
                {node.name || node.id}
              </span>
            ))}
            {nodeCount > highlightedNodes.length ? (
              <span className="text-xs text-muted-foreground">
                +{nodeCount - highlightedNodes.length} more
              </span>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground/80">No steps configured yet.</p>
        )}
      </CardHeader>
      <CardFooter className="flex flex-wrap items-center gap-2 border-t border-border/60 p-3 text-xs text-muted-foreground">
        <span className="truncate">
          Start node:{' '}
          <span className="text-foreground">{startNode}</span>
        </span>
        <span className="ml-auto whitespace-nowrap">
          {nodeCount} {nodeCount === 1 ? 'step' : 'steps'}
          {lastUpdatedDate ? ` • Updated ${lastUpdatedDate}` : null}
        </span>
      </CardFooter>
    </Card>
  );
}

function FlowsSkeleton() {
  return (
    <div className="grid items-stretch gap-6 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
      {Array.from({ length: 10 }).map((_, index) => (
        <Card
          key={index}
          className="min-w-[20rem] w-full flex h-full flex-col justify-between border border-border"
        >
          <CardHeader className="space-y-3 p-4">
            <div className="flex items-start gap-3">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <div className="flex-1 space-y-2 min-w-0">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </div>
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-4 flex-1 rounded-full" />
              <Skeleton className="h-4 flex-1 rounded-full" />
              <Skeleton className="h-4 flex-1 rounded-full" />
            </div>
          </CardHeader>
          <CardFooter className="flex items-center justify-between border-t border-border/50 p-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-20" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

function extractPrimaryAgentFromFlow(flow) {
  if (!flow) {
    return null;
  }

  const nodes = Array.isArray(flow.nodes) ? flow.nodes : [];
  const agentNode = nodes.find(
    (node) => node?.type === 'agent_call' && node?.config?.agent_id
  );

  if (!agentNode) {
    return null;
  }

  const config = agentNode.config ?? {};

  return {
    id: config.agent_id,
    name: flow.name || agentNode.name || 'Flow agent',
    description: flow.description || config.message || '',
    provider: agentNode.provider,
    model: agentNode.model,
    config,
    flow_id: flow.id,
    flow_name: flow.name,
  };
}

function Flows() {
  const [flows, setFlows] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const {
    selectAgent,
    selectedAgent,
    clearAgentSelection,
    isAgentSidebarOpen,
    isAgentSidebarExpanded,
    toggleAgentSidebarExpand,
    rightSidebarContainerRef,
  } = useAgentSidebar();

  useEffect(() => {
    let isMounted = true;

    const fetchFlows = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await getFlows();
        const data = Array.isArray(response?.data) ? response.data : [];

        if (isMounted) {
          setFlows(data);
        }
      } catch (fetchError) {
        if (isMounted) {
          const message =
            fetchError instanceof Error ? fetchError.message : 'Unable to load flows right now.';
          setError(message);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchFlows();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedAgent?.flow_id) {
      return;
    }

    const isStillPresent = flows.some((flow) => flow.id === selectedAgent.flow_id);

    if (!isStillPresent) {
      clearAgentSelection();
    }
  }, [flows, selectedAgent, clearAgentSelection]);

  const handleFlowSelect = useCallback(
    (flow) => {
      const agentFromFlow = extractPrimaryAgentFromFlow(flow);

      if (!agentFromFlow) {
        toast.error('This flow has no agent step yet.');
        return;
      }

      selectAgent(agentFromFlow);
    },
    [selectAgent]
  );

  const hasFlows = flows.length > 0;

  const sidebarPortal =
    isAgentSidebarOpen &&
    selectedAgent &&
    rightSidebarContainerRef?.current
      ? createPortal(
          <AgentChatSidebar
            key={selectedAgent.id}
            agent={selectedAgent}
            onClose={clearAgentSelection}
            isExpanded={isAgentSidebarExpanded}
            onToggleExpand={toggleAgentSidebarExpand}
          />,
          rightSidebarContainerRef.current
        )
      : null;

  return (
    <>
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold text-foreground">Flows</h1>
          <p className="text-muted-foreground">
            Draft, orchestrate, and monitor flow executions from this workspace.
          </p>
        </header>

        {isLoading ? (
          <FlowsSkeleton />
        ) : error ? (
          <Card className="border-destructive/40 bg-destructive/5 text-destructive">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Unable to load flows</CardTitle>
              <CardDescription className="text-destructive/80">{error}</CardDescription>
            </CardHeader>
          </Card>
        ) : hasFlows ? (
          <div className="grid items-stretch gap-3 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
            {flows.map((flow) => (
              <FlowCard
                key={flow.id}
                flow={flow}
                onSelect={handleFlowSelect}
                isSelected={selectedAgent?.flow_id === flow.id}
              />
            ))}
          </div>
        ) : (
          <Empty className="border border-dashed border-border/70 bg-card/50">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconTopologyStar3 className="h-10 w-10 text-muted-foreground" />
              </EmptyMedia>
              <EmptyTitle>No flows yet</EmptyTitle>
              <EmptyDescription>
                Build your first flow to connect agents, automations, and integrations together.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                className="bg-[#4468AE] dark:text-[#E0E6FF] hover:bg-[#4468AE]/85"
              >
                Create Flow
              </Button>
            </EmptyContent>
          </Empty>
        )}
      </section>
      {sidebarPortal}
    </>
  );
}

export default Flows;
