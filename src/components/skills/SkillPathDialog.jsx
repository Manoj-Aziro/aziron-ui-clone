import PropTypes from 'prop-types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const titleKeyByMode = {
  file: 'pathDialog.newFileTitle',
  folder: 'pathDialog.newFolderTitle',
  rename: 'pathDialog.renameTitle',
};

const placeholderKeyByMode = {
  file: 'pathDialog.filePathPlaceholder',
  folder: 'pathDialog.folderPathPlaceholder',
  rename: 'pathDialog.filePathPlaceholder',
};

export function SkillPathDialog({ open, mode, initialPath = '', error, onOpenChange, onSubmit }) {
  const { t } = useTranslation('skills');
  const [path, setPath] = useState(initialPath);

  const isRename = mode === 'rename';
  const labelKey = mode === 'folder' ? 'pathDialog.folderLabel' : 'pathDialog.fileLabel';
  const placeholderKey = placeholderKeyByMode[mode] || placeholderKeyByMode.file;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t(titleKeyByMode[mode] || titleKeyByMode.file)}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="skill-path-input" className="sr-only">
            {t(labelKey)}
          </Label>
          <Input
            id="skill-path-input"
            value={path}
            onChange={(event) => setPath(event.target.value)}
            placeholder={t(placeholderKey)}
            autoFocus
          />
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('pathDialog.cancel')}
          </Button>
          <Button type="button" onClick={() => onSubmit(path)}>
            {isRename ? t('pathDialog.rename') : t('pathDialog.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

SkillPathDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  mode: PropTypes.oneOf(['file', 'folder', 'rename']).isRequired,
  initialPath: PropTypes.string,
  error: PropTypes.string,
  onOpenChange: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};
