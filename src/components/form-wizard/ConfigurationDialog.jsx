import PropTypes from 'prop-types';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { ToolCategoryModalContent } from './ToolCategoryModalContent';
import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { useMemo } from 'react';
import { Button } from '../ui/button';

export function ConfigurationDialog({ activeTile, onClose, onFieldChange }) {
  const formId = 'tools-form';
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
      <DialogContent className="max-w-4xl px-6" bodyClassName="p-0" hideClose={true}>
        <Button variant="outline" onClick={onClose} className="absolute right-4">
          close
        </Button>
        {/* <DialogContent className="max-w-4xl [container-type:size] overflow-auto lg:overflow-hidden"> */}
        <DialogHeader>
          <DialogTitle>{formatLabel(activeTile?.category_name)}</DialogTitle>
        </DialogHeader>
        <div className="py-4 overflow-y-auto max-h-[65vh] space-y-4">
          <ToolCategoryModalContent
            activeTile={memoizedActiveTile}
            onFieldChange={onFieldChange}
            onClose={onClose}
            formId={formId}
          />
        </div>
        <DialogFooter className="pt-6">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId}>
            Save configuration
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

ConfigurationDialog.propTypes = {
  activeTile: PropTypes.object,
  onClose: PropTypes.func.isRequired,
};
