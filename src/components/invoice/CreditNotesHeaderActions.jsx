import { Filter, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';

export function CreditNotesHeaderActions({
  showFilters,
  userIsArAdmin,
  onToggleFilters,
  onCreate,
  t,
}) {
  return (
    <>
      <Button variant={showFilters ? 'default' : 'outline'} onClick={onToggleFilters}>
        <Filter className="mr-2 h-4 w-4" />
        {showFilters ? t('actions.hideFilters') : t('actions.showFilters')}
      </Button>
      {userIsArAdmin && (
        <Button onClick={onCreate}>
          <Plus className="mr-2 h-4 w-4" />
          {t('actions.create')}
        </Button>
      )}
    </>
  );
}
