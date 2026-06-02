import { startTransition, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { IconDotsVertical, IconFolderCode } from '@tabler/icons-react';

import { AgentIcon } from '@/components/agent-icon';
import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import { AgentPublishDialog } from '@/components/agent/AgentPublishDialog';
import { AgentUnpublishDialog } from '@/components/agent/AgentUnpublishDialog';
import { useAgentSidebar } from '@/components/app-layout/useAgentSidebar';
import SuspenseWithErrBry from '@/components/suspense-with-err-bry';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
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
import { useAppDispatch } from '@/hooks/useRedux';
import { resolveHistorySelection } from '@/lib/conv-hist-utils';
import { cn } from '@/lib/utils';
import { setAgentConversationHistory } from '@/redux/slices/agentChatSlice';
import { getAgents, deleteAgent, publishAgent, unpublishAgent } from '@/services/apiService';
import { getAgentAvatar } from '@/utils/agent-assets';
import { useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import PropTypes from 'prop-types';
import { useLocation, useNavigate } from 'react-router-dom';
import { Edit, Globe, GlobeLock, Plus, Trash2 } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ProviderIcon } from '@/components/icons/provider-icon';
import { toast } from 'sonner';
import { AGNTS_KEY } from '@/constants/agents-constants';
import StickToBottom from '@/components/stick-to-bottom';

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
  const { t } = useTranslation('agents');
  const agentName = agent.name || t('untitledAgent');
  const agentDescription = agent.description || t('noDescription');
  const providerLabel = agent.provider;
  const modelLabel = agent.model?.replace(/-\d{8}$/, '');
  const agentId = agent.id;
  const [open, setOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [unpublishOpen, setUnpublishOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [publishLoading, setPublishLoading] = useState(false);
  const isPublic = agent.visibility === 'public';
  const avatar = getAgentAvatar(agent);
  const createdDate = formatCreatedDate(agent.created_at);

  const descriptionRef = useRef(null);
  const queryClient = useQueryClient();
  const { clearAgentSelection } = useAgentSidebar();

  const loc = useLocation();
  const navigate = useNavigate();

  const handleDeleteConfirm = async () => {
    setDeleteLoading(true);
    try {
      await deleteAgent(agentId);
      if (isSelected) clearAgentSelection();
      queryClient.invalidateQueries({ queryKey: [AGNTS_KEY] });
      toast.success(t('deleteSuccess', 'Agent deleted'));
    } catch (err) {
      toast.error(err?.message || t('deleteError', 'Failed to delete agent'));
    } finally {
      setDeleteLoading(false);
      setDeleteOpen(false);
    }
  };

  const handlePublishAgent = async () => {
    setPublishLoading(true);
    try {
      await publishAgent(agentId);
      toast.success(t('publishSuccess', 'Agent published'));
      queryClient.invalidateQueries({ queryKey: [AGNTS_KEY] });
    } catch (err) {
      toast.error(err?.message || t('publishError', 'Failed to publish agent'));
      throw err;
    } finally {
      setPublishLoading(false);
    }
  };

  const handleUnpublishAgent = async () => {
    setPublishLoading(true);
    try {
      await unpublishAgent(agentId);
      toast.success(t('unpublishSuccess', 'Agent unpublished'));
      queryClient.invalidateQueries({ queryKey: [AGNTS_KEY] });
    } catch (err) {
      toast.error(err?.message || t('unpublishError', 'Failed to unpublish agent'));
      throw err;
    } finally {
      setPublishLoading(false);
    }
  };

  const handlePublishConfirm = async () => {
    try {
      await handlePublishAgent();
      setPublishOpen(false);
    } catch {
      // keep dialog open so user can retry after an API failure
    }
  };

  const handleUnpublishConfirm = async () => {
    try {
      await handleUnpublishAgent();
      setUnpublishOpen(false);
    } catch {
      // keep dialog open so user can retry after an API failure
    }
  };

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
    <>
      <Card
        role={onSelect ? 'button' : undefined}
        tabIndex={onSelect ? 0 : undefined}
        aria-pressed={onSelect ? isSelected : undefined}
        onClick={onSelect ? handleSelect : undefined}
        onKeyDown={onSelect ? handleKeyDown : undefined}
        data-testid={`agent-card-${agentId}`}
        className={cn(
          // ensure a consistent minimum width so cards don't collapse when sidebars shrink
          // include a transparent border by default so hover/selected borders don't shift layout
          'min-w-[20rem] w-full flex h-full flex-col justify-between border border-secondary',
          onSelect &&
            'cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          isSelected && 'shadow-lg ring-1 ring-ring bg-sidebar'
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
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  data-testid={`agent-options-${agentId}`}
                  aria-label={t('moreOptions')}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground hover:opacity-80"
                  onClick={(e) => e.stopPropagation()}
                >
                  <IconDotsVertical className="h-4 w-4" />
                </button>
              </PopoverTrigger>

              <PopoverContent align="end" className="w-36 p-0" style={{ zIndex: 200 }}>
                <button
                  data-testid={`agent-edit-${agentId}`}
                  className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate({
                      pathname: `/agents/${agentId}/edit`,
                      search: `?back=${loc.pathname}`,
                    });
                  }}
                >
                  <Edit className="h-4 w-4" />
                  {t('edit')}
                </button>
                <button
                  data-testid={`agent-publish-${agentId}`}
                  className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
                  disabled={publishLoading}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                    if (isPublic) {
                      setUnpublishOpen(true);
                      return;
                    }

                    setPublishOpen(true);
                  }}
                >
                  {isPublic ? <GlobeLock className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
                  {isPublic ? t('unpublish', 'Unpublish') : t('publish', 'Publish')}
                </button>
                <button
                  data-testid={`agent-delete-${agentId}`}
                  className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2 text-destructive"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                    setDeleteOpen(true);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                  {t('delete', 'Delete')}
                </button>
              </PopoverContent>
            </Popover>
          </div>
        </CardHeader>
        <CardFooter className="flex items-center justify-between border-t border-border p-2 min-w-0">
          <span className="text-xs text-foreground truncate">
            {createdDate ? (
              <span className="text-xs text-muted-foreground">{createdDate}</span>
            ) : null}
          </span>
          <span className="text-xs text-muted-foreground truncate flex">
            {providerLabel || modelLabel ? (
              <>
                {providerLabel && (
                  <ProviderIcon
                    className="h-4 w-4 inline-block"
                    provider={providerLabel.toLowerCase()}
                  />
                )}

                {providerLabel && modelLabel && <span className="mx-1"></span>}
                {modelLabel}
              </>
            ) : null}
          </span>
        </CardFooter>
      </Card>

      {/* Rendered outside Card so dialog clicks don't bubble through Card's onClick (React portal event propagation). */}
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteConfirm}
        title={t('deleteTitle', 'Delete Agent')}
        description={t(
          'deleteConfirm',
          `Are you sure you want to delete "${agentName}"? This action cannot be undone.`
        )}
        confirmText={t('delete', 'Delete')}
        loading={deleteLoading}
      />

      <AgentPublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        agentName={agentName}
        busy={publishLoading}
        onConfirm={handlePublishConfirm}
      />

      <AgentUnpublishDialog
        open={unpublishOpen}
        onOpenChange={setUnpublishOpen}
        agentName={agentName}
        busy={publishLoading}
        onConfirm={handleUnpublishConfirm}
      />
    </>
  );
}

AgentCard.propTypes = {
  agent: PropTypes.object.isRequired,
  isSelected: PropTypes.bool,
  onSelect: PropTypes.func,
};

function AgentsSkeleton() {
  return (
    <div className="grid items-stretch gap-6 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
      {Array.from({ length: 12 }).map((_, index) => (
        <Card
          key={index}
          className="min-w-[20rem] w-full flex h-full flex-col justify-between border border-secondary"
        >
          <CardHeader className="flex flex-row items-start gap-3 p-2">
            <Skeleton className="h-10 w-10 rounded-xl bg-secondary" />
            <div className="flex-1 space-y-2 min-w-0">
              <Skeleton className="h-4 w-1/2 bg-secondary" />
              <Skeleton className="h-3 w-full bg-secondary" />
              <Skeleton className="h-3 w-4/5 bg-secondary" />
            </div>
          </CardHeader>

          <CardFooter className="flex items-center justify-between border-t border-border/50 p-2">
            <Skeleton className="h-3 w-24 bg-secondary" />
            <Skeleton className="h-3 w-16 bg-secondary" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

function AgentsGrid() {
  const { t } = useTranslation('agents');
  const { selectedAgent, openCreateAgentDialog, selectAgent } = useAgentSidebar();

  const { data: agents } = useSuspenseQuery({
    queryKey: [AGNTS_KEY],
    queryFn: async ({ signal }) => {
      const { data } = await getAgents(signal);

      return Array.isArray(data) ? data : [];
    },
    staleTime: 10 * 60 * 1000, // 10 minutes
  });

  return (
    <>
      {!!agents.length && (
        <div className="grid items-stretch gap-3 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
          {agents
            ?.filter((agent) => agent.isFlow === false)
            .map((agent) => (
              <AgentCard
                key={agent.id}
                agent={agent}
                isSelected={selectedAgent?.id === agent.id}
                onSelect={() => startTransition(() => selectAgent(agent))}
              />
            ))}
        </div>
      )}

      {!agents.length && (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <IconFolderCode className="h-10 w-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>{t('noAgents')}</EmptyTitle>
            <EmptyDescription>{t('createFirst')}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" variant="primary" onClick={openCreateAgentDialog}>
              {t('createButton')}
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </>
  );
}

function ErrorFallback({ error }) {
  const { t } = useTranslation('agents');
  return (
    <Card className="text-destructive">
      <CardHeader className="pb-2">
        <CardTitle>{t('listTitle')}</CardTitle>
        <CardDescription className="text-destructive">
          {error?.message ?? error ?? t('createError')}
        </CardDescription>
      </CardHeader>
    </Card>
  );
}

ErrorFallback.propTypes = {
  error: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
};

export default function Agents() {
  const { t } = useTranslation('agents');
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { selectedAgent, clearAgentSelection, openCreateAgentDialog, selectAgent } =
    useAgentSidebar();
  const pendingHistorySelection = location.state?.pendingHistorySelection;

  const isSidebarOpen = Boolean(selectedAgent);

  useEffect(() => {
    if (!pendingHistorySelection?.id) {
      return;
    }

    let isCancelled = false;

    navigate(
      {
        pathname: location.pathname,
        search: location.search,
      },
      {
        replace: true,
        state: null,
      }
    );

    const openPendingConversation = async () => {
      try {
        const selection = await resolveHistorySelection(pendingHistorySelection);

        if (!selection || isCancelled) {
          return;
        }

        selectAgent(selection.agent);
        dispatch(
          setAgentConversationHistory({
            agentId: selection.agent.id,
            messages: selection.normalizedMessages,
            conversationId: selection.conversationData.id,
          })
        );
      } catch (error) {
        console.error('Failed to open pending conversation history', error);
        toast.error(error?.message || t('agent-chat:errorLoadConversation'));
      }
    };

    openPendingConversation();

    return () => {
      isCancelled = true;
    };
  }, [
    dispatch,
    location.pathname,
    location.search,
    navigate,
    pendingHistorySelection,
    selectAgent,
    t,
  ]);

  return (
    <ResizableLayout>
      <ResizableLayout.LeftPanel>
        <section className="space-y-6 px-4 py-6 lg:px-8">
          <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <h1 className="text-3xl font-semibold text-foreground" data-testid="agents-heading">
                {t('listTitle')}
              </h1>
              <p className="text-muted-foreground">{t('listSubtitle')}</p>
            </div>
            <div className="flex-shrink-0">
              <Button
                variant="primary"
                onClick={() => openCreateAgentDialog()}
                data-testid="create-agent-button"
              >
                <Plus className="h-4 w-4" />
                {t('createButton')}
              </Button>
            </div>
          </header>

          <SuspenseWithErrBry
            fallback={<AgentsSkeleton />}
            errorFallback={({ error }) => <ErrorFallback error={error} />}
          >
            <AgentsGrid />
          </SuspenseWithErrBry>
        </section>
      </ResizableLayout.LeftPanel>

      {isSidebarOpen && (
        <ResizableLayout.RightPanel isSelectedAgent={isSidebarOpen} className="flex">
          <StickToBottom className="w-full">
            <AgentChatSidebar
              key={selectedAgent.id}
              agent={selectedAgent}
              onClose={clearAgentSelection}
              className="flex"
            />
          </StickToBottom>
        </ResizableLayout.RightPanel>
      )}
    </ResizableLayout>
  );
}
