import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { deleteNotebook } from '@/services/apiService';

export function DeleteNotebookDialog({ open, onOpenChange, notebookName, onDeleted }) {
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const isConfirmed = confirmText === 'delete';

  const handleClose = () => {
    if (!deleting) {
      setConfirmText('');
      onOpenChange(false);
    }
  };

  const handleDelete = async () => {
    if (!isConfirmed) return;
    setDeleting(true);
    try {
      await deleteNotebook(notebookName);
      toast.success(`Deleted "${notebookName}"`);
      setConfirmText('');
      onOpenChange(false);
      onDeleted?.();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete Notebook</DialogTitle>
          <DialogDescription>
            This will permanently delete <strong>{notebookName}</strong>. This action cannot be
            undone.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Type <code className="font-bold text-destructive">delete</code> to confirm:
          </p>
          <Input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="delete"
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleDelete();
            }}
          />
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClose}
            disabled={deleting}
            className="h-9 min-w-[88px]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={handleDelete}
            disabled={!isConfirmed || deleting}
            className="h-9 min-w-[88px]"
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
