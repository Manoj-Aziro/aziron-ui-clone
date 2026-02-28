import PropTypes from 'prop-types';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  loading = false,
  variant = 'destructive', // destructive | default
  icon: Icon = AlertTriangle,
  size = 'sm', // sm | md | lg
  children,
}) {
  const maxWidthMap = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className={`${maxWidthMap[size]} p-0`}>
        <DialogHeader className="border-b py-3">
          <DialogTitle>
            <div className="flex items-center gap-4 px-6">
              {Icon && (
                <span className="bg-destructive/20 p-2 rounded-md">
                  <Icon className="h-5 w-5 text-destructive" />
                </span>
              )}
              {title}
            </div>
          </DialogTitle>
        </DialogHeader>
        <DialogDescription asChild>
          <div className="px-6 py-8 text-sm text-muted-foreground text-center">
            {children || description}
          </div>
        </DialogDescription>
        <DialogFooter className="border-t px-6 py-3 flex gap-3">
          <Button
            variant="outline"
            onClick={() => onClose(false)}
            disabled={loading}
            className="flex-1"
          >
            {cancelText}
          </Button>
          <Button variant={variant} onClick={onConfirm} disabled={loading} className="flex-1">
            {loading ? 'Processing...' : confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

ConfirmDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
  title: PropTypes.string,
  description: PropTypes.node,
  confirmText: PropTypes.string,
  cancelText: PropTypes.string,
  loading: PropTypes.bool,
  variant: PropTypes.string,
  icon: PropTypes.elementType,
  size: PropTypes.oneOf(['sm', 'md', 'lg']),
  children: PropTypes.node,
};
