import { IconDotsVertical } from '@tabler/icons-react';
import { Clock, Globe, ListOrdered, Lock, Pencil, Trash2, Zap } from 'lucide-react';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

import { Badge } from '@/components/ui/badge';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

import { Separator } from '@/components/ui/separator';
import { useAuthUser } from '@/hooks/use-auth';
import { cn } from '@/lib/utils';
import { getTimeAgo } from '../utils';
import { FlowAccessBadge } from './FlowBadges';

export function FlowCard({
  flow,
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

  const versionLabel = rawVersion
    ? rawVersion.startsWith('v')
      ? rawVersion
      : `v${rawVersion}`
    : 'v1.0.1';

  const stepCount = Number.isFinite(flow?.step_count) ? flow.step_count : (flow.steps?.length ?? 0);

  const runs = Number.isFinite(flow?.execution_count) ? flow.execution_count : (flow?.runs ?? 0);

  const lastExecutionTime =
    flow?.last_execution?.completed_at || flow?.last_execution?.started_at || flow?.lastRun;

  const lastRunLabel = lastExecutionTime ? getTimeAgo(lastExecutionTime) : 'Never';

  const lastExecStatus = flow?.last_execution?.status || '';

  return (
    <Card
      key={flow.id}
      role="button"
      tabIndex={0}
      className="group relative w-full cursor-pointer overflow-hidden rounded-lg bg-card p-4 text-card-foreground shadow-md transition-all hover:bg-card hover:shadow-none"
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
      <div
        aria-hidden
        className={cn(
          'absolute inset-x-0 top-0 h-[3px] rounded-t-lg transition-opacity duration-200',
          open ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
          lastExecStatus === 'failed' ? 'bg-destructive' : 'bg-border'
        )}
      />

      <div className="flex h-full flex-col justify-between">
        <CardHeader className="flex h-full flex-col gap-2 p-0">
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="flex-1 truncate text-base font-semibold tracking-tight">
              {flow.name || t('untitled')}
            </CardTitle>

            {hasActions && (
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
                      'inline-flex h-6 w-6 items-center justify-center rounded-md transition-all duration-150',
                      'hover:bg-accent hover:text-foreground',
                      'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      'text-muted-foreground',
                      open || 'group-hover:opacity-100 group-hover:pointer-events-auto',
                      open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                    )}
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
                  {canEdit && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpen(false);
                        if (onEditFlow) {
                          onEditFlow(flow);
                        } else {
                          onOpenFlow(flow);
                        }
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <Pencil className="size-3.5 text-muted-foreground" />
                      {t('actions.editFlow', 'Edit flow')}
                    </button>
                  )}

                  {canPublish && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpen(false);
                        onPublishFlow?.(flow);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <Globe className="size-3.5 text-muted-foreground" />
                      {t('actions.publishFlow', 'Publish')}
                    </button>
                  )}

                  {canUnpublish && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpen(false);
                        onUnpublishFlow?.(flow);
                      }}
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
                        onClick={(event) => {
                          event.stopPropagation();
                          setOpen(false);
                          onDeleteFlow?.(flow);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-destructive transition-colors hover:bg-destructive/10"
                      >
                        <Trash2 className="size-3.5" />
                        {t('card.delete', 'Delete')}
                      </button>
                    </>
                  )}
                </PopoverContent>
              </Popover>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="h-5 shrink-0 rounded-md px-1.5 py-0 text-[10px] font-medium"
            >
              {versionLabel}
            </Badge>

            <FlowAccessBadge flow={flow} />
          </div>

          <CardDescription className="line-clamp-2 w-full break-words text-sm leading-5 text-muted-foreground">
            {flow.description || t('noDescription')}
          </CardDescription>
        </CardHeader>

        <Separator className="my-3" />

        <CardFooter className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-0">
          <div className="flex flex-1 items-center justify-between text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <Clock className="size-3 shrink-0" aria-hidden />
              <span>{lastRunLabel}</span>
            </div>

            <div className="flex items-center gap-1">
              <Zap className="size-3 shrink-0" aria-hidden />
              <span>{runs.toLocaleString()} runs</span>
            </div>

            <div className="flex items-center gap-1">
              <ListOrdered className="size-3 shrink-0" aria-hidden />

              <span className="tabular-nums">
                {stepCount} {stepCount === 1 ? 'step' : 'steps'}
              </span>
            </div>
          </div>
        </CardFooter>
      </div>
    </Card>
  );
}

// Memoize to avoid re-renders when parent list re-renders
export const MemoFlowCard = memo(FlowCard);
