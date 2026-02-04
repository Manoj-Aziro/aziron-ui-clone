import PropTypes from 'prop-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Check, Loader2, PencilLine, Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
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
import { getDiscoveryTools, getAgents, getVaults } from '@/services/apiService';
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

// Modular Components
function TileCard({ tile, isSelected, onOpenDialog, onDeleteConfiguration }) {
  const isAgentsTile = tile.type === 'agents';
  const isVaultsTile = tile.type === 'vaults';
  const label = tile.display_name || formatLabel(tile.category_name);
  const itemCount = tile.item_count;
  const itemLabel = isAgentsTile
    ? itemCount === 1
      ? 'agent'
      : 'agents'
    : isVaultsTile
      ? itemCount === 1
        ? 'vault'
        : 'vaults'
      : itemCount === 1
        ? 'tool'
        : 'tools';

  return (
    <Card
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
          {renderCategoryIcon(tile)}
        </div>
        <div className="flex flex-col">
          <span className="text-base font-semibold text-foreground">{label}</span>
          <span className="text-sm text-muted-foreground">
            {itemCount} {itemLabel}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-1">
        {isSelected && !isAgentsTile && !isVaultsTile && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => onOpenDialog(tile, 'edit')}
              aria-label={`Edit ${label}`}
            >
              <PencilLine className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-destructive hover:text-destructive"
              onClick={() => onDeleteConfiguration(tile.category_name)}
              aria-label={`Remove ${label}`}
            >
              <X className="h-4 w-4" />
            </Button>
          </>
        )}
        {(!isSelected || isAgentsTile || isVaultsTile) && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => onOpenDialog(tile, isAgentsTile || isVaultsTile ? 'select' : 'create')}
            aria-label={isAgentsTile || isVaultsTile ? `Select ${label}` : `Configure ${label}`}
          >
            <Plus className="h-5 w-5" />
          </Button>
        )}
      </div>
    </Card>
  );
}

TileCard.propTypes = {
  tile: PropTypes.object.isRequired,
  isSelected: PropTypes.bool.isRequired,
  onOpenDialog: PropTypes.func.isRequired,
  onDeleteConfiguration: PropTypes.func.isRequired,
};

function AgentsModalContent({ items, selectedAgentIds, onToggleSelection, onSave, onCancel }) {
  return (
    <>
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            No agents available yet.
          </div>
        ) : (
          <div className="rounded-xl border border-border/60 bg-muted/5 max-h-[420px] overflow-y-auto">
            {items.map((agent, index) => {
              const isChecked = selectedAgentIds.includes(agent.id);

              return (
                <div key={agent.id}>
                  {index > 0 && <Separator />}
                  <Label
                    htmlFor={`agent-${agent.id}`}
                    className="flex items-start gap-3 px-4 py-3 text-left text-sm text-foreground hover:bg-muted/20 cursor-pointer"
                  >
                    <Checkbox
                      id={`agent-${agent.id}`}
                      checked={isChecked}
                      onCheckedChange={(checked) => onToggleSelection(agent.id, checked)}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="font-medium">{agent.name}</div>
                      {agent.description && (
                        <p className="text-xs text-muted-foreground mt-1">{agent.description}</p>
                      )}
                      <div className="flex gap-2 mt-1 text-xs text-muted-foreground">
                        <span>{agent.provider}</span>
                        {agent.provider && agent.model && <span>•</span>}
                        <span>{agent.model}</span>
                      </div>
                    </div>
                  </Label>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <DialogFooter className="pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" onClick={onSave}>
          Save selection ({selectedAgentIds.length} selected)
        </Button>
      </DialogFooter>
    </>
  );
}

AgentsModalContent.propTypes = {
  items: PropTypes.array.isRequired,
  selectedAgentIds: PropTypes.array.isRequired,
  onToggleSelection: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

function VaultsModalContent({ items, selectedVaultKeys, onToggleSelection, onSave, onCancel }) {
  return (
    <>
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            No vaults available yet.
          </div>
        ) : (
          <div className="rounded-xl border border-border/60 bg-muted/5 max-h-[420px] overflow-y-auto">
            {items.map((vault, index) => {
              const vaultKey = vault?.key;
              const isChecked = selectedVaultKeys.includes(vaultKey);
              return (
                <div key={vaultKey}>
                  {index > 0 && <Separator />}
                  <Label
                    htmlFor={`vault-${vaultKey}`}
                    className="flex items-start gap-3 px-4 py-3 text-left text-sm text-foreground hover:bg-muted/20 cursor-pointer"
                  >
                    <Checkbox
                      id={`vault-${vaultKey}`}
                      checked={isChecked}
                      onCheckedChange={(checked) => onToggleSelection(vaultKey, checked)}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="font-medium">{vaultKey}</div>
                    </div>
                  </Label>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <DialogFooter className="pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" onClick={onSave}>
          Save selection ({selectedVaultKeys.length} selected)
        </Button>
      </DialogFooter>
    </>
  );
}

VaultsModalContent.propTypes = {
  items: PropTypes.array.isRequired,
  selectedVaultKeys: PropTypes.array.isRequired,
  onToggleSelection: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

function ToolCategoryModalContent({
  activeTile,
  form,
  currentDefinition,
  selectedToolIds,
  onToggleToolSelection,
  onSubmit,
  onCancel,
  modalInputsDisabled,
}) {
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <div className="flex flex-col gap-6 lg:flex-row">
          <div className="space-y-3 lg:w-5/12">
            <p className="text-sm font-semibold text-foreground">Selected tools</p>
            <div className="rounded-xl border border-border/60 bg-muted/5 max-h-[420px] overflow-y-auto">
              {activeTile.tools.map((tool, index) => {
                const isChecked = selectedToolIds.includes(tool.id);
                return (
                  <div key={tool.id}>
                    {index > 0 && <Separator />}
                    <Label
                      htmlFor={`tool-${tool.id}`}
                      className="flex items-start gap-3 px-4 py-3 text-left text-sm text-foreground cursor-pointer hover:bg-muted/20"
                    >
                      <Checkbox
                        id={`tool-${tool.id}`}
                        checked={isChecked}
                        onCheckedChange={(checked) => onToggleToolSelection(tool.id, checked)}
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
              {activeTile.tools.length === 0 && (
                <div className="px-4 py-3 text-sm text-muted-foreground">No tools found.</div>
              )}
            </div>
          </div>

          <Separator orientation="vertical" className="hidden lg:block h-auto" />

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
                        {field.required && <span className="ml-1 text-destructive">*</span>}
                      </FormLabel>
                      <FormControl>
                        {field.type === 'select' ? (
                          <Select
                            value={controllerField.value ?? ''}
                            onValueChange={controllerField.onChange}
                            disabled={field.disabled || modalInputsDisabled}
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
                      {field.description && <FormDescription>{field.description}</FormDescription>}
                      <FormMessage />
                    </FormItem>
                  )}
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
    </Form>
  );
}

ToolCategoryModalContent.propTypes = {
  activeTile: PropTypes.object.isRequired,
  form: PropTypes.object.isRequired,
  currentDefinition: PropTypes.object.isRequired,
  selectedToolIds: PropTypes.array.isRequired,
  onToggleToolSelection: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  modalInputsDisabled: PropTypes.bool.isRequired,
};

function ConfigurationDialog({
  open,
  activeTile,
  modalMode,
  currentDefinition,
  form,
  selectedToolIds,
  selectedAgentIds,
  selectedVaultKeys,
  modalInputsDisabled,
  onOpenChange,
  onToggleToolSelection,
  onToggleAgentSelection,
  onToggleVaultSelection,
  onSaveConfiguration,
  onClose,
}) {
  if (!activeTile) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  const title =
    activeTile.type === 'agents'
      ? 'Select Agents'
      : activeTile.type === 'vaults'
        ? 'Select Vaults'
        : `${modalMode === 'edit' ? 'Edit' : 'Configure'} ${activeTile.display_name || formatLabel(activeTile.category_name)}`;

  const description =
    activeTile.type === 'agents'
      ? 'Choose agents that can be used with this configuration.'
      : activeTile.type === 'vaults'
        ? 'Choose vaults to store and manage your data securely.'
        : currentDefinition.description;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {activeTile.type === 'agents' ? (
          <AgentsModalContent
            items={activeTile.items}
            selectedAgentIds={selectedAgentIds}
            onToggleSelection={onToggleAgentSelection}
            onSave={onSaveConfiguration}
            onCancel={onClose}
          />
        ) : activeTile.type === 'vaults' ? (
          <VaultsModalContent
            items={activeTile.items}
            selectedVaultKeys={selectedVaultKeys}
            onToggleSelection={onToggleVaultSelection}
            onSave={onSaveConfiguration}
            onCancel={onClose}
          />
        ) : (
          <ToolCategoryModalContent
            activeTile={activeTile}
            form={form}
            currentDefinition={currentDefinition}
            selectedToolIds={selectedToolIds}
            onToggleToolSelection={onToggleToolSelection}
            onSubmit={onSaveConfiguration}
            onCancel={onClose}
            modalInputsDisabled={modalInputsDisabled}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

ConfigurationDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  activeTile: PropTypes.object,
  modalMode: PropTypes.string.isRequired,
  currentDefinition: PropTypes.object.isRequired,
  form: PropTypes.object.isRequired,
  selectedToolIds: PropTypes.array.isRequired,
  selectedAgentIds: PropTypes.array.isRequired,
  selectedVaultKeys: PropTypes.array.isRequired,
  modalInputsDisabled: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  onToggleToolSelection: PropTypes.func.isRequired,
  onToggleAgentSelection: PropTypes.func.isRequired,
  onToggleVaultSelection: PropTypes.func.isRequired,
  onSaveConfiguration: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export function ToolConfigurationStep({ values = {}, onFieldChange = () => {} }) {
  const [tiles, setTiles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [activeTile, setActiveTile] = useState(null);
  const [modalMode, setModalMode] = useState('create');
  const [selectedToolIds, setSelectedToolIds] = useState([]);
  const [selectedAgentIds, setSelectedAgentIds] = useState([]);
  const [selectedVaultKeys, setSelectedVaultKeys] = useState([]);
  const form = useForm({ defaultValues: {} });
  const modalInputsDisabled = false;

  const categoryConfigurations = values?.categoryConfigurations;
  const agentConfigurations = values?.agentConfiguration;
  const vaultConfigurations = values?.vaultConfiguration;
  const configurations = useMemo(() => categoryConfigurations || {}, [categoryConfigurations]);
  const selectedCount = Object.keys(configurations).length;
  const selectedAgentsCount = selectedAgentIds.length;
  const selectedVaultsCount = selectedVaultKeys.length;

  const currentDefinition = useMemo(() => getFormDefinition(activeTile), [activeTile]);

  useEffect(() => {
    let mounted = true;

    const loadAllToolConfigurationStepTiles = async () => {
      setIsLoading(true);

      try {
        // Fetch agents, vaults, and tool categories in parallel
        const [agentsResponse, vaultsResponse, toolsResponse] = await Promise.all([
          getAgents().catch((err) => ({ error: err })),
          getVaults().catch((err) => ({ error: err })),
          getDiscoveryTools().catch((err) => ({ error: err })),
        ]);

        if (!mounted) return;

        const allTiles = [];

        // 1. Add Agents tile (always first)
        const agentsData = agentsResponse?.data || [];
        const agentsList = Array.isArray(agentsData) ? agentsData : [];

        allTiles.push({
          type: 'agents',
          category_name: 'agents',
          display_name: 'Agents',
          item_count: agentsList.length,
          icon_base64: undefined,
          items: agentsList,
        });

        // Load saved agent selections if they exist
        if (agentConfigurations?.selectedAgentIds) {
          setSelectedAgentIds(agentConfigurations.selectedAgentIds);
        }

        // 2. Add Tool Categories
        const rawToolsData = toolsResponse?.data?.data;
        if (rawToolsData && typeof rawToolsData === 'object') {
          Object.entries(rawToolsData).forEach(([categoryKey, toolsArray]) => {
            if (!Array.isArray(toolsArray) || toolsArray.length === 0) {
              return;
            }

            const categorySchema =
              PREDEFINED_CATEGORY_SCHEMA_FORMS[categoryKey] ||
              PREDEFINED_CATEGORY_SCHEMA_FORMS._default;

            const transformedTools = toolsArray.map((tool) => ({
              id: tool?.name || `${categoryKey}-${Math.random().toString(36).slice(2)}`,
              name: tool?.name || '',
              version: tool?.version || '1.0.0',
              description: tool?.description || '',
              category: categoryKey,
              schema: categorySchema,
            }));

            allTiles.push({
              type: 'tool_category',
              category_name: categoryKey,
              display_name: formatLabel(categoryKey),
              item_count: transformedTools.length,
              icon_base64: undefined,
              items: transformedTools,
              // For backward compatibility with tool categories
              tool_count: transformedTools.length,
              tools: transformedTools,
            });
          });
        }

        // 3. Add Vaults tile (always last)
        const vaultsData = vaultsResponse?.data?.data?.env_variables || [];
        const vaultsList = Array.isArray(vaultsData) ? vaultsData : [];

        allTiles.push({
          type: 'vaults',
          category_name: 'vaults',
          display_name: 'Vaults',
          item_count: vaultsList.length,
          icon_base64: undefined,
          items: vaultsList,
        });

        // Load saved vault selections if they exist
        if (vaultConfigurations?.selectedVaultKeys) {
          setSelectedVaultKeys(vaultConfigurations.selectedVaultKeys);
        }

        if (mounted) {
          setTiles(allTiles);
          setIsLoading(false);
        }
      } catch (error) {
        if (mounted) {
          console.error('Failed to load tiles:', error);
          setTiles([]);
          setIsLoading(false);
        }
      }
    };

    loadAllToolConfigurationStepTiles();

    return () => {
      mounted = false;
    };
  }, [agentConfigurations, vaultConfigurations]);

  const closeDialog = useCallback(() => {
    setDialogOpen(false);
    setActiveTile(null);
    setSelectedToolIds([]);
    form.reset({});
  }, [form]);

  const openDialog = useCallback(
    (tile, mode = 'create') => {
      if (!tile) return;

      // Handle agents tile
      if (tile.type === 'agents') {
        setDialogOpen(true);
        setActiveTile(tile);
        setModalMode(mode);
        return;
      }

      // Handle vaults tile
      if (tile.type === 'vaults') {
        setDialogOpen(true);
        setActiveTile(tile);
        setModalMode(mode);
        return;
      }

      // Handle tool category tiles
      const existingEntry = configurations[tile.category_name];
      const definition = getFormDefinition(tile);
      const defaults = buildDefaultValues(definition.fields, existingEntry?.configValues);

      form.reset(defaults);
      setSelectedToolIds(
        existingEntry?.selectedToolIds?.length
          ? existingEntry.selectedToolIds
          : tile.tools.map((tool) => tool.id)
      );
      setActiveTile(tile);
      setModalMode(mode);
      setDialogOpen(true);
    },
    [configurations, form]
  );

  const handleSaveConfiguration = useCallback(
    (formValues) => {
      if (!activeTile) return;

      // Handle agents
      if (activeTile.type === 'agents') {
        onFieldChange('agentConfiguration', {
          selectedAgentIds,
          updatedAt: new Date().toISOString(),
        });
        closeDialog();
        return;
      }

      // Handle vaults
      if (activeTile.type === 'vaults') {
        onFieldChange('vaultConfiguration', {
          selectedVaultKeys,
          updatedAt: new Date().toISOString(),
        });
        closeDialog();
        return;
      }

      // Handle tool categories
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
        [activeTile.category_name]: {
          configValues: normalizedValues,
          selectedToolIds,
          categoryLabel: activeTile.display_name || formatLabel(activeTile.category_name),
          updatedAt: new Date().toISOString(),
        },
      };

      onFieldChange('categoryConfigurations', updated);
      closeDialog();
    },
    [
      activeTile,
      closeDialog,
      configurations,
      currentDefinition,
      onFieldChange,
      selectedToolIds,
      selectedAgentIds,
      selectedVaultKeys,
    ]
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

  const toggleAgentSelection = useCallback((agentId, checked) => {
    setSelectedAgentIds((previous) => {
      if (checked) {
        if (previous.includes(agentId)) {
          return previous;
        }
        return [...previous, agentId];
      }
      return previous.filter((id) => id !== agentId);
    });
  }, []);

  const toggleVaultSelection = useCallback((vaultKey, checked) => {
    setSelectedVaultKeys((previous) => {
      if (checked) {
        if (previous.includes(vaultKey)) {
          return previous;
        }
        return [...previous, vaultKey];
      }
      return previous.filter((key) => key !== vaultKey);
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
      ) : tiles?.length === 0 ? (
        <Card className="border-dashed p-8 text-center text-sm text-muted-foreground">
          No tool categories are available yet.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {tiles.map((tile) => {
            const isAgentsTile = tile.type === 'agents';
            const isVaultsTile = tile.type === 'vaults';
            const isSelected = isAgentsTile
              ? selectedAgentsCount > 0
              : isVaultsTile
                ? selectedVaultsCount > 0
                : Boolean(configurations[tile.category_name]);

            return (
              <TileCard
                key={tile.category_name}
                tile={tile}
                isSelected={isSelected}
                onOpenDialog={openDialog}
                onDeleteConfiguration={handleDeleteConfiguration}
              />
            );
          })}
        </div>
      )}

      <ConfigurationDialog
        open={dialogOpen}
        activeTile={activeTile}
        modalMode={modalMode}
        currentDefinition={currentDefinition}
        form={form}
        selectedToolIds={selectedToolIds}
        selectedAgentIds={selectedAgentIds}
        selectedVaultKeys={selectedVaultKeys}
        modalInputsDisabled={modalInputsDisabled}
        onOpenChange={(open) => (!open ? closeDialog() : setDialogOpen(true))}
        onToggleToolSelection={toggleToolSelection}
        onToggleAgentSelection={toggleAgentSelection}
        onToggleVaultSelection={toggleVaultSelection}
        onSaveConfiguration={handleSaveConfiguration}
        onClose={closeDialog}
      />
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
    agentConfiguration: PropTypes.shape({
      selectedAgentIds: PropTypes.arrayOf(PropTypes.string),
      updatedAt: PropTypes.string,
    }),
    vaultConfiguration: PropTypes.shape({
      selectedVaultKeys: PropTypes.arrayOf(PropTypes.string),
      updatedAt: PropTypes.string,
    }),
  }),
  onFieldChange: PropTypes.func,
};
