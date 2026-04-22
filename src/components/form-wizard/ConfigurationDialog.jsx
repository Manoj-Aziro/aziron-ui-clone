import PropTypes from 'prop-types';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { ToolCategoryModalContent } from './ToolCategoryModalContent';
import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { formId } from '@/constants/agents-constants';
import { Button } from '@/components/ui/button';

export function ConfigurationDialog({
  activeTile,
  existingConfiguration,
  categoryConfigurations,
  onClose,
  onFieldChange,
}) {
  const labelsCounter = {};
  const selectedToolIds = new Set(existingConfiguration?.selectedToolIds || []);
  const resolvedActiveTile = activeTile
    ? {
        ...activeTile,
        tools: activeTile.tools?.map((tool) => {
          const nextTool = {
            ...tool,
            schema: {
              ...tool?.schema,
              properties: { ...(tool?.schema?.properties || {}) },
            },
          };
          const entries = Object.entries(tool?.schema?.properties || {});

          entries.forEach(([key]) => {
            if (labelsCounter[key]) {
              delete nextTool.schema.properties[key];
            } else {
              labelsCounter[key] = 1;
            }
          });

          entries.forEach(([key, val]) => {
            if (!val['x-preconfigured']) {
              delete nextTool.schema.properties[key];
            }
          });

          return {
            ...nextTool,
            defaultValue: selectedToolIds.has(tool.name),
          };
        }),
      }
    : activeTile;

  return (
    <Dialog open={activeTile} onOpenChange={onClose}>
      <DialogContent
        className="max-w-4xl px-6"
        bodyClassName="p-0"
        data-testid="tool-config-dialog"
      >
        <DialogHeader>
          <DialogTitle>{formatLabel(activeTile?.category_name)}</DialogTitle>
        </DialogHeader>
        <div className="py-4 h-[65vh] space-y-4">
          <ToolCategoryModalContent
            key={activeTile?.category_name || 'tool-config'}
            activeTile={resolvedActiveTile}
            existingConfiguration={existingConfiguration}
            categoryConfigurations={categoryConfigurations}
            onFieldChange={onFieldChange}
            onClose={onClose}
            formId={formId}
          />
        </div>

        <DialogFooter className="pt-2">
          <Button data-testid="tool-config-cancel" type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button data-testid="tool-config-save" type="submit" form={formId}>
            Save configuration
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

ConfigurationDialog.propTypes = {
  activeTile: PropTypes.object,
  existingConfiguration: PropTypes.object,
  categoryConfigurations: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onFieldChange: PropTypes.func,
};
