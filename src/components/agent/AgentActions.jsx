import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';

import { IconDotsVertical } from '@tabler/icons-react';
import { Edit, Globe, GlobeLock, Trash2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

import { AgentPublishDialog } from '@/components/agent/AgentPublishDialog';
import { AgentUnpublishDialog } from '@/components/agent/AgentUnpublishDialog';
import { useAgentSidebar } from '@/components/app-layout/useAgentSidebar';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { AGNTS_KEY } from '@/constants/agents-constants';
import { cn } from '@/lib/utils';
import { deleteAgent, publishAgent, unpublishAgent } from '@/services/apiService';

/**
 * Three-dot options menu (edit / publish / delete) plus its confirmation dialogs.
 * Shared by the grid card and the list row so the action logic lives in one place.
 */
export function AgentActions({ agent, isSelected = false, triggerClassName }) {
  const { t } = useTranslation('agents');
  const agentId = agent.id;
  const agentName = agent.name || t('untitledAgent');
  const isPublic = agent.visibility === 'public';

  const [open, setOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [unpublishOpen, setUnpublishOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [publishLoading, setPublishLoading] = useState(false);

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

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            data-testid={`agent-options-${agentId}`}
            aria-label={t('moreOptions')}
            className={cn(
              'inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
              triggerClassName
            )}
            onClick={(e) => e.stopPropagation()}
          >
            <IconDotsVertical className="h-4 w-4" />
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="end"
          className="w-40 p-1"
          style={{ zIndex: 200 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            data-testid={`agent-edit-${agentId}`}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              navigate({
                pathname: `/agents/${agentId}/edit`,
                search: `?back=${loc.pathname}`,
              });
            }}
          >
            <Edit className="size-3.5 text-muted-foreground" />
            {t('edit')}
          </button>

          <button
            type="button"
            data-testid={`agent-publish-${agentId}`}
            disabled={publishLoading}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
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
            {isPublic ? (
              <GlobeLock className="size-3.5 text-muted-foreground" />
            ) : (
              <Globe className="size-3.5 text-muted-foreground" />
            )}
            {isPublic ? t('unpublish', 'Unpublish') : t('publish', 'Publish')}
          </button>

          <Separator className="my-1" />

          <button
            type="button"
            data-testid={`agent-delete-${agentId}`}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-destructive transition-colors hover:bg-destructive/10"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              setDeleteOpen(true);
            }}
          >
            <Trash2 className="size-3.5" />
            {t('delete', 'Delete')}
          </button>
        </PopoverContent>
      </Popover>

      {/* Rendered as siblings so dialog clicks don't bubble through the card's onClick. */}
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

AgentActions.propTypes = {
  agent: PropTypes.object.isRequired,
  isSelected: PropTypes.bool,
  triggerClassName: PropTypes.string,
};
