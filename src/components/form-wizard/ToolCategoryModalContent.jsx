import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { Label } from '@radix-ui/react-label';
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { DialogFooter } from '../ui/dialog';
import { Separator } from '../ui/separator';
import { DynamicForm } from './DynamicForm';
import { ToolsList } from './ToolsList';

export function ToolCategoryModalContent({ activeTile, onCancel }) {
  const firstFormSchema = activeTile?.tools?.[0]?.schema;
  const [activeFormSchema, setActiveFormSchema] = useState(null);

  const currentActiveSchema = activeFormSchema || firstFormSchema;

  function onSubmit(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    console.log(Object.fromEntries(formData.entries()), 'forrrrrrrrrrrrrrrrr');
    e.target.reset();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="flex flex-col lg:flex-row">
        <div className="space-y-3 lg:w-5/12">
          <p className="text-sm font-semibold text-foreground">Selected tools</p>

          <ToolsList activeTile={activeTile} setActiveFormSchema={setActiveFormSchema} />
        </div>

        <Separator orientation="vertical" className="hidden lg:block h-auto" />

        <div className="flex-1 space-y-4 h-[72cqh] overflow-auto px-2 lg:ml-4">
          <div className="space-y-4 ">
            {Object.entries(currentActiveSchema?.properties || {})?.map(([label, valObj]) => (
              <DynamicForm
                key={label}
                label={label}
                valObj={valObj}
                required={currentActiveSchema?.required}
              />
            ))}
          </div>
        </div>
      </div>

      <DialogFooter className="pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">Save configuration</Button>
      </DialogFooter>
    </form>
  );
}

ToolCategoryModalContent.propTypes = {
  activeTile: PropTypes.object.isRequired,
  onCancel: PropTypes.func.isRequired,
};
