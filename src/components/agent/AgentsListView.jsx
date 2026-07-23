import { useTranslation } from 'react-i18next';

import { LayoutGrid, List, Plus, Search, X } from 'lucide-react';
import PropTypes from 'prop-types';

import { AgentCard } from '@/components/agent/AgentCard';
import { AgentListRow } from '@/components/agent/AgentListRow';
import { AnimCount } from '@/components/flow-builder/comp/AnimCount';
import { EmptyState } from '@/components/EmptyState';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { IconFolderCode } from '@tabler/icons-react';
import noDataFound from '@/assets/svg/noDataFound.svg';
import { cn } from '@/lib/utils';

function ViewToggle({ view, onViewChange }) {
  const { t } = useTranslation('agents');
  const options = [
    { value: 'grid', icon: LayoutGrid, label: t('gridView', 'Grid view') },
    { value: 'list', icon: List, label: t('listView', 'List view') },
  ];

  return (
    <fieldset className="inline-flex items-center rounded-md border border-input p-0.5 shadow-sm">
      <legend className="sr-only">{t('viewToggle', 'Toggle layout')}</legend>
      {options.map(({ value, icon: Icon, label }) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          aria-pressed={view === value}
          data-testid={`agents-view-${value}`}
          onClick={() => onViewChange(value)}
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-[5px] transition-colors',
            view === value
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </fieldset>
  );
}

ViewToggle.propTypes = {
  view: PropTypes.oneOf(['grid', 'list']).isRequired,
  onViewChange: PropTypes.func.isRequired,
};

function StatChip({ className, dotClass, count, countClass, label, ...props }) {
  return (
    <button type="button" className={className} {...props}>
      {dotClass && <span className={cn('size-2 shrink-0 rounded-full', dotClass)} />}
      <AnimCount to={count} className={cn('font-semibold', countClass)} />
      <span className="text-muted-foreground">{label}</span>
    </button>
  );
}

StatChip.propTypes = {
  className: PropTypes.string,
  dotClass: PropTypes.string,
  count: PropTypes.number.isRequired,
  countClass: PropTypes.string,
  label: PropTypes.string.isRequired,
};

export function AgentsListView({
  hasAgents,
  searchQuery,
  setSearchQuery,
  statFilter,
  statChipClass,
  toggleStatFilter,
  total,
  activeN,
  disabledN,
  publicN,
  privateN,
  filteredAgents,
  view,
  onViewChange,
  selectedAgentId,
  onSelectAgent,
  onCreateAgent,
}) {
  const { t } = useTranslation('agents');

  const separator = (
    <span className="text-border select-none" aria-hidden>
      ·
    </span>
  );

  return (
    <section className="@container min-w-0 max-w-full space-y-4 overflow-x-hidden px-4 py-6 lg:px-8">
      <header className="flex min-w-0 flex-col justify-between gap-4 @3xl:flex-row @3xl:items-center">
        <div className="min-w-0 space-y-2">
          <h1
            className="text-3xl font-semibold tracking-tight text-foreground"
            data-testid="agents-heading"
          >
            {t('listTitle')}
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">{t('listSubtitle')}</p>
        </div>

        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 @3xl:w-auto @3xl:flex-nowrap">
          {hasAgents && (
            <>
              <div className="relative min-w-[12rem] flex-1 @3xl:w-[220px] @3xl:flex-none">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={t('searchPlaceholder', 'Search agents...')}
                  aria-label={t('searchPlaceholder', 'Search agents...')}
                  className="h-9 pl-8 pr-8"
                  data-testid="agents-search-input"
                />
                {searchQuery && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setSearchQuery('')}
                    aria-label={t('clearSearch', 'Clear search')}
                    className="absolute right-0.5 top-1/2 size-7 -translate-y-1/2 text-muted-foreground"
                  >
                    <X className="size-3.5" />
                  </Button>
                )}
              </div>
              <ViewToggle view={view} onViewChange={onViewChange} />
            </>
          )}
          <Button variant="primary" onClick={onCreateAgent} data-testid="create-agent-button">
            <Plus className="h-4 w-4" />
            {t('createButton')}
          </Button>
        </div>
      </header>

      {hasAgents && (
        <div
          className="flex flex-wrap items-center gap-3 text-sm"
          role="toolbar"
          aria-label={t('filterVisibility', 'Filter agents by status and visibility')}
        >
          <button
            type="button"
            className={statChipClass(null)}
            onClick={() => toggleStatFilter(null)}
            aria-pressed={statFilter === null}
            title={t('showAll', 'Show all agents')}
            data-testid="agents-filter-all"
          >
            <span className="text-muted-foreground">
              <AnimCount to={total} className="font-semibold text-foreground" />{' '}
              {t('agentsCountLabel', 'agents')}
            </span>
          </button>
          {separator}
          <StatChip
            className={cn(statChipClass('active'), 'items-center')}
            onClick={() => toggleStatFilter('active')}
            aria-pressed={statFilter === 'active'}
            title={t('showActive', 'Show active agents')}
            data-testid="agents-filter-active"
            dotClass="bg-primary"
            count={activeN}
            countClass="text-primary"
            label={t('filterActive', 'active')}
          />
          {separator}
          <StatChip
            className={cn(statChipClass('disabled'), 'items-center')}
            onClick={() => toggleStatFilter('disabled')}
            aria-pressed={statFilter === 'disabled'}
            title={t('showDisabled', 'Show disabled agents')}
            data-testid="agents-filter-disabled"
            dotClass="bg-muted-foreground"
            count={disabledN}
            countClass="text-muted-foreground"
            label={t('filterDisabled', 'disabled')}
          />
          {separator}
          <StatChip
            className={cn(statChipClass('public'), 'items-center')}
            onClick={() => toggleStatFilter('public')}
            aria-pressed={statFilter === 'public'}
            title={t('showPublic', 'Show public agents')}
            data-testid="agents-filter-public"
            dotClass="bg-primary"
            count={publicN}
            countClass="text-primary"
            label={t('filterPublic', 'public')}
          />
          {separator}
          <StatChip
            className={cn(statChipClass('private'), 'items-center')}
            onClick={() => toggleStatFilter('private')}
            aria-pressed={statFilter === 'private'}
            title={t('showPrivate', 'Show private agents')}
            data-testid="agents-filter-private"
            dotClass="bg-muted-foreground"
            count={privateN}
            countClass="text-muted-foreground"
            label={t('filterPrivate', 'private')}
          />
        </div>
      )}

      {!hasAgents && (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <IconFolderCode className="h-10 w-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>{t('noAgents')}</EmptyTitle>
            <EmptyDescription>{t('createFirst')}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" variant="primary" onClick={onCreateAgent}>
              {t('createButton')}
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {hasAgents && filteredAgents.length === 0 && (
        <EmptyState
          image={noDataFound}
          imageAlt={t('noMatchesTitle', 'No agents found')}
          title={t('noMatchesTitle', 'No agents found')}
          description={t('noMatchesDescription', 'Try changing your search or filters.')}
        />
      )}

      {hasAgents && filteredAgents.length > 0 && view === 'grid' && (
        <div className="grid auto-rows-fr grid-cols-1 gap-4 @sm:grid-cols-2 @lg:grid-cols-3 @xl:grid-cols-4">
          {filteredAgents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              isSelected={selectedAgentId === agent.id}
              onSelect={onSelectAgent}
            />
          ))}
        </div>
      )}

      {hasAgents && filteredAgents.length > 0 && view === 'list' && (
        <div className="flex flex-col gap-2">
          {filteredAgents.map((agent) => (
            <AgentListRow
              key={agent.id}
              agent={agent}
              isSelected={selectedAgentId === agent.id}
              onSelect={onSelectAgent}
            />
          ))}
        </div>
      )}
    </section>
  );
}

AgentsListView.propTypes = {
  hasAgents: PropTypes.bool.isRequired,
  searchQuery: PropTypes.string.isRequired,
  setSearchQuery: PropTypes.func.isRequired,
  statFilter: PropTypes.string,
  statChipClass: PropTypes.func.isRequired,
  toggleStatFilter: PropTypes.func.isRequired,
  total: PropTypes.number.isRequired,
  activeN: PropTypes.number.isRequired,
  disabledN: PropTypes.number.isRequired,
  publicN: PropTypes.number.isRequired,
  privateN: PropTypes.number.isRequired,
  filteredAgents: PropTypes.array.isRequired,
  view: PropTypes.oneOf(['grid', 'list']).isRequired,
  onViewChange: PropTypes.func.isRequired,
  selectedAgentId: PropTypes.string,
  onSelectAgent: PropTypes.func.isRequired,
  onCreateAgent: PropTypes.func.isRequired,
};
