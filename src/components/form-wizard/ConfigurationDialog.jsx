import PropTypes from 'prop-types';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { ToolCategoryModalContent } from './ToolCategoryModalContent';
import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { useMemo } from 'react';
import { Button } from '../ui/button';
import { formId } from '@/constants/agents-constants';

export function ConfigurationDialog({ activeTile, onClose, onFieldChange }) {
  const memoizedActiveTile = useMemo(() => {
    const labelsCounter = {};
    const memoizedTools = activeTile?.tools?.map((tool) => {
      const entries = Object.entries(tool?.schema?.properties);

      entries?.forEach(([key]) => {
        if (labelsCounter[key]) {
          delete tool.schema.properties[key];
        } else {
          labelsCounter[key] = 1;
        }
      });

      entries?.forEach(([key, val]) => {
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
      <DialogContent className="max-w-4xl h-[75%] px-6" bodyClassName="p-0">
        <div className="flex flex-col h-full">
          <DialogHeader>
            <DialogTitle>{formatLabel(activeTile?.category_name)}</DialogTitle>
          </DialogHeader>

          <div className="py-4 space-y-4 flex-1 min-h-0">
            <ToolCategoryModalContent
              activeTile={memoizedActiveTile}
              onFieldChange={onFieldChange}
              onClose={onClose}
              formId={formId}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form={formId}>
              Save configuration
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

ConfigurationDialog.propTypes = {
  activeTile: PropTypes.object,
  onClose: PropTypes.func.isRequired,
};
