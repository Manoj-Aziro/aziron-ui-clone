import PropTypes from 'prop-types';
import { useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isValidReleaseVersion } from '@/components/skills/utils/skillValidation';

export function SkillReleaseDialog({ open, busy, onOpenChange, onConfirm }) {
  const { t } = useTranslation('skills');
  const [version, setVersion] = useState('');
  const [error, setError] = useState('');

  const handleConfirm = () => {
    if (!isValidReleaseVersion(version)) {
      setError(t('releaseDialog.invalidVersion'));
      return;
    }

    onConfirm(version);
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !busy && onOpenChange(nextOpen)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('releaseDialog.title')}</DialogTitle>
          <DialogDescription>{t('releaseDialog.description')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="skill-release-version">{t('releaseDialog.versionLabel')}</Label>
          <Input
            id="skill-release-version"
            value={version}
            onChange={(event) => setVersion(event.target.value)}
            placeholder={t('releaseDialog.versionPlaceholder')}
            autoFocus
          />
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {t('releaseDialog.cancel')}
          </Button>
          <Button type="button" disabled={busy} onClick={handleConfirm}>
            {t('releaseDialog.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

SkillReleaseDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  busy: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
};
