import { useTranslation } from 'react-i18next';
import { Plus, Search, Upload, X } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import noDataFound from '@/assets/svg/noDataFound.svg';
import { cn } from '@/lib/utils';
import { AnimCount } from './AnimCount';
import { CreateFlowDropdown } from './CreateFlowDropdown';
import { FlowCard } from './FlowCard';
import { FlowsSkeleton } from './FlowsSkeleton';
import { FlowStatsSkeleton } from './FlowStatsSkeleton';

export function FlowsListView({
  loading,
  error,
  hasFlows,
  searchQuery,
  setSearchQuery,
  statFilter,
  setStatFilter,
  statChipClass,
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
  onImportFlow,
}) {
  const { t } = useTranslation('flows');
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
          <div className="flex gap-2">
            <div className="relative w-[220px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search flows…"
                aria-label="Search flows"
                className="h-9 pl-8 pr-8"
              />
              {searchQuery && (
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
              )}
            </div>
            <CreateFlowDropdown
              onImportFlow={onImportFlow}
              onCreateFlow={onCreateFlow}
              variant="toolbar"
            />
          </div>
        )}
      </header>

      {!loading ? (
        <div
          className="flex flex-wrap items-center gap-3 text-sm h-6"
          role="toolbar"
          aria-label="Filter flows by visibility and error state"
        >
          <button
            type="button"
            className={statChipClass(null)}
            onClick={() => setStatFilter(null)}
            aria-pressed={statFilter === null}
            title="Show all flows"
          >
            <span className="text-muted-foreground">
              <AnimCount to={total} className="font-semibold text-foreground" /> flows
            </span>
          </button>
          <span className="text-border select-none" aria-hidden>
            ·
          </span>
          <button
            type="button"
            className={cn(statChipClass('public'), 'items-center')}
            onClick={() => toggleStatFilter('public')}
            aria-pressed={statFilter === 'public'}
            title="Show public flows"
          >
            <span className="size-2 shrink-0 rounded-full bg-primary" />
            <AnimCount to={publicN} className="font-semibold text-primary" />
            <span className="text-muted-foreground">public</span>
          </button>
          <span className="text-border select-none" aria-hidden>
            ·
          </span>
          <button
            type="button"
            className={cn(statChipClass('private'), 'items-center')}
            onClick={() => toggleStatFilter('private')}
            aria-pressed={statFilter === 'private'}
            title="Show private flows"
          >
            <span className="size-2 shrink-0 rounded-full bg-muted-foreground" />
            <AnimCount to={privateN} className="font-semibold text-muted-foreground" />
            <span className="text-muted-foreground">private</span>
          </button>
          <span className="text-border select-none" aria-hidden>
            ·
          </span>
          <button
            type="button"
            className={cn(statChipClass('error'), 'items-center')}
            onClick={() => toggleStatFilter('error')}
            aria-pressed={statFilter === 'error'}
            title="Show flows with errors"
          >
            <span className="size-2 shrink-0 rounded-full bg-destructive" />
            <AnimCount to={errorN} className="font-semibold text-destructive" />
            <span className="text-muted-foreground">error</span>
          </button>
        </div>
      ) : (
        <FlowStatsSkeleton />
      )}

      {loading && <FlowsSkeleton />}

      {!loading && !error && !hasFlows && (
        <div className="flex flex-col items-center gap-1">
          <EmptyState
            image={noDataFound}
            imageAlt={t('list.empty.imageAlt')}
            title={t('list.noFlows', 'No flows yet')}
            description={t('list.createFirst', 'Create your first flow to get started.')}
            buttonLabel={t('list.empty.buttonLabel', { defaultValue: 'Create Flow' })}
            buttonIcon={Plus}
            onButtonClick={onCreateFlow}
            buttonTestId="create-flow-button"
          />
          {onImportFlow && (
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={onImportFlow}
              className="gap-1.5 text-muted-foreground"
            >
              <Upload className="size-3.5" />
              or import from JSON
            </Button>
          )}
        </div>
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
        <div className="grid items-stretch gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filteredFlows.map((flow) => (
            <FlowCard
              key={flow.id}
              flow={flow}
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
