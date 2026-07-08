import PropTypes from 'prop-types';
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
import { getFileName } from '@/components/skills/utils/skillPaths';

export function SkillDeleteDialog({ open, target, onOpenChange, onConfirm }) {
  const { t } = useTranslation('skills');
  const name = target?.name || getFileName(target?.path);
  const descriptionKey =
    target?.type === 'folder' ? 'deleteDialog.folderDescription' : 'deleteDialog.fileDescription';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('deleteDialog.title', { name })}</DialogTitle>
          <DialogDescription>{t(descriptionKey)}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('deleteDialog.cancel')}
          </Button>
          <Button type="button" variant="destructive" onClick={onConfirm}>
            {t('deleteDialog.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

SkillDeleteDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  target: PropTypes.shape({
    name: PropTypes.string,
    path: PropTypes.string,
    type: PropTypes.string,
  }),
  onOpenChange: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
};
