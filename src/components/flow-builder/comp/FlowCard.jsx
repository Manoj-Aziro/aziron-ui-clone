import { IconDotsVertical } from '@tabler/icons-react';
import { ArrowRight, Clock, Globe, ListOrdered, Lock, Pencil, Trash2, Zap } from 'lucide-react';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import PropTypes from 'prop-types';

import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

import { Badge } from '@/components/ui/badge';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

import { Separator } from '@/components/ui/separator';
import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
import { useAuthUser } from '@/hooks/use-auth';
import { cn } from '@/lib/utils';
import { getTimeAgo } from '../utils';
import { FlowAccessBadge } from './FlowBadges';
import { isFlowFailed } from './flowStatus';
import { flowTileGradient } from './flowTile';

const flowPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  name: PropTypes.string,
  description: PropTypes.string,
  user_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  read_only: PropTypes.bool,
  visibility: PropTypes.string,
  version: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  step_count: PropTypes.number,
  steps: PropTypes.array,
  execution_count: PropTypes.number,
  runs: PropTypes.number,
  last_execution: PropTypes.shape({
    completed_at: PropTypes.string,
    started_at: PropTypes.string,
    status: PropTypes.string,
  }),
  lastRun: PropTypes.string,
});

function FlowCardActions({
  canDelete,
  canEdit,
  canPublish,
  canUnpublish,
  flow,
  onDeleteFlow,
  onEditFlow,
  onOpenFlow,
  onPublishFlow,
  onUnpublishFlow,
  open,
  setOpen,
  t,
}) {
  const handleEdit = (event) => {
    event.stopPropagation();
    setOpen(false);
    if (onEditFlow) {
      onEditFlow(flow);
    } else {
      onOpenFlow(flow);
    }
  };

  const handlePublish = (event) => {
    event.stopPropagation();
    setOpen(false);
    onPublishFlow?.(flow);
  };

  const handleUnpublish = (event) => {
    event.stopPropagation();
    setOpen(false);
    onUnpublishFlow?.(flow);
  };

  const handleDelete = (event) => {
    event.stopPropagation();
    setOpen(false);
    onDeleteFlow?.(flow);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t('moreOptions')}
          onClick={(event) => {
            event.stopPropagation();
            setOpen((prev) => !prev);
          }}
          className={cn(
            'inline-flex size-[26px] shrink-0 items-center justify-center rounded-md transition-all duration-150',
            'hover:bg-accent hover:text-foreground',
            'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
            'text-muted-foreground',
            open
              ? 'pointer-events-auto translate-y-0 opacity-100'
              : 'pointer-events-none -translate-y-0.5 opacity-0 group-hover/card:pointer-events-auto group-hover/card:translate-y-0 group-hover/card:opacity-100'
          )}
        >
          <IconDotsVertical className="h-4 w-4" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-40 p-1"
        style={{ zIndex: 200 }}
        onClick={(event) => event.stopPropagation()}
      >
        {canEdit && (
          <button
            type="button"
            onClick={handleEdit}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            <Pencil className="size-3.5 text-muted-foreground" />
            {t('actions.editFlow', 'Edit flow')}
          </button>
        )}

        {canPublish && (
          <button
            type="button"
            onClick={handlePublish}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            <Globe className="size-3.5 text-muted-foreground" />
            {t('actions.publishFlow', 'Publish')}
          </button>
        )}

        {canUnpublish && (
          <button
            type="button"
            onClick={handleUnpublish}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            <Lock className="size-3.5 text-muted-foreground" />
            {t('actions.unpublishFlow', 'Unpublish')}
          </button>
        )}

        {canDelete && (
          <>
            <Separator className="my-1" />
            <button
              type="button"
              onClick={handleDelete}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-destructive transition-colors hover:bg-destructive/10"
            >
              <Trash2 className="size-3.5" />
              {t('card.delete', 'Delete')}
            </button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function FlowCard({
  flow,
  index = 0,
  onOpenFlow,
  onEditFlow,
  onDeleteFlow,
  onPublishFlow,
  onUnpublishFlow,
}) {
  const { t } = useTranslation('flows');
  const authUser = useAuthUser();

  const [open, setOpen] = useState(false);
  const currentUserId = authUser?.id || authUser?.user_id || authUser?.userId || null;
  const isOwner = currentUserId && flow?.user_id && String(currentUserId) === String(flow.user_id);
  const isReadOnly = Boolean(flow?.read_only);
  const canEdit = isOwner && !isReadOnly && Boolean(onEditFlow);
  const canDelete = isOwner && !isReadOnly && Boolean(onDeleteFlow);
  const isPublic = flow?.visibility === 'public';
  const canPublish = isOwner && !isReadOnly && !isPublic && Boolean(onPublishFlow);

  const canUnpublish = isOwner && !isReadOnly && isPublic && Boolean(onUnpublishFlow);
  const hasActions = canEdit || canDelete || canPublish || canUnpublish;

  const rawVersion = flow.version ? String(flow.version) : '';

  let versionLabel = 'v1.0.1';
  if (rawVersion) {
    versionLabel = rawVersion;
    if (!rawVersion.startsWith('v')) {
      versionLabel = `v${rawVersion}`;
    }
  }

  const stepCount = Number.isFinite(flow?.step_count) ? flow.step_count : (flow.steps?.length ?? 0);

  const runs = Number.isFinite(flow?.execution_count) ? flow.execution_count : (flow?.runs ?? 0);

  const lastExecutionTime =
    flow?.last_execution?.completed_at || flow?.last_execution?.started_at || flow?.lastRun;

  const lastRunLabel = lastExecutionTime ? getTimeAgo(lastExecutionTime) : 'Never';

  const isFailed = isFlowFailed(flow);

  const gradient = flowTileGradient(flow?.name);

  return (
    <Card
      key={flow.id}
      role="button"
      tabIndex={0}
      hoverable={false}
      style={{ animationDelay: `${Math.min(index, 12) * 40}ms`, animationDuration: '500ms' }}
      className={cn(
        'group/card relative flex w-full cursor-pointer flex-col overflow-hidden rounded-xl bg-card p-4 text-card-foreground shadow-sm',
        'transition-[transform,box-shadow,border-color] duration-200 ease-out',
        'hover:-translate-y-[3px] hover:shadow-lg',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-3 motion-safe:fill-mode-backwards motion-safe:ease-out',
        isFailed
          ? 'border-destructive/30 hover:border-destructive/50'
          : 'border-border hover:border-primary/40'
      )}
      onMouseLeave={() => setOpen(false)}
      onClick={() => onOpenFlow(flow)}
      onKeyDown={(event) => {
        if (event.currentTarget !== event.target) {
          return;
        }

        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpenFlow(flow);
        }
      }}
    >
      {isFailed && (
        <span
          aria-hidden
          className="absolute inset-y-3.5 left-0 w-[3px] rounded-r-sm bg-destructive/85"
        />
      )}

      <div className="flex h-full flex-col justify-between">
        <CardHeader className="flex h-full flex-col gap-2 p-0">
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl text-white transition-transform duration-200 ease-out group-hover/card:scale-[1.14] group-hover/card:[transition-timing-function:cubic-bezier(0.34,1.56,0.64,1)]"
              style={{
                backgroundImage: `linear-gradient(135deg, ${gradient.from}, ${gradient.to})`,
                boxShadow: `inset 0 1px 0 rgb(255 255 255 / 0.32), inset 0 0 0 1px rgb(255 255 255 / 0.14), 0 4px 10px -3px color-mix(in oklch, ${gradient.to} 55%, transparent)`,
              }}
            >
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 z-[2] -translate-x-[130%] opacity-0 group-hover/card:animate-flow-tile-sheen"
                style={{
                  background:
                    'linear-gradient(115deg, transparent 30%, rgb(255 255 255 / 0.45) 50%, transparent 70%)',
                }}
              />
              <FlowTileIcon className="relative z-[1] size-[21px] [filter:drop-shadow(0_1px_1px_rgb(0_0_0_/_0.28))]" />
            </span>

            <div className="min-w-0 flex-1">
              <CardTitle className="truncate text-[15px] font-semibold leading-tight tracking-tight transition-colors group-hover/card:text-primary">
                {flow.name || t('untitled')}
              </CardTitle>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Badge
                  variant="outline"
                  className="h-5 shrink-0 rounded-md border-border bg-muted px-1.5 py-0 font-mono text-[10px] font-medium text-muted-foreground"
                >
                  {versionLabel}
                </Badge>

                <FlowAccessBadge flow={flow} />
              </div>
            </div>

            {hasActions && (
              <FlowCardActions
                canDelete={canDelete}
                canEdit={canEdit}
                canPublish={canPublish}
                canUnpublish={canUnpublish}
                flow={flow}
                onDeleteFlow={onDeleteFlow}
                onEditFlow={onEditFlow}
                onOpenFlow={onOpenFlow}
                onPublishFlow={onPublishFlow}
                onUnpublishFlow={onUnpublishFlow}
                open={open}
                setOpen={setOpen}
                t={t}
              />
            )}
          </div>

          <CardDescription
            className={cn(
              'mt-1 line-clamp-2 min-h-[40px] w-full flex-1 break-words text-sm leading-5 text-muted-foreground',
              !flow.description && 'italic opacity-70'
            )}
          >
            {flow.description || t('noDescription')}
          </CardDescription>
        </CardHeader>

        <CardFooter className="mt-3.5 flex min-w-0 items-center justify-between gap-2 border-t border-border/70 p-0 pt-3 text-xs text-muted-foreground">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Clock className="size-3 shrink-0" aria-hidden />
              {lastRunLabel}
            </span>

            <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
              <Zap className="size-3 shrink-0" aria-hidden />
              {runs.toLocaleString()} runs
            </span>

            <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
              <ListOrdered className="size-3 shrink-0" aria-hidden />
              {stepCount} {stepCount === 1 ? 'step' : 'steps'}
            </span>
          </div>

          <span
            aria-hidden
            className="inline-flex shrink-0 -translate-x-1.5 items-center gap-1 font-semibold text-primary opacity-0 transition-all duration-200 ease-out group-hover/card:translate-x-0 group-hover/card:opacity-100"
          >
            {t('card.open', 'Open')}
            <ArrowRight className="size-3 transition-transform duration-200 group-hover/card:translate-x-0.5" />
          </span>
        </CardFooter>
      </div>
    </Card>
  );
}

FlowCardActions.propTypes = {
  canDelete: PropTypes.bool,
  canEdit: PropTypes.bool,
  canPublish: PropTypes.bool,
  canUnpublish: PropTypes.bool,
  flow: flowPropType,
  onDeleteFlow: PropTypes.func,
  onEditFlow: PropTypes.func,
  onOpenFlow: PropTypes.func,
  onPublishFlow: PropTypes.func,
  onUnpublishFlow: PropTypes.func,
  open: PropTypes.bool,
  setOpen: PropTypes.func,
  t: PropTypes.func,
};

FlowCard.propTypes = {
  flow: flowPropType,
  index: PropTypes.number,
  onOpenFlow: PropTypes.func,
  onEditFlow: PropTypes.func,
  onDeleteFlow: PropTypes.func,
  onPublishFlow: PropTypes.func,
  onUnpublishFlow: PropTypes.func,
};

// Memoize to avoid re-renders when parent list re-renders
export const MemoFlowCard = memo(FlowCard);
