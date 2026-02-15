import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Separator } from '../ui/separator';
import { Label } from '@radix-ui/react-label';
import { Checkbox } from '../ui/checkbox';
import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { DynamicForm } from './DynamicForm';
import { DialogFooter } from '../ui/dialog';
import { Button } from '../ui/button';
import PropTypes from 'prop-types';

export function ToolCategoryModalContent({ activeTile, onCancel }) {
  const [tile, setTile] = useState(null);
  const [synKey, setSynKey] = useState(0);

  const form = useForm({
    defaultValues: {},
    mode: 'all',
    shouldUnregister: true,
  });

  console.log(form, 'fmmmmmmmm');

  function onSubmit(formData) {
    console.log(formData, 'onsnnnnnnnnnnnnnnnn');
    form.reset({}, { keepValues: false });
    setSynKey(synKey + 1);
  }

  console.log(tile, 'eeeeeeeeeeeettttttttt');
  console.log(activeTile?.tools?.[0], '9999999999');
  console.log(activeTile?.tools, 'oooooossssssssss');

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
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
                      onCheckedChange={() => setTile(tool?.schema?.properties)}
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
          <div className="space-y-4">
            {Object.entries(tile || activeTile?.tools?.[0]?.schema?.properties || {})?.map(
              ([label, valObj]) => (
                <DynamicForm key={label + synKey} label={label} valObj={valObj} form={form} />
              )
            )}
            {/* <DynamicForm
              label="Select"
              valObj={{
                enum: [1, 2],
              }}
              setFormVal={setFormVal}
              form={form}
            />*/}

            {/* <DynamicForm
              label="Input"
              valObj={{
                enum: [],
              }}
              setFormVal={setFormVal}
            />*/}
            {/* {currentDefinition.fields.map((field) => (
                <FormField
                  key={field.name}
                  control={form.control}
                  name={field.name}
                  rules={undefined}
                  render={({ field: controllerField, fieldState }) => (
                    <FormItem>
                      <FormLabel>
                        {field.label}
                        {field.required && <span className="ml-1 text-destructive">*</span>}
                      </FormLabel>
                      <FormControl>
                        {field.type === 'select' ? (
                          <Select
                            value={controllerField.value ?? ''}
                            onValueChange={controllerField.onChange}
                            disabled={field.disabled}
                          >
                            <SelectTrigger aria-invalid={fieldState.invalid}>
                              <SelectValue placeholder={field.placeholder || 'Select an option'} />
                            </SelectTrigger>
                            <SelectContent>
                              {field.options?.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : field.type === 'textarea' ? (
                          <Textarea
                            rows={4}
                            placeholder={field.placeholder}
                            aria-invalid={fieldState.invalid}
                            {...controllerField}
                          />
                        ) : field.type === 'switch' ? (
                          <div className="flex items-center gap-3">
                            <Switch
                              checked={Boolean(controllerField.value)}
                              onCheckedChange={controllerField.onChange}
                              aria-label={field.label}
                            />
                            <span className="text-sm text-muted-foreground">
                              {field.placeholder || 'Toggle'}
                            </span>
                          </div>
                        ) : (
                          <Input
                            type={field.type === 'number' ? 'number' : 'text'}
                            placeholder={field.placeholder}
                            aria-invalid={fieldState.invalid}
                            {...controllerField}
                          />
                        )}
                      </FormControl>
                      {field.description && <FormDescription>{field.description}</FormDescription>}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}*/}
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
