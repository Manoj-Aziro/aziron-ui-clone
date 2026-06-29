import PropTypes from 'prop-types';
import { Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';

export function SkillBulkDeleteToolbar({
  allVisibleSelected,
  deleting,
  onClearSelection,
  onDeleteSelected,
  onToggleVisibleSelection,
  selectedCount,
  visibleSelectableCount,
}) {
  const { t } = useTranslation('skills');

  if (selectedCount === 0 || visibleSelectableCount === 0) {
    return null;
  }

  const allChecked = allVisibleSelected ? true : 'indeterminate';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-card/70 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2 text-sm">
        <Checkbox
          checked={allChecked}
          aria-label={t('bulkDelete.toggleAllVisible')}
          onCheckedChange={onToggleVisibleSelection}
          disabled={deleting}
        />
        <span className="font-medium text-foreground">{t('bulkDelete.all')}</span>
        <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {t('bulkDelete.selectionLabel', { count: selectedCount })}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClearSelection}
          aria-label={t('bulkDelete.clearSelection')}
          title={t('bulkDelete.clearSelection')}
          disabled={deleting}
        >
          <span className="text-xs font-medium">{selectedCount}</span>
          <X className="size-4" />
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="icon"
          onClick={onDeleteSelected}
          aria-label={t('bulkDelete.deleteSelected')}
          title={t('bulkDelete.deleteSelected')}
          disabled={deleting}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

SkillBulkDeleteToolbar.propTypes = {
  allVisibleSelected: PropTypes.bool.isRequired,
  deleting: PropTypes.bool.isRequired,
  onClearSelection: PropTypes.func.isRequired,
  onDeleteSelected: PropTypes.func.isRequired,
  onToggleVisibleSelection: PropTypes.func.isRequired,
  selectedCount: PropTypes.number.isRequired,
  visibleSelectableCount: PropTypes.number.isRequired,
};
