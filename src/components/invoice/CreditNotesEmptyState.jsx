import { Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';

export function CreditNotesEmptyState({ hasActiveFilters, onClearFilters, t }) {
  return (
    <Empty className="border border-dashed border-border/70 bg-card/50">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Plus className="h-10 w-10 text-muted-foreground" />
        </EmptyMedia>
        <EmptyTitle>{t(hasActiveFilters ? 'empty.filteredTitle' : 'empty.title')}</EmptyTitle>
        <EmptyDescription>
          {t(hasActiveFilters ? 'empty.filteredDescription' : 'empty.description')}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {hasActiveFilters && <Button onClick={onClearFilters}>{t('actions.clearFilters')}</Button>}
      </EmptyContent>
    </Empty>
  );
}
