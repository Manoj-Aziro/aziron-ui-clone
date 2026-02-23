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
import { AlertTriangle } from 'lucide-react';

function ConfirmDeleteApiKeyDialog({ open, onClose, onConfirm, apiKeyName }) {
  const [confirmText, setConfirmText] = useState('');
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
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={!isConfirmed}
            onClick={() => {
              onConfirm?.();
              setConfirmText('');
            }}
          >
            Confirm Delete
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
