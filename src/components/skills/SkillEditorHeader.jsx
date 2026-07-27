import PropTypes from 'prop-types';
import { ArrowLeft, CheckCircle2, Loader2, Rocket, Save } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getSaveShortcutLabel } from '@/components/skills/hooks/useSkillHotkeys';

export function SkillEditorHeader({
  metadata,
  saving,
  saveCompletedAt,
  hasUnsavedChanges,
  canRelease,
  onMetadataChange,
  onSave,
  onCreateRelease,
  onBack,
}) {
  const { t } = useTranslation('skills');

  return (
    <header className="flex shrink-0 flex-col gap-3 border-b border-border bg-card px-3 py-3 sm:px-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-1 items-start gap-2 sm:gap-3 lg:items-center">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          aria-label={t('editor.backToSkills')}
          onClick={onBack}
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_130px] lg:grid-cols-[minmax(180px,260px)_minmax(220px,1fr)_130px]">
          <Input
            value={metadata.name}
            onChange={(event) => onMetadataChange({ name: event.target.value })}
            placeholder={t('editor.fallbackName')}
            className="h-9 font-semibold sm:col-span-2 lg:col-span-1"
          />
          <Input
            value={metadata.description}
            onChange={(event) => onMetadataChange({ description: event.target.value })}
            placeholder={t('editor.descriptionFallback')}
            className="h-9"
          />
          <Select
            value={metadata.visibility || 'private'}
            onValueChange={(value) => onMetadataChange({ visibility: value })}
          >
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="private">{t('editor.private')}</SelectItem>
              <SelectItem value="public">{t('editor.public')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 max-sm:justify-between">
        {saveCompletedAt && !hasUnsavedChanges && (
          <span
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"
            aria-live="polite"
          >
            <CheckCircle2 className="size-3.5" />
            {t('editor.saved')}
          </span>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          title={t('editor.saveShortcut', { shortcut: getSaveShortcutLabel() })}
          onClick={onSave}
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {saving ? t('editor.saving') : t('editor.save')}
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!canRelease || saving}
          onClick={onCreateRelease}
        >
          <Rocket className="size-4" />
          {t('editor.newRelease')}
        </Button>
      </div>
    </header>
  );
}

SkillEditorHeader.propTypes = {
  metadata: PropTypes.shape({
    name: PropTypes.string,
    description: PropTypes.string,
    visibility: PropTypes.string,
  }).isRequired,
  saving: PropTypes.bool.isRequired,
  saveCompletedAt: PropTypes.number,
  hasUnsavedChanges: PropTypes.bool.isRequired,
  canRelease: PropTypes.bool.isRequired,
  onMetadataChange: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onCreateRelease: PropTypes.func.isRequired,
  onBack: PropTypes.func.isRequired,
};
