import PropTypes from 'prop-types';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { DynamicForm } from './DynamicForm';
import { ToolsList } from './ToolsList';
import { useDispatch } from 'react-redux';
import { setToolsCat } from '@/redux/slices/createAgentSlice';
import { toast } from 'sonner';
import Flex from '../ui/flex';
import { cn } from '@/lib/utils';
import { formId } from '@/constants/agents-constants';

function createDefVals(schemaArr) {
  const defVals = {};

  schemaArr?.forEach((schema) => {
    Object.entries(schema?.schema?.properties || {})?.forEach(([label, valObj]) => {
      defVals[label] = valObj?.default ?? (valObj?.type === 'boolean' ? false : '');
    });
  });

  return defVals;
}

export function ToolCategoryModalContent({ activeTile, onClose }) {
  const dispatch = useDispatch();
  const firstFormSchema = activeTile?.tools;
  const [activeFormSchema, setActiveFormSchema] = useState(null);

  const currentActiveSchema = activeFormSchema || firstFormSchema;

  const isForm = useMemo(() => {
    return currentActiveSchema?.some(
      (schema) => Object.keys(schema?.schema?.properties || {}).length
    );
  }, [currentActiveSchema]);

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
    <form id={formId} className="h-full relative" onSubmit={form.handleSubmit(onSubmit)}>
      <div
        className={cn(
          'grid h-full absolute w-full grid-cols-1 gap-4',
          isForm ? 'lg:grid-cols-2 lg:gap-0' : 'lg:grid-cols-1'
        )}
      >
        <div className="space-y-3 overflow-hidden pb-4 lg:pb-0">
          <p className="text-sm font-semibold text-foreground">Selected tools</p>

          <ToolsList
            activeTile={activeTile}
            // activeTile={memoizedActiveTile}
            handleActiveFormSchema={handleActiveFormSchema}
            removeActiveFormSchema={removeActiveFormSchema}
            onSubmit={onSubmit}
          />
        </div>

        {isForm && (
          <div className="relative h-full min-h-0">
            <div className="flex-1 absolute h-full w-full space-y-4 overflow-auto px-2 lg:ml-4 border-t lg:border-t-0 lg:border-l pt-4 lg:pt-0 lg:pl-4">
              <div className="space-y-4">
                {currentActiveSchema?.map((schema) => {
                  const properties = schema?.schema?.properties || {};
                  if (!Object.keys(properties).length) return null;
                  return (
                    <div key={schema?.name} className="space-y-1">
                      {/* <p className="text-sm font-medium text-foreground">{formatLabel(schema?.name)}</p>*/}
                      <Flex className="flex-col gap-4">
                        {Object.entries(schema?.schema?.properties || {}).map(([label, valObj]) => {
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
              </div>
            </div>
          </div>
        )}
      </div>
    </form>
  );
}

ToolCategoryModalContent.propTypes = {
  activeTile: PropTypes.object.isRequired,
  onCancel: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
