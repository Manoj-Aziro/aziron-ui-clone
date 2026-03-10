import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { deleteProviderKey } from '@/services/apiService';
import { toast } from 'sonner';
import Lottie from 'lottie-react';

const DELETE_WARNING_ANIMATION_URL =
  'https://assets10.lottiefiles.com/packages/lf20_jcikwtux.json';

function ConfirmDeleteApiKeyDialog({ open, onClose, onConfirm, apiKeyName }) {
  const [confirmText, setConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [animationData, setAnimationData] = useState(null);
  const [animationError, setAnimationError] = useState(false);
  const isConfirmed = confirmText.trim().toUpperCase() === 'DELETE';

  useEffect(() => {
    let isMounted = true;
    if (!open || animationData || animationError) {
      return () => {
        isMounted = false;
      };
    }

    const fetchAnimation = async () => {
      try {
        const response = await fetch(DELETE_WARNING_ANIMATION_URL);
        if (!response.ok) {
          throw new Error('Failed to load animation');
        }
        const data = await response.json();
        if (isMounted) {
          setAnimationData(data);
        }
      } catch (error) {
        console.error('Unable to load delete confirmation animation:', error);
        if (isMounted) {
          setAnimationError(true);
        }
      }
    };

    fetchAnimation();

    return () => {
      isMounted = false;
    };
  }, [open, animationData, animationError]);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md bg-card p-0">
        <DialogHeader>
          <div className="flex items-center gap-4 px-6 py-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
              {animationData && !animationError ? (
                <Lottie
                  animationData={animationData}
                  loop
                  autoplay
                  className="h-16 w-16"
                />
              ) : (
                <AlertTriangle className="h-8 w-8 text-destructive" aria-hidden="true" />
              )}
            </div>
            <div>
              <DialogTitle className="text-xl">Confirmation</DialogTitle>
              <p className="text-sm text-muted-foreground">Please confirm this action</p>
            </div>
          </div>
        </DialogHeader>
        <div className="border-b border-border my-2" />
        <div className="px-6 py-4">
          <div className="mb-2 text-lg font-semibold">Delete Provider API Key?</div>
          <div className="mb-2 text-sm text-foreground">
            Type key <span className="font-mono font-bold">DELETE</span> to confirm:
          </div>
          <Input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            autoFocus
            className="mb-4 w-3/4"
          />
          <div className="mb-4 text-sm">
            This will:
            <ul className="list-disc pl-5 mt-1 text-muted-foreground">
              <li>Remove all permissions</li>
              <li>Disable provider access</li>
              <li>Cannot be undone</li>
            </ul>
          </div>
        </div>
        <DialogFooter className="border-t px-6 py-4 flex gap-3">
          <Button variant="outline" onClick={onClose} disabled={isDeleting} className="flex-1">
            Cancel
          </Button>
          <Button
            className="flex-1"
            variant="destructive"
            disabled={!isConfirmed || isDeleting}
            onClick={async () => {
              setIsDeleting(true);
              try {
                await deleteProviderKey(apiKeyName);
                toast.success('API key deleted successfully');
                onConfirm?.();
                setConfirmText('');
                onClose?.();
              } catch (err) {
                console.error('Failed to delete provider key:', err);
                const msg = err?.message || 'Failed to delete API key';
                toast.error('Failed to delete API key');
              } finally {
                setIsDeleting(false);
              }
            }}
          >
            {isDeleting ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Deleting...
              </span>
            ) : (
              'Confirm Delete'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

ConfirmDeleteApiKeyDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
  apiKeyName: PropTypes.string,
};

export default ConfirmDeleteApiKeyDialog;
