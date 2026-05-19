import { AlertTriangle, Loader2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { useEffect, useMemo, useState } from 'react';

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

function getAssetTitle(assetType) {
  return assetType === 'agent' ? 'Agent' : 'Flow';
}

export function ForkAssetModal({ asset, open, isSubmitting, error, onOpenChange, onSubmit }) {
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

  const assetTitle = useMemo(() => getAssetTitle(asset?.type), [asset?.type]);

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
          <DialogTitle>Clone {assetTitle}</DialogTitle>
          <DialogDescription>
            Create your own copy and continue editing in your workspace.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="space-y-1.5">
            <label htmlFor="fork-asset-name" className="text-sm font-medium text-foreground">
              Name
            </label>
            <Input
              id="fork-asset-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={`My ${assetTitle.toLowerCase()} copy`}
              disabled={isSubmitting}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fork-asset-description" className="text-sm font-medium text-foreground">
              Description <span className="text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id="fork-asset-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What will this clone do differently?"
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
            Cancel
          </Button>
          <Button type="button" onClick={handleConfirm} disabled={isSubmitting || !name.trim()}>
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Cloning...
              </>
            ) : (
              'Clone Now'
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
