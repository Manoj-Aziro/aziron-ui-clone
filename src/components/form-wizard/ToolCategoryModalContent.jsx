import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { Label } from '@radix-ui/react-label';
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { DialogFooter } from '../ui/dialog';
import { Separator } from '../ui/separator';
import { DynamicForm } from './DynamicForm';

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
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="space-y-3 lg:w-5/12">
          <p className="text-sm font-semibold text-foreground">Selected tools</p>
          <div className="rounded-xl border border-border/60 bg-muted/5 overflow-y-auto h-[72cqh]">
            {activeTile?.tools?.map((tool, index) => {
              return (
                <div key={tool.id}>
                  {index > 0 && <Separator />}
                  <Label
                    htmlFor={`tool-${tool.id}`}
                    className="flex items-start gap-3 px-4 py-3 text-left text-sm text-foreground cursor-pointer hover:bg-muted/20"
                  >
                    <Checkbox
                      id={`tool-${tool.id}`}
                      onCheckedChange={() => setActiveFormSchema(tool?.schema)}
                      className="mt-1"
                    />
                    <div>
                      <div className="font-medium capitalize">{formatLabel(tool.name)}</div>
                      <p className="text-xs text-muted-foreground">{tool.description}</p>
                    </div>
                  </Label>
                </div>
              );
            })}
            {activeTile?.tools?.length === 0 && (
              <div className="px-4 py-3 text-sm text-muted-foreground">No tools found.</div>
            )}
          </div>
        </div>

        <Separator orientation="vertical" className="hidden lg:block h-auto" />

        <div className="flex-1 space-y-4 h-[72cqh] overflow-auto">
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
