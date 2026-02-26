import PropTypes from 'prop-types';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { ToolCategoryModalContent } from './ToolCategoryModalContent';
import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { useMemo } from 'react';

export function ConfigurationDialog({ activeTile, onClose, onFieldChange }) {
  const memoizedActiveTile = useMemo(() => {
    const labelsCounter = {};
    const memoizedTools = activeTile?.tools?.map((tool) => {
      const entries = Object.entries(tool.schema.properties);

      entries.forEach(([key]) => {
        if (labelsCounter[key]) {
          delete tool.schema.properties[key];
        } else {
          labelsCounter[key] = 1;
        }
      });

      entries.forEach(([key, val]) => {
        if (!val['x-preconfigured']) {
          delete tool.schema.properties[key];
        }
      });

      return {
        ...tool,
        defaultValue: true,
      };
    });

    return {
      ...activeTile,
      tools: memoizedTools,
    };
  }, [activeTile]);
  return (
    <Dialog open={activeTile} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[85vh] h-full [container-type:size] overflow-auto lg:overflow-hidden">
        <DialogHeader>
          <DialogTitle>{formatLabel(activeTile?.category_name)}</DialogTitle>
          {/* //todo : check what description*/}
          {/* <DialogDescription>Description</DialogDescription>*/}
        </DialogHeader>

        <ToolCategoryModalContent
          activeTile={memoizedActiveTile}
          // activeTile={activeTile}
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
