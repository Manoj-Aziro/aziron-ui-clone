import PropTypes from 'prop-types';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { DynamicForm } from './DynamicForm';
import { ToolsList } from './ToolsList';
import { toast } from 'sonner';
import Flex from '../ui/flex';
import { cn } from '@/lib/utils';
import { formId } from '@/constants/agents-constants';
import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';

function createDefVals(schemaArr) {
  const defVals = {};

  schemaArr?.forEach((schema) => {
    Object.entries(schema?.schema?.properties || {})?.forEach(([label, valObj]) => {
      defVals[label] = valObj?.default ?? (valObj?.type === 'boolean' ? false : '');
    });
  });

  return defVals;
}

function getDefaultSelectedTools(activeTile) {
  return (activeTile?.tools || []).filter((tool) => tool.defaultValue);
}

export function ToolCategoryModalContent({
  activeTile,
  existingConfiguration,
  categoryConfigurations,
  onFieldChange,
  onClose,
}) {
  const defaultSelectedTools = getDefaultSelectedTools(activeTile);
  const [activeFormSchema, setActiveFormSchema] = useState(defaultSelectedTools);

  const isForm = useMemo(() => {
    return activeFormSchema?.some((schema) => Object.keys(schema?.schema?.properties || {}).length);
  }, [activeFormSchema]);

  const form = useForm({
    defaultValues: {
      ...createDefVals(defaultSelectedTools),
      ...(existingConfiguration?.configValues || {}),
    },
    mode: 'all',
    shouldUnregister: true,
  });

  function onSubmit(e) {
    try {
      const nextConfigurations = { ...(categoryConfigurations || {}) };

      if (activeFormSchema.length === 0) {
        delete nextConfigurations[activeTile?.category_name];
      } else {
        nextConfigurations[activeTile?.category_name] = {
          categoryLabel: activeTile?.display_name || formatLabel(activeTile?.category_name),
          selectedToolIds: activeFormSchema.map((tool) => tool.name),
          configValues: { ...e },
        };
      }

      onFieldChange?.('categoryConfigurations', nextConfigurations);

      onClose();
    } catch {
      toast.error('An error occurred while saving the configuration. Please try again.');
    }
  }

  function handleActiveFormSchema(schema) {
    setActiveFormSchema((previousSchemas) => {
      if (previousSchemas.some((currentSchema) => currentSchema.name === schema.name)) {
        return previousSchemas;
      }
      const updatedSchemas = [...previousSchemas, schema];
      form.reset(
        {
          ...createDefVals(updatedSchemas),
          ...form.getValues(),
        },
        { keepDefaultValues: false }
      );
      return updatedSchemas;
    });
  }

  function removeActiveFormSchema(schema) {
    setActiveFormSchema((previousSchemas) =>
      previousSchemas.filter((currentSchema) => currentSchema.name !== schema.name)
    );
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
            handleActiveFormSchema={handleActiveFormSchema}
            removeActiveFormSchema={removeActiveFormSchema}
          />
        </div>

        {isForm && (
          <div className="relative h-full min-h-0">
            <div className="flex-1 absolute h-full w-full space-y-4 overflow-auto px-2 lg:ml-4 border-t lg:border-t-0 lg:border-l pt-4 lg:pt-0 lg:pl-4">
              <div className="space-y-4">
                {activeFormSchema?.map((schema) => {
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
  existingConfiguration: PropTypes.object,
  categoryConfigurations: PropTypes.object,
  onFieldChange: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};
