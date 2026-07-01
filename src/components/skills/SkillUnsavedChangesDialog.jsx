import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function SkillUnsavedChangesDialog({ open, busy, onDiscard, onSave, onStay }) {
  const { t } = useTranslation('skills');

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !busy && !nextOpen && onStay()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('unsavedChanges.title')}</DialogTitle>
          <DialogDescription>{t('unsavedChanges.description')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onStay}>
            {t('unsavedChanges.stay')}
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={onDiscard}>
            {t('unsavedChanges.discard')}
          </Button>
          <Button type="button" disabled={busy} onClick={onSave}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy ? t('editor.saving') : t('unsavedChanges.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

SkillUnsavedChangesDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  busy: PropTypes.bool.isRequired,
  onDiscard: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onStay: PropTypes.func.isRequired,
};
