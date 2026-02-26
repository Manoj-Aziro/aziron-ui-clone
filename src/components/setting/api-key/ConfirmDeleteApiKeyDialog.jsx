import { useState } from 'react';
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

function ConfirmDeleteApiKeyDialog({ open, onClose, onConfirm, apiKeyName }) {
  const [confirmText, setConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const isConfirmed = confirmText.trim().toUpperCase() === 'DELETE';

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md bg-az-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="bg-destructive/40 p-2 rounded-sm">
              <AlertTriangle className="h-5 w-5" />
            </div>
            Confirmation
          </DialogTitle>
        </DialogHeader>
        <div className="border-b border-border my-2" />
        <div className="mt-4 mb-2 text-lg font-semibold">Delete Provider API Key?</div>
        <div className="mb-2 text-sm text-muted-foreground">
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
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isDeleting}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={!isConfirmed || isDeleting}
            onClick={async () => {
              setDeleteError('');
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
                setDeleteError(msg);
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
