import PropTypes from 'prop-types';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { ToolCategoryModalContent } from './ToolCategoryModalContent';

export function ConfigurationDialog({ activeTile, onClose, onFieldChange }) {
  return (
    <Dialog open={activeTile} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[85vh] h-full [container-type:size] overflow-auto lg:overflow-hidden">
        <DialogHeader>
          <DialogTitle>title</DialogTitle>
          {/* //todo : check what description*/}
          <DialogDescription>Description</DialogDescription>
        </DialogHeader>

        <ToolCategoryModalContent
          activeTile={activeTile}
          onCancel={onClose}
          onFieldChange={onFieldChange}
          onClose={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}

ConfigurationDialog.propTypes = {
  activeTile: PropTypes.object,
  onClose: PropTypes.func.isRequired,
};
