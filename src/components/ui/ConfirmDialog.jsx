import PropTypes from 'prop-types';
import { AlertTriangle } from 'lucide-react';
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

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmText,
  cancelText,
  loading = false,
  variant = 'destructive', // destructive | default
  icon: Icon = AlertTriangle,
  size = 'sm', // sm | md | lg
  children,
}) {
  const { t } = useTranslation('common');

  const maxWidthMap = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
  };

  return (
    <Dialog open={open} onOpenChange={onClose} className="p-6">
      <DialogContent className={`${maxWidthMap[size]} p-0`}>
        <DialogHeader className="py-6">
          {Icon && (
            <span className="p-2 bg-[#FFEAEA] h-20 w-20 mx-auto rounded-full items-center flex">
              <Icon className="h-10 w-10 text-destructive m-auto" />
            </span>
          )}
          <DialogTitle>
            <div className="flex flex-col items-start gap-4 px-6 mt-4 text-xl">
              {title || t('messages.areYouSure')}
            </div>
          </DialogTitle>
        </DialogHeader>
        <DialogDescription asChild>
          <div className="px-6 pb-6 text-sm text-muted-foreground text-left">
            {children || description}
          </div>
        </DialogDescription>
        <DialogFooter className="border-t px-6 py-5 flex gap-3">
          <Button
            variant="secondary"
            onClick={() => onClose(false)}
            disabled={loading}
            className="flex-1"
          >
            {cancelText || t('buttons.cancel')}
          </Button>
          <Button variant={variant} onClick={onConfirm} disabled={loading} className="flex-1">
            {loading ? t('status.processing') : confirmText || t('buttons.confirm')}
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
