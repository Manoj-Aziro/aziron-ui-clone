import PropTypes from 'prop-types';
import { FolderUp, Plus, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function SkillListToolbar({ searchQuery, onSearchChange, onBulkUpload, onCreateSkill }) {
  const { t } = useTranslation('skills');

  return (
    <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">{t('list.title')}</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">{t('list.subtitle')}</p>
      </div>

      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <div className="relative min-w-0 flex-1 sm:w-[260px] sm:flex-none">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t('list.searchPlaceholder')}
            aria-label={t('list.searchPlaceholder')}
            className="h-9 pl-8 pr-8"
          />
          {searchQuery && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onSearchChange('')}
              aria-label={t('list.clearSearch')}
              className="absolute right-0.5 top-1/2 size-7 -translate-y-1/2 text-muted-foreground"
            >
              <X className="size-3.5" />
            </Button>
          )}
        </div>
        <Button variant="outline" onClick={onBulkUpload}>
          <FolderUp className="size-4" />
          {t('list.bulkUploadButton')}
        </Button>
        <Button variant="primary" onClick={onCreateSkill}>
          <Plus className="size-4" />
          {t('list.createButton')}
        </Button>
      </div>
    </header>
  );
}

SkillListToolbar.propTypes = {
  searchQuery: PropTypes.string.isRequired,
  onSearchChange: PropTypes.func.isRequired,
  onBulkUpload: PropTypes.func.isRequired,
  onCreateSkill: PropTypes.func.isRequired,
};
