import PropTypes from 'prop-types';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '../ui/button';
import { DialogFooter } from '../ui/dialog';
import { Separator } from '../ui/separator';
import { DynamicForm } from './DynamicForm';
import { ToolsList } from './ToolsList';
import { useDispatch } from 'react-redux';
import { setToolsCat } from '@/redux/slices/createAgentSlice';
import { toast } from 'sonner';
import Flex from '../ui/flex';

function createDefVals(schemaArr) {
  const defVals = {};

  schemaArr?.forEach((schema) => {
    Object.entries(schema?.schema?.properties || {})?.forEach(([label, valObj]) => {
      defVals[label] = valObj?.default ?? (valObj?.type === 'boolean' ? false : '');
    });
  });

  return defVals;
}

export function ToolCategoryModalContent({ activeTile, onCancel, onClose }) {
  const dispatch = useDispatch();
  const firstFormSchema = activeTile?.tools;
  const [activeFormSchema, setActiveFormSchema] = useState(null);

  const currentActiveSchema = activeFormSchema || firstFormSchema;

  const form = useForm({
    defaultValues: createDefVals(currentActiveSchema),
    mode: 'all',
    shouldUnregister: true,
  });

  function onSubmit(e) {
    try {
      const formData = currentActiveSchema.map((obj) => {
        const newObj = {
          name: obj?.name,
          schema: {},
        };

        for (const [key, val] of Object.entries(e)) {
          if (obj?.schema?.properties[key]) {
            newObj.schema[key] = val;
          }
        }

        return newObj;
      });

      const payload = {
        [activeTile?.category_name]: formData,
      };

      dispatch(setToolsCat(payload));

      form.reset(createDefVals(currentActiveSchema), { keepDefaultValues: false });

      onClose();
    } catch {
      toast.error('An error occurred while saving the configuration. Please try again.');
    }
  }

  function handleActiveFormSchema(schema) {
    setActiveFormSchema(() => {
      currentActiveSchema.push(schema);
      return [...currentActiveSchema];
    });
  }

  function removeActiveFormSchema(schema) {
    setActiveFormSchema(() => {
      const updatedSchemas = currentActiveSchema.filter((s) => s.name !== schema.name);
      return updatedSchemas;
    });
  }

  return (
    <form id="tools-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
      <div className="flex flex-col lg:flex-row">
        <div className="space-y-3 lg:w-5/12 lg:h-[72cqh]">
          <p className="text-sm font-semibold text-foreground">Selected tools</p>

          <ToolsList
            activeTile={activeTile}
            // activeTile={memoizedActiveTile}
            handleActiveFormSchema={handleActiveFormSchema}
            removeActiveFormSchema={removeActiveFormSchema}
            onSubmit={onSubmit}
          />
        </div>

        <Separator orientation="vertical" className="hidden lg:block h-auto" />

        <div className="flex-1 space-y-4 h-[72cqh] overflow-auto px-2 lg:ml-4">
          <div className="space-y-4 ">
            {currentActiveSchema?.map((schema) => {
              return (
                <div key={schema?.name} className="space-y-1">
                  {/* <p className="text-sm font-medium text-foreground">{formatLabel(schema?.name)}</p>*/}

                  <Flex className="flex-col gap-4">
                    {Object.entries(schema?.schema?.properties || {}).map(([label, valObj]) => {
                      console.log(
                        'Rendering DynamicForm for label:',
                        label,
                        'with valObj:',
                        valObj
                      );
                      return (
                        <DynamicForm
                          key={label}
                          label={label}
                          valObj={valObj}
                          required={schema?.schema?.required}
                          form={form}
                        />
                      );
                    })}
                  </Flex>
                </div>
              );
            })}

            <DynamicForm
              label={'Select-Test'}
              valObj={{
                type: 'string',
                description: 'This is a test field to check the form functionality.',
                default: '',
                'x-preconfigured': true,
                enum: ['Option 1', 'Option 2', 'Option 3'],
                name: 'select_test',
              }}
              required={['Select-Test']}
              form={form}
            />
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
  onClose: PropTypes.func.isRequired,
};
