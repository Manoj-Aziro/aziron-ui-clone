import { ArrowRight, GitFork, GlobeLock, MoreVertical, Users } from 'lucide-react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
import { HighlightedText } from '@/components/marketplace/highlighted-text';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

function getStatusClassName(value) {
  const status = String(value || '').toLowerCase();

  if (status === 'active') {
    return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
  }

  if (status === 'draft') {
    return 'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:text-slate-300';
  }

  if (status === 'failed' || status === 'error') {
    return 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400';
  }

  return 'border-border bg-muted/40 text-muted-foreground';
}

export function MarketplaceFlowCard({
  flow,
  onFork,
  onUnpublish,
  onSelect,
  showTypeBadge = true,
  searchTerm = '',
}) {
  const { t } = useTranslation('marketplace');
  const canFork = Boolean(flow?.can_fork);
  const isOwned = Boolean(flow?.is_owned_by_me);

  const handleCardSelect = () => {
    if (typeof onSelect === 'function') {
      onSelect(flow);
    }
  };

  const handleCardKeyDown = (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
      event.preventDefault();
      handleCardSelect();
    }
  };

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={handleCardSelect}
      onKeyDown={handleCardKeyDown}
      className="group relative flex h-full max-h-[20rem] min-h-[17.5rem] flex-col overflow-hidden rounded-xl border border-transparent bg-card shadow-sm transition-all duration-200 hover:border-cyan-500/35 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-primary/60 via-cyan-500/50 to-primary/40 transition-transform duration-200 group-hover:scale-x-100" />

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <div className="shrink-0">
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                <FlowTileIcon className="size-4" aria-hidden />
              </div>
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-2">
                  <p className="min-w-0 truncate text-sm font-semibold text-foreground">
                    <HighlightedText
                      text={flow?.name || t('card.untitledFlow')}
                      query={searchTerm}
                    />
                  </p>
                  {showTypeBadge ? (
                    <span className="inline-flex shrink-0 rounded-md bg-cyan-500/[12%] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-400">
                      {t('card.flow')}
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {t('card.steps', { count: Number(flow?.step_count || 0) })}
                  {flow?.latest_version ? ` · v${flow.latest_version}` : ''}
                </p>
              </div>
            </div>

            <div className="ml-auto flex min-w-[6.25rem] shrink-0 items-start justify-end gap-1.5">
              {flow?.is_owned_by_me ? (
                <span className="inline-flex shrink-0 items-center rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                  {t('card.owned')}
                </span>
              ) : null}

              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="-mt-1 size-7 text-muted-foreground hover:text-foreground"
                    aria-label={t('card.openActions', {
                      name: flow?.name || t('card.flow').toLowerCase(),
                    })}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <MoreVertical className="size-4" aria-hidden />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-40 p-1">
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm',
                      canFork
                        ? 'text-foreground hover:bg-muted'
                        : 'cursor-not-allowed text-muted-foreground opacity-60'
                    )}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (canFork) {
                        onFork(flow, 'flows');
                      }
                    }}
                    disabled={!canFork}
                  >
                    <GitFork className="size-3.5" aria-hidden />
                    {t('card.fork')}
                  </button>
                  {isOwned && (
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-destructive hover:bg-destructive/10"
                      onClick={(event) => {
                        event.stopPropagation();
                        onUnpublish?.(flow, 'flows');
                      }}
                    >
                      <GlobeLock className="size-3.5" aria-hidden />
                      {t('card.unpublish', 'Unpublish')}
                    </button>
                  )}
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </div>

        <p className="line-clamp-3 min-h-[3.75rem] flex-1 text-xs leading-relaxed text-muted-foreground">
          <HighlightedText
            text={flow?.description || t('card.noDescription')}
            query={searchTerm}
            snippet
          />
        </p>

        <div className="flex min-h-[1.625rem] shrink-0 flex-wrap items-center gap-1.5">
          <span
            className={cn(
              'inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold',
              getStatusClassName(flow?.status)
            )}
          >
            {flow?.status || t('card.unknown')}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
            <GitFork className="size-3" aria-hidden />
            {t('card.forks', { count: Number(flow?.fork_count || 0) })}
          </span>
          <span className="inline-flex rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
            {flow?.visibility || t('card.unknown')}
          </span>
        </div>

        <div className="mt-auto flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3 text-[11px]">
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Users className="size-3" aria-hidden />
            {t('card.uses', { count: Number(flow?.execution_count || 0) })}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-border bg-muted/30 px-4 py-2.5">
        <span className="text-[11px] text-muted-foreground">{t('card.quickAction')}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!canFork}
          className={cn(
            'min-h-9 gap-1 px-2.5',
            canFork
              ? 'text-cyan-600 hover:bg-cyan-500/10 dark:text-cyan-400'
              : 'cursor-not-allowed text-muted-foreground opacity-60'
          )}
          onClick={(event) => {
            event.stopPropagation();
            if (canFork) {
              onFork(flow, 'flows');
            }
          }}
        >
          <GitFork className="size-3" aria-hidden />
          {t('card.fork')}
          <ArrowRight className="size-3" aria-hidden />
        </Button>
      </div>
    </article>
  );
}

MarketplaceFlowCard.propTypes = {
  flow: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    name: PropTypes.string,
    description: PropTypes.string,
    visibility: PropTypes.string,
    fork_count: PropTypes.number,
    is_owned_by_me: PropTypes.bool,
    can_fork: PropTypes.bool,
    execution_count: PropTypes.number,
    step_count: PropTypes.number,
    latest_version: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    status: PropTypes.string,
  }).isRequired,
  onFork: PropTypes.func.isRequired,
  onUnpublish: PropTypes.func,
  onSelect: PropTypes.func,
  showTypeBadge: PropTypes.bool,
  searchTerm: PropTypes.string,
};
