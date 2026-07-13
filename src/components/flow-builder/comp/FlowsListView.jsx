import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Search, X } from 'lucide-react';
import PropTypes from 'prop-types';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import noDataFound from '@/assets/svg/noDataFound.svg';
import { cn } from '@/lib/utils';
import { AnimCount } from './AnimCount';
import { CreateFlowDropdown } from './CreateFlowDropdown';
import { MemoFlowCard } from './FlowCard';
import { FlowsSkeleton } from './FlowsSkeleton';
import { FlowStatsSkeleton } from './FlowStatsSkeleton';

const STAT_FILTERS = [
  { key: null, label: 'flows', title: 'Show all flows', dot: null },
  { key: 'public', label: 'public', title: 'Show public flows', dot: 'bg-primary' },
  { key: 'private', label: 'private', title: 'Show private flows', dot: 'bg-muted-foreground' },
  { key: 'error', label: 'error', title: 'Show flows with errors', dot: 'bg-destructive' },
];

const flowPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
});

export function FlowsListView({
  loading,
  error,
  hasFlows,
  searchQuery,
  setSearchQuery,
  statFilter,
  setStatFilter,
  toggleStatFilter,
  total,
  publicN,
  privateN,
  errorN,
  filteredFlows,
  onCreateFlow,
  onOpenFlow,
  onEditFlow,
  onForkFlow,
  onDeleteFlow,
  onPublishFlow,
  onUnpublishFlow,
}) {
  const { t } = useTranslation('flows');
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== '/' || event.defaultPrevented) {
        return;
      }

      const active = document.activeElement;
      const tag = active?.tagName;

      if (tag === 'INPUT' || tag === 'TEXTAREA' || active?.isContentEditable) {
        return;
      }

      if (searchInputRef.current) {
        event.preventDefault();
        searchInputRef.current.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const countFor = {
    public: publicN,
    private: privateN,
    error: errorN,
  };

  return (
    <section className="space-y-4 px-4 py-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <h1
            className="text-3xl font-semibold tracking-tight text-foreground"
            data-testid="flows-heading"
          >
            Flows
          </h1>

          <p className="max-w-2xl text-sm text-muted-foreground">
            Design and automate multi-step AI workflows.
          </p>
        </div>

        {hasFlows && (
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <div
              className="
                group/search
                relative
                min-w-0
                flex-1
                sm:flex-none
                sm:w-[230px]
                sm:focus-within:w-[310px]
                transition-[width]
                duration-300
                ease-out
              "
            >
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within/search:text-primary"
                aria-hidden
              />

              <Input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search flows…"
                aria-label="Search flows"
                className="h-9 pl-8 pr-9"
              />

              {searchQuery ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-0.5 top-1/2 size-7 -translate-y-1/2 text-muted-foreground"
                >
                  <X className="size-3.5" />
                </Button>
              ) : (
                <kbd
                  aria-hidden
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground opacity-100 transition-opacity group-focus-within/search:opacity-0"
                >
                  /
                </kbd>
              )}
            </div>

            <CreateFlowDropdown onCreateFlow={onCreateFlow} variant="toolbar" />
          </div>
        )}
      </header>

      {loading ? (
        <FlowStatsSkeleton />
      ) : (
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-muted/60 p-1"
          role="toolbar"
          aria-label="Filter flows by visibility and error state"
        >
          {STAT_FILTERS.map((filter) => {
            const isActive = statFilter === filter.key;
            const count = filter.key === null ? total : countFor[filter.key];

            return (
              <button
                key={filter.key ?? 'all'}
                type="button"
                onClick={() =>
                  filter.key === null ? setStatFilter(null) : toggleStatFilter(filter.key)
                }
                aria-pressed={isActive}
                title={filter.title}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] text-muted-foreground transition-all duration-150',
                  'hover:text-foreground hover:bg-card/70 active:scale-[0.97]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isActive &&
                    'bg-card font-medium text-foreground shadow-sm ring-1 ring-inset ring-ring/25'
                )}
              >
                {filter.dot && (
                  <span
                    className={cn(
                      'size-1.5 shrink-0 rounded-full',
                      filter.dot,
                      filter.key === 'error' && isActive && 'motion-safe:animate-flow-pulse-ring'
                    )}
                  />
                )}

                <AnimCount to={count} className="font-semibold tabular-nums text-foreground" />

                <span>{filter.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {loading && <FlowsSkeleton />}

      {!loading && !error && !hasFlows && (
        <EmptyState
          image={noDataFound}
          imageAlt={t('list.empty.imageAlt')}
          title={t('list.noFlows', 'No flows yet')}
          description={t('list.createFirst', 'Create your first flow to get started.')}
          buttonLabel={t('list.empty.buttonLabel', {
            defaultValue: 'Create Flow',
          })}
          buttonIcon={Plus}
          onButtonClick={onCreateFlow}
          buttonTestId="create-flow-button"
        />
      )}

      {!loading && hasFlows && filteredFlows.length === 0 && (
        <EmptyState
          image={noDataFound}
          imageAlt={t('list.empty.imageAlt')}
          title={t('list.noDataFound', 'No data found')}
          description={t('list.noMatchingFlows', 'Try changing your search or filters.')}
        />
      )}

      {!loading && error && (
        <Card className="border-destructive/40 bg-destructive/5 text-destructive hover:bg-destructive/5">
          <CardHeader>
            <CardTitle>{t('list.error.title')}</CardTitle>
            <CardDescription className="text-destructive/80">{error}</CardDescription>
          </CardHeader>
        </Card>
      )}

      {!loading && hasFlows && (
        <div
          key={statFilter ?? 'all'}
          className="grid items-stretch gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
        >
          {filteredFlows.map((flow, index) => (
            <MemoFlowCard
              key={flow.id}
              flow={flow}
              index={index}
              onOpenFlow={onOpenFlow}
              onEditFlow={onEditFlow}
              onForkFlow={onForkFlow}
              onDeleteFlow={onDeleteFlow}
              onPublishFlow={onPublishFlow}
              onUnpublishFlow={onUnpublishFlow}
            />
          ))}
        </div>
      )}
    </section>
  );
}

FlowsListView.propTypes = {
  loading: PropTypes.bool,
  error: PropTypes.string,
  hasFlows: PropTypes.bool,
  searchQuery: PropTypes.string,
  setSearchQuery: PropTypes.func,
  statFilter: PropTypes.string,
  setStatFilter: PropTypes.func,
  toggleStatFilter: PropTypes.func,
  total: PropTypes.number,
  publicN: PropTypes.number,
  privateN: PropTypes.number,
  errorN: PropTypes.number,
  filteredFlows: PropTypes.arrayOf(flowPropType),
  onCreateFlow: PropTypes.func,
  onOpenFlow: PropTypes.func,
  onEditFlow: PropTypes.func,
  onForkFlow: PropTypes.func,
  onDeleteFlow: PropTypes.func,
  onPublishFlow: PropTypes.func,
  onUnpublishFlow: PropTypes.func,
};
