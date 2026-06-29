import PropTypes from 'prop-types';
import { Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';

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
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import noDataFound from '@/assets/svg/noDataFound.svg';
import { SkillBulkDeleteToolbar } from './SkillBulkDeleteToolbar';
import { SkillCard } from './SkillCard';
import { SkillFilterChips } from './SkillFilterChips';
import { SkillListToolbar } from './SkillListToolbar';
import { SkillsPagination } from './SkillsPagination';

export function SkillsListView({
  loading,
  error,
  hasSkills,
  filteredSkills,
  counts,
  searchQuery,
  setSearchQuery,
  statFilter,
  setStatFilter,
  metadata,
  pageIndex,
  pageSize,
  pageSizeOptions,
  canGoPrevious,
  canGoNext,
  setPageIndex,
  setPageSize,
  onBulkUpload,
  onBulkDeleteSelected,
  onClearSelection,
  onCreateSkill,
  onEditSkill,
  onDeleteSkill,
  onToggleSkillSelection,
  onToggleVisibleSelection,
  selectedSkillIds,
  selectedSkillsCount,
  allVisibleSelected,
  visibleSelectableCount,
  bulkDeleting,
}) {
  const { t } = useTranslation('skills');

  return (
    <section className="space-y-4 px-4 py-6 lg:px-8">
      <SkillListToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onBulkUpload={onBulkUpload}
        onCreateSkill={onCreateSkill}
      />

      {!loading && !error && hasSkills && (
        <SkillFilterChips counts={counts} statFilter={statFilter} onFilterChange={setStatFilter} />
      )}

      {!loading && !error && hasSkills && filteredSkills.length > 0 && (
        <SkillBulkDeleteToolbar
          allVisibleSelected={allVisibleSelected}
          deleting={bulkDeleting}
          onClearSelection={onClearSelection}
          onDeleteSelected={onBulkDeleteSelected}
          onToggleVisibleSelection={onToggleVisibleSelection}
          selectedCount={selectedSkillsCount}
          visibleSelectableCount={visibleSelectableCount}
        />
      )}

      {loading && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-44 rounded-xl" />
          ))}
        </div>
      )}

      {!loading && error && (
        <Card className="border-destructive/40 bg-destructive/5 text-destructive">
          <CardHeader>
            <CardTitle>{t('list.title')}</CardTitle>
            <CardDescription className="text-destructive/80">
              {error?.message || t('list.loadFailed')}
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {!loading && !error && !hasSkills && (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Wrench className="size-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>{t('list.emptyTitle')}</EmptyTitle>
            <EmptyDescription>{t('list.emptyDescription')}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={onBulkUpload}>
                {t('list.bulkUploadButton')}
              </Button>
              <Button variant="primary" onClick={onCreateSkill}>
                {t('list.createButton')}
              </Button>
            </div>
          </EmptyContent>
        </Empty>
      )}

      {!loading && !error && hasSkills && filteredSkills.length === 0 && (
        <EmptyState
          image={noDataFound}
          imageAlt={t('list.noMatchesTitle')}
          title={t('list.noMatchesTitle')}
          description={t('list.noMatchesDescription')}
        />
      )}

      {!loading && !error && filteredSkills.length > 0 && (
        <div className="grid items-stretch gap-3 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filteredSkills.map((skill) => (
            <SkillCard
              key={skill.id || skill.slug}
              skill={skill}
              onEditSkill={onEditSkill}
              onDeleteSkill={onDeleteSkill}
              onSelectionChange={onToggleSkillSelection}
              selectable
              selectionMode={selectedSkillsCount > 0}
              selected={selectedSkillIds.has(String(skill.id ?? ''))}
            />
          ))}
        </div>
      )}

      {!loading && !error && hasSkills && (
        <SkillsPagination
          metadata={metadata}
          pageIndex={pageIndex}
          pageSize={pageSize}
          pageSizeOptions={pageSizeOptions}
          canGoPrevious={canGoPrevious}
          canGoNext={canGoNext}
          onPageChange={setPageIndex}
          onPageSizeChange={setPageSize}
        />
      )}
    </section>
  );
}

SkillsListView.propTypes = {
  loading: PropTypes.bool.isRequired,
  error: PropTypes.object,
  hasSkills: PropTypes.bool.isRequired,
  filteredSkills: PropTypes.arrayOf(PropTypes.object).isRequired,
  counts: PropTypes.object.isRequired,
  searchQuery: PropTypes.string.isRequired,
  setSearchQuery: PropTypes.func.isRequired,
  statFilter: PropTypes.string,
  setStatFilter: PropTypes.func.isRequired,
  metadata: PropTypes.object.isRequired,
  pageIndex: PropTypes.number.isRequired,
  pageSize: PropTypes.number.isRequired,
  pageSizeOptions: PropTypes.arrayOf(PropTypes.number).isRequired,
  canGoPrevious: PropTypes.bool.isRequired,
  canGoNext: PropTypes.bool.isRequired,
  setPageIndex: PropTypes.func.isRequired,
  setPageSize: PropTypes.func.isRequired,
  onBulkUpload: PropTypes.func.isRequired,
  onBulkDeleteSelected: PropTypes.func.isRequired,
  onClearSelection: PropTypes.func.isRequired,
  onCreateSkill: PropTypes.func.isRequired,
  onEditSkill: PropTypes.func.isRequired,
  onDeleteSkill: PropTypes.func.isRequired,
  onToggleSkillSelection: PropTypes.func.isRequired,
  onToggleVisibleSelection: PropTypes.func.isRequired,
  selectedSkillIds: PropTypes.instanceOf(Set).isRequired,
  selectedSkillsCount: PropTypes.number.isRequired,
  allVisibleSelected: PropTypes.bool.isRequired,
  visibleSelectableCount: PropTypes.number.isRequired,
  bulkDeleting: PropTypes.bool.isRequired,
};
