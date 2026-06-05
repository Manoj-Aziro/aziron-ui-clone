import PropTypes from 'prop-types';
import { OctagonX } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

export function StopExecutionDialog({ open, onClose, onConfirm, loading }) {
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={onConfirm}
      title="Stop Execution?"
      description="Are you sure you want to stop this running execution? This action cannot be undone."
      confirmText="Stop Execution"
      cancelText="Cancel"
      variant="destructive"
      icon={OctagonX}
      size="sm"
      loading={loading}
    />
  );
}

StopExecutionDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
  loading: PropTypes.bool,
};
