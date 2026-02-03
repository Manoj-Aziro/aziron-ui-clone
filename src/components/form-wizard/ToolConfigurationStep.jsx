import PropTypes from 'prop-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Check, Loader2, PencilLine, Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { getDiscoveryTools } from '@/services/apiService';
import { cn } from '@/lib/utils';

const PREDEFINED_CATEGORY_SCHEMA_FORMS = {
  postgres: {
    type: 'object',
    properties: {
      database: { type: 'string', description: 'Database name' },
      user: { type: 'string', description: 'Database user' },
      password: { type: 'string', description: 'Password', format: 'password' },
      host: { type: 'string', description: 'Hostname or IP address' },
      port: { type: 'integer', description: 'Port number', default: 5432 },
      ssl_enabled: { type: 'boolean', description: 'Require SSL connection' },
    },
    required: ['database', 'user', 'password', 'host', 'port'],
  },
  mongodb: {
    type: 'object',
    properties: {
      uri: { type: 'string', description: 'MongoDB connection string' },
      database: { type: 'string', description: 'Database name' },
      atlas_format: {
        type: 'boolean',
        description: 'Use mongodb+srv connection string format',
      },
    },
    required: ['uri', 'database'],
  },
  jira: {
    type: 'object',
    properties: {
      jira_url: { type: 'string', description: 'Base Jira URL' },
      jira_username: { type: 'string', description: 'Jira username or email' },
      jira_api_token: { type: 'string', description: 'API token or password' },
      project_key: { type: 'string', description: 'Default project key', default: 'OPS' },
    },
    required: ['jira_url', 'jira_username', 'jira_api_token'],
  },
  execute_command: {
    type: 'object',
    properties: {
      host: { type: 'string', description: 'Remote host or IP' },
      auth_type: {
        type: 'string',
        description: 'Authentication type',
        enum: ['password', 'ssh_key'],
      },
      username: { type: 'string', description: 'SSH username' },
      password: { type: 'string', description: 'Password (if using password auth)' },
      port: { type: 'integer', description: 'SSH Port', default: 22 },
      use_sudo: { type: 'boolean', description: 'Run commands using sudo' },
    },
    required: ['host', 'auth_type', 'username', 'port'],
  },
  adaptive_cards: {
    type: 'object',
    properties: {
      api_endpoint: { type: 'string', description: 'API endpoint URL' },
      api_key: { type: 'string', description: 'Authentication API key' },
      template_id: { type: 'string', description: 'Optional template identifier' },
      enable_actions: {
        type: 'boolean',
        description: 'Allow interactive actions in cards',
        default: true,
      },
    },
    required: ['api_endpoint', 'api_key'],
  },
  // Default schema for unknown categories
  _default: {
    type: 'object',
    properties: {
      endpoint: { type: 'string', description: 'API endpoint or connection URL' },
      api_key: { type: 'string', description: 'Authentication key or token' },
      username: { type: 'string', description: 'Optional username' },
      password: { type: 'string', description: 'Optional password' },
      timeout: { type: 'integer', description: 'Timeout in seconds', default: 30 },
      ssl_verify: {
        type: 'boolean',
        description: 'Verify SSL certificates',
        default: true,
      },
    },
    required: ['endpoint', 'api_key'],
  },
};

const formatLabel = (value = '') =>
  value
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();

const getCategoryKey = (value = '') => value.toLowerCase().replace(/[\s-]+/g, '_');

function getFormDefinition(category) {
  if (!category) {
    return { title: '', description: '', fields: [] };
  }

  const primaryTool = category?.tools?.[0];
  const properties = primaryTool?.schema?.properties || {};
  const required = primaryTool?.schema?.required || [];

  const fields = Object.entries(properties).map(([name, schema]) => {
    const hasEnum = Array.isArray(schema.enum) && schema.enum.length > 0;
    const fieldType = hasEnum
      ? 'select'
      : schema.type === 'integer'
        ? 'number'
        : schema.type === 'boolean'
          ? 'switch'
          : schema.type === 'array' || schema.type === 'object'
            ? 'textarea'
            : 'text';

    return {
      name,
      label: formatLabel(name),
      type: fieldType,
      description: schema.description,
      required: required.includes(name),
      options: hasEnum
        ? schema.enum.map((option) => ({ label: formatLabel(String(option)), value: option }))
        : undefined,
      defaultValue: schema.default,
    };
  });

  return {
    title: category.display_name || formatLabel(category.category_name),
    description: primaryTool?.description || 'Configure the connection settings for this tool.',
    fields,
  };
}

function buildDefaultValues(fields, existingValues = {}) {
  return fields.reduce((accumulator, field) => {
    if (existingValues[field.name] !== undefined) {
      accumulator[field.name] = existingValues[field.name];
      return accumulator;
    }

    if (field.defaultValue !== undefined) {
      accumulator[field.name] = field.defaultValue;
      return accumulator;
    }

    if (field.type === 'switch') {
      accumulator[field.name] = false;
      return accumulator;
    }

    accumulator[field.name] = '';
    return accumulator;
  }, {});
}

function renderCategoryIcon(category) {
  if (category?.icon_base64) {
    return (
      <img
        alt={`${category.category_name} icon`}
        src={category.icon_base64}
        className="h-11 w-11 rounded-lg object-cover"
      />
    );
  }

  const fallback = (category.display_name || category.category_name || '?')
    .slice(0, 1)
    .toUpperCase();
  return (
    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-muted font-semibold text-foreground">
      {fallback}
    </div>
  );
}

export function ToolConfigurationStep({ values = {}, onFieldChange = () => {} }) {
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState(null);
  const [modalMode, setModalMode] = useState('create');
  const [selectedToolIds, setSelectedToolIds] = useState([]);
  const form = useForm({ defaultValues: {} });
  const modalInputsDisabled = false;

  const categoryConfigurations = values?.categoryConfigurations;
  const configurations = useMemo(() => categoryConfigurations || {}, [categoryConfigurations]);
  const selectedCount = Object.keys(configurations).length;

  const currentDefinition = useMemo(() => getFormDefinition(activeCategory), [activeCategory]);

  useEffect(() => {
    let mounted = true;

    const loadCategories = async () => {
      setIsLoading(true);

      try {
        const response = await getDiscoveryTools();
        const rawData = response?.data?.data;

        if (!mounted) {
          return;
        }

        // Transform API response to match component structure
        const transformedCategories = [];

        if (rawData && typeof rawData === 'object') {
          Object.entries(rawData).forEach(([categoryKey, toolsArray]) => {
            if (!Array.isArray(toolsArray) || toolsArray.length === 0) {
              return;
            }

            // Get the hardcoded schema for this category, or use default
            const categorySchema =
              PREDEFINED_CATEGORY_SCHEMA_FORMS[categoryKey] ||
              PREDEFINED_CATEGORY_SCHEMA_FORMS._default;

            const transformedTools = toolsArray.map((tool) => ({
              id: tool?.name || `${categoryKey}-${Math.random().toString(36).slice(2)}`,
              name: tool?.name || '',
              version: tool?.version || '1.0.0',
              description: tool?.description || '',
              category: categoryKey,
              // Use hardcoded schema instead of API schema
              schema: categorySchema,
            }));

            // Get display name from first tool or format category key
            const displayName = formatLabel(categoryKey);

            transformedCategories.push({
              category_name: categoryKey,
              display_name: displayName,
              tool_count: transformedTools.length,
              icon_base64: undefined, // API doesn't provide icons
              tools: transformedTools,
            });
          });
        }

        if (mounted) {
          setCategories(transformedCategories);
          setIsLoading(false);
        }
      } catch (error) {
        if (mounted) {
          console.error('Failed to load tool categories:', error);
          setCategories([]);
          setIsLoading(false);
        }
      }
    };

    loadCategories();

    return () => {
      mounted = false;
    };
  }, []);

  const closeDialog = useCallback(() => {
    setDialogOpen(false);
    setActiveCategory(null);
    setSelectedToolIds([]);
    form.reset({});
  }, [form]);

  const openDialog = useCallback(
    (category, mode = 'create') => {
      if (!category) {
        return;
      }

      const existingEntry = configurations[category.category_name];
      const definition = getFormDefinition(category);
      const defaults = buildDefaultValues(definition.fields, existingEntry?.configValues);

      form.reset(defaults);
      setSelectedToolIds(
        existingEntry?.selectedToolIds?.length
          ? existingEntry.selectedToolIds
          : category.tools.map((tool) => tool.id)
      );
      setActiveCategory(category);
      setModalMode(mode);
      setDialogOpen(true);
    },
    [configurations, form]
  );

  const handleSaveConfiguration = useCallback(
    (formValues) => {
      if (!activeCategory) {
        return;
      }

      const definition = currentDefinition;
      const normalizedValues = { ...formValues };
      definition.fields.forEach((field) => {
        if (field.type === 'number' && normalizedValues[field.name] !== '') {
          normalizedValues[field.name] = Number(normalizedValues[field.name]);
        }
        if (field.type === 'switch') {
          normalizedValues[field.name] = Boolean(normalizedValues[field.name]);
        }
      });

      const updated = {
        ...configurations,
        [activeCategory.category_name]: {
          configValues: normalizedValues,
          selectedToolIds,
          categoryLabel: activeCategory.display_name || formatLabel(activeCategory.category_name),
          updatedAt: new Date().toISOString(),
        },
      };

      onFieldChange('categoryConfigurations', updated);
      closeDialog();
    },
    [activeCategory, closeDialog, configurations, currentDefinition, onFieldChange, selectedToolIds]
  );

  const handleDeleteConfiguration = useCallback(
    (categoryName) => {
      const updated = { ...configurations };
      delete updated[categoryName];
      onFieldChange('categoryConfigurations', updated);
    },
    [configurations, onFieldChange]
  );

  const toggleToolSelection = useCallback((toolId, checked) => {
    setSelectedToolIds((previous) => {
      if (checked) {
        if (previous.includes(toolId)) {
          return previous;
        }
        return [...previous, toolId];
      }
      return previous.filter((id) => id !== toolId);
    });
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-base font-semibold text-foreground">Tool categories</p>
          <p className="text-sm text-muted-foreground">
            Connect integrations that your agent can rely on for actions.
          </p>
        </div>
        <div className="text-sm text-muted-foreground">
          {selectedCount} {selectedCount === 1 ? 'category selected' : 'categories selected'}
        </div>
      </div>

      {isLoading ? (
        <Card className="flex items-center justify-center p-10 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading categories...
        </Card>
      ) : categories?.length === 0 ? (
        <Card className="border-dashed p-8 text-center text-sm text-muted-foreground">
          No tool categories are available yet.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {categories.map((category) => {
            const isSelected = Boolean(configurations[category.category_name]);
            const label = category.display_name || formatLabel(category.category_name);

            return (
              <Card
                key={category.category_name}
                className={cn(
                  'relative flex items-center gap-4 overflow-hidden border border-border/60 bg-card/60 p-4 transition focus-within:ring-2 focus-within:ring-ring',
                  isSelected ? 'border-emerald-500/60 bg-emerald-500/5' : undefined
                )}
              >
                {isSelected && (
                  <span className="absolute left-0 top-0 flex h-6 w-6 items-center justify-center rounded-br-xl bg-emerald-500 text-white shadow-sm">
                    <Check className="h-2 w-2" />
                  </span>
                )}
                <div className="flex flex-1 items-center gap-3 pl-2 sm:pl-4">
                  <div className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-background/60">
                    {renderCategoryIcon(category)}
                  </div>
                  <div className="flex flex-col">
                    <span className="text-base font-semibold text-foreground">{label}</span>
                    <span className="text-sm text-muted-foreground">
                      {category.tool_count} {category.tool_count === 1 ? 'tool' : 'tools'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {isSelected && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-foreground"
                        onClick={() => openDialog(category, 'edit')}
                        aria-label={`Edit ${label}`}
                      >
                        <PencilLine className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleDeleteConfiguration(category.category_name)}
                        aria-label={`Remove ${label}`}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                  {!isSelected && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => openDialog(category, 'create')}
                      aria-label={`Configure ${label}`}
                    >
                      <Plus className="h-5 w-5" />
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => (!open ? closeDialog() : setDialogOpen(true))}
      >
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          {activeCategory ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {modalMode === 'edit' ? 'Edit' : 'Configure'}{' '}
                  {activeCategory.display_name || formatLabel(activeCategory.category_name)}
                </DialogTitle>
                <DialogDescription>{currentDefinition.description}</DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleSaveConfiguration)} className="space-y-6">
                  <div className="flex flex-col gap-6 lg:flex-row">
                    <div className="space-y-3 lg:w-5/12">
                      <p className="text-sm font-semibold text-foreground">Selected tools</p>
                      <div className="divide-y rounded-xl border border-border/60 bg-muted/5 max-h-[420px] overflow-y-auto">
                        {activeCategory.tools.map((tool) => {
                          const isChecked = selectedToolIds.includes(tool.id);
                          return (
                            <label
                              key={tool.id}
                              className="flex items-start gap-3 px-4 py-3 text-left text-sm text-foreground"
                            >
                              <input
                                type="checkbox"
                                className="mt-1 h-4 w-4 rounded border-border text-primary shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                checked={isChecked}
                                onChange={(event) =>
                                  toggleToolSelection(tool.id, event.target.checked)
                                }
                                aria-label={`Select ${tool.name}`}
                              />
                              <div>
                                <div className="font-medium capitalize">
                                  {formatLabel(tool.name)}
                                </div>
                                <p className="text-xs text-muted-foreground">{tool.description}</p>
                              </div>
                            </label>
                          );
                        })}
                        {activeCategory.tools.length === 0 && (
                          <div className="px-4 py-3 text-sm text-muted-foreground">
                            No tools found.
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      className="hidden lg:block lg:h-auto lg:w-px lg:bg-border/60"
                      aria-hidden="true"
                    />

                    <div className="flex-1 space-y-4">
                      <div className="space-y-4">
                        {currentDefinition.fields.map((field) => (
                          <FormField
                            key={field.name}
                            control={form.control}
                            name={field.name}
                            rules={undefined}
                            render={({ field: controllerField, fieldState }) => (
                              <FormItem>
                                <FormLabel>
                                  {field.label}
                                  {field.required && (
                                    <span className="ml-1 text-destructive">*</span>
                                  )}
                                </FormLabel>
                                <FormControl>
                                  {field.type === 'select' ? (
                                    <Select
                                      value={controllerField.value ?? ''}
                                      onValueChange={controllerField.onChange}
                                      disabled={field.disabled || modalInputsDisabled}
                                    >
                                      <SelectTrigger aria-invalid={fieldState.invalid}>
                                        <SelectValue
                                          placeholder={field.placeholder || 'Select an option'}
                                        />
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
                                      disabled={modalInputsDisabled}
                                    />
                                  ) : field.type === 'switch' ? (
                                    <div className="flex items-center gap-3">
                                      <Switch
                                        checked={Boolean(controllerField.value)}
                                        onCheckedChange={controllerField.onChange}
                                        aria-label={field.label}
                                        disabled={modalInputsDisabled}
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
                                      disabled={modalInputsDisabled}
                                    />
                                  )}
                                </FormControl>
                                {field.description && (
                                  <FormDescription>{field.description}</FormDescription>
                                )}
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <DialogFooter className="pt-2">
                    <Button type="button" variant="ghost" onClick={closeDialog}>
                      Cancel
                    </Button>
                    <Button type="submit">Save configuration</Button>
                  </DialogFooter>
                </form>
              </Form>
            </>
          ) : (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

ToolConfigurationStep.propTypes = {
  values: PropTypes.shape({
    categoryConfigurations: PropTypes.objectOf(
      PropTypes.shape({
        configValues: PropTypes.object,
        selectedToolIds: PropTypes.arrayOf(PropTypes.string),
        categoryLabel: PropTypes.string,
        updatedAt: PropTypes.string,
      })
    ),
  }),
  onFieldChange: PropTypes.func,
};
