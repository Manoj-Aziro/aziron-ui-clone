import PropTypes from 'prop-types';
import { CheckSquare, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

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

  if (visibleSelectableCount === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-card/70 px-3 py-2">
      <div className="min-w-0 text-sm">
        <p className="font-medium text-foreground">
          {t('bulkDelete.selectionLabel', { count: selectedCount })}
        </p>
        <p className="text-xs text-muted-foreground">
          {t('bulkDelete.visibleCount', { count: visibleSelectableCount })}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onToggleVisibleSelection}
          disabled={deleting}
        >
          <CheckSquare className="size-4" />
          {allVisibleSelected ? t('bulkDelete.unselectVisible') : t('bulkDelete.selectVisible')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClearSelection}
          disabled={deleting || selectedCount === 0}
        >
          <X className="size-4" />
          {t('bulkDelete.clearSelection')}
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={onDeleteSelected}
          disabled={deleting || selectedCount === 0}
        >
          <Trash2 className="size-4" />
          {t('bulkDelete.deleteSelected')}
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
