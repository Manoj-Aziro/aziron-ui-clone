import { AlertTriangle, Loader2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { useEffect, useMemo, useState } from 'react';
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
import { Textarea } from '@/components/ui/textarea';

export function ForkAssetModal({ asset, open, isSubmitting, error, onOpenChange, onSubmit }) {
  const { t } = useTranslation('marketplace');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!asset) {
      setName('');
      setDescription('');
      return;
    }

    setName(asset.name || '');
    setDescription(asset.description || '');
  }, [asset]);

  const assetTitle = useMemo(
    () => (asset?.type === 'agent' ? t('forkModal.assetAgent') : t('forkModal.assetFlow')),
    [asset?.type, t]
  );

  const handleConfirm = () => {
    onSubmit({
      name: name.trim(),
      description: description.trim(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !isSubmitting && onOpenChange(nextOpen)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('forkModal.title', { assetTitle })}</DialogTitle>
          <DialogDescription>{t('forkModal.description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="space-y-1.5">
            <label htmlFor="fork-asset-name" className="text-sm font-medium text-foreground">
              {t('forkModal.name')}
            </label>
            <Input
              id="fork-asset-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('forkModal.namePlaceholder', {
                type: assetTitle.toLowerCase(),
              })}
              disabled={isSubmitting}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fork-asset-description" className="text-sm font-medium text-foreground">
              {t('forkModal.descriptionLabel')}{' '}
              <span className="text-muted-foreground">{t('forkModal.optional')}</span>
            </label>
            <Textarea
              id="fork-asset-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('forkModal.descriptionPlaceholder')}
              rows={3}
              disabled={isSubmitting}
            />
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{error}</span>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            {t('forkModal.cancel')}
          </Button>
          <Button type="button" onClick={handleConfirm} disabled={isSubmitting || !name.trim()}>
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                {t('forkModal.forking')}
              </>
            ) : (
              t('forkModal.forkNow')
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

ForkAssetModal.propTypes = {
  asset: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    type: PropTypes.oneOf(['agent', 'flows']),
    name: PropTypes.string,
    description: PropTypes.string,
  }),
  open: PropTypes.bool,
  isSubmitting: PropTypes.bool,
  error: PropTypes.string,
  onOpenChange: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};
