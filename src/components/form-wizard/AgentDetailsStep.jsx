import { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useForm } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';

import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormDescription,
} from '@/components/ui/form';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { StepFieldHint } from './StepFieldHint';
import apiClient from '@/lib/apiClient';

// Mock response for tokens
const PROVIDER_API_TOKENS = {
  anthropic: [
    {
      id: 'anthropic-token-1',
      label: 'Anthropic Default',
      maskedValue: 'sk-ant-api03-cg2...aqAA',
    },
    {
      id: 'anthropic-token-2',
      label: 'Anthropic Tier 1',
      maskedValue: 'sk-ant-api03-gqw...LgAA',
    },
    {
      id: 'anthropic-token-3',
      label: 'Anthropic R&D',
      maskedValue: 'sk-ant-api03-Mz4...jwAA',
    },
  ],
  openai: [
    {
      id: 'openai-token-1',
      label: 'OpenAI Default',
      maskedValue: 'sk-openai-api03-xks...mA0A',
    },
    {
      id: 'openai-token-2',
      label: 'OpenAI Tier 1',
      maskedValue: 'sk-openai-api03-bn2...0QxA',
    },
    {
      id: 'openai-token-3',
      label: 'OpenAI Labs',
      maskedValue: 'sk-openai-api03-pd9...vFHA',
    },
  ],
};

function normalizeValues(values = {}) {
  return {
    name: values.name || '',
    description: values.description || '',
    systemPrompt: values.systemPrompt || '',
    llmProvider: values.llmProvider || '',
    llmModel: values.llmModel || '',
    llmApiToken: values.llmApiToken || '',
    vectorSearchEnabled: values.vectorSearchEnabled ?? true,
    isRag: values.isRag ?? false,
    category: values.category || 'recruitment',
    useCase: values.useCase || 'cv_processing',
    quickPrompts: values.quickPrompts || [],
  };
}

export function AgentDetailsStep({ values, showValidation, onFieldChange }) {
  const normalizedValues = useMemo(() => normalizeValues(values), [values]);
  const form = useForm({
    defaultValues: normalizedValues,
    mode: 'onChange',
  });
  const formErrors = form.formState.errors;
  const touchedFields = form.formState.touchedFields;

  const lastSyncedRef = useRef(normalizedValues);
  const [quickPromptsTouched, setQuickPromptsTouched] = useState([]);

  const [providers, setProviders] = useState([]);
  const [providerToModels, setProviderToModels] = useState({});

  useEffect(() => {
    let mounted = true;
    async function loadModels() {
      try {
        const response = await apiClient.get('/api/v1/search/discovery/models');
        const data = response?.data?.data || {};
        const providerNames = Object.keys(data);
        const mapping = {};
        providerNames.forEach((provider) => {
          const list = data[provider] || [];
          const first = list[0];
          mapping[provider] = Array.isArray(first?.models) ? first.models : [];
        });

        if (mounted) {
          setProviders(providerNames);
          setProviderToModels(mapping);
        }
      } catch (error) {
        console.error('Failed to load LLM providers/models', error);
        if (mounted) {
          setProviders([]);
          setProviderToModels({});
        }
      }
    }

    loadModels();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const hasChanges = Object.keys(normalizedValues).some(
      (key) => lastSyncedRef.current[key] !== normalizedValues[key]
    );

    if (hasChanges) {
      form.reset(normalizedValues);
      lastSyncedRef.current = normalizedValues;
    }
  }, [form, normalizedValues]);

  const provider = form.watch('llmProvider');
  const models = useMemo(() => {
    return provider ? providerToModels[provider] || [] : [];
  }, [provider, providerToModels]);
  const apiTokens = useMemo(() => {
    return provider && PROVIDER_API_TOKENS[provider] ? PROVIDER_API_TOKENS[provider] : [];
  }, [provider]);
  const showApiTokenField = apiTokens.length > 0;

  const updateState = (field, value) => {
    lastSyncedRef.current = {
      ...lastSyncedRef.current,
      [field]: value,
    };
    onFieldChange(field, value);
  };

  const handleProviderChange = (nextProvider) => {
    form.setValue('llmProvider', nextProvider, {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
    updateState('llmProvider', nextProvider);

    form.setValue('llmModel', '', {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
    updateState('llmModel', '');

    form.setValue('llmApiToken', '', {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
    updateState('llmApiToken', '');
  };

  const shouldShowValidation = (field) => showValidation || Boolean(touchedFields?.[field]);

  return (
    <>
      <Form {...form}>
        <form className="space-y-6">
          <div>
            <h1 className="font-bold text-lg mb-2">Basic Information</h1>
            <div className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                rules={{
                  required: 'Agent name is required.',
                  minLength: {
                    value: 3,
                    message: 'Use at least three characters.',
                  },
                }}
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel htmlFor="agent-name">Agent name</FormLabel>
                    <span className="ml-1">*</span>

                    <FormControl>
                      <Input
                        id="agent-name"
                        {...field}
                        value={field.value || ''}
                        onChange={(event) => {
                          field.onChange(event);
                          updateState('name', event.target.value);
                        }}
                        aria-invalid={Boolean(formErrors.name)}
                        isError={formErrors.name}
                      />
                    </FormControl>
                    {/* <StepFieldHint
                message={formErrors.name?.message}
                showValidation={shouldShowValidation('name')}
                fallback="Give your agent a memorable, action-oriented name."
              /> */}
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                rules={{
                  required: 'Add a short description of what this agent does.',
                }}
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel htmlFor="agent-description">Description</FormLabel>
                    <span className="ml-1">*</span>
                    <FormControl>
                      <Textarea
                        id="agent-description"
                        rows={5}
                        {...field}
                        value={field.value || ''}
                        onChange={(event) => {
                          field.onChange(event);
                          updateState('description', event.target.value);
                        }}
                        aria-invalid={Boolean(formErrors.description)}
                        isError={formErrors.description}
                        placeholder="What does this agent do, and what should it NOT do?"
                      />
                    </FormControl>
                    <StepFieldHint
                      message={formErrors.description?.message}
                      showValidation={shouldShowValidation('description')}
                      fallback="This description appears in the Agents list and helps others understand scope and guardrails."
                    />
                  </FormItem>
                )}
              />
            </div>
          </div>
          <hr />
          <div>
            <h1 className="font-bold text-lg">Core Behaviour</h1>
            <FormField
              control={form.control}
              name="systemPrompt"
              rules={{
                required: 'System prompt is required.',
              }}
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel htmlFor="agent-system-prompt">System prompt</FormLabel>
                  <span className="ml-1">*</span>
                  <FormControl>
                    <Textarea
                      id="agent-system-prompt"
                      rows={6}
                      {...field}
                      value={field.value || ''}
                      onChange={(event) => {
                        field.onChange(event);
                        updateState('systemPrompt', event.target.value);
                      }}
                      aria-invalid={Boolean(formErrors.systemPrompt)}
                      isError={formErrors.systemPrompt}
                      placeholder="Any additional comments "
                    />
                  </FormControl>
                  <StepFieldHint
                    message={formErrors.systemPrompt?.message}
                    showValidation={shouldShowValidation('systemPrompt')}
                    fallback="Defines the agent’s default behavior and priorities."
                  />
                </FormItem>
              )}
            />
          </div>

          <div className="flex flex-col gap-4 md:flex-row md:flex-wrap">
            <FormField
              control={form.control}
              name="llmProvider"
              rules={{
                required: 'Select an LLM provider.',
              }}
              render={({ field }) => (
                <FormItem className="flex-1 space-y-2">
                  <FormLabel htmlFor="llm-provider">LLM provider</FormLabel>
                  <FormControl>
                    <Select value={field.value || ''} onValueChange={handleProviderChange}>
                      <SelectTrigger
                        id="llm-provider"
                        className="w-full"
                        isError={formErrors.llmProvider}
                      >
                        <SelectValue placeholder="Select provider" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectLabel>Providers</SelectLabel>
                          {providers.map((provider) => (
                            <SelectItem key={provider} value={provider}>
                              {provider}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </FormControl>
                  <StepFieldHint
                    message={formErrors.llmProvider?.message}
                    showValidation={shouldShowValidation('llmProvider')}
                    fallback="Choose the default model provider for this agent."
                  />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="llmModel"
              rules={{
                required: 'Select an LLM model.',
              }}
              render={({ field }) => (
                <FormItem className="flex-1 space-y-2">
                  <FormLabel htmlFor="llm-model">LLM model</FormLabel>
                  {/* <FormControl> */}
                  <Select
                    value={field.value || ''}
                    onValueChange={(value) => {
                      field.onChange(value);
                      updateState('llmModel', value);
                    }}
                    disabled={!provider}
                  >
                    <SelectTrigger id="llm-model" className="w-full" isError={formErrors.llmModel}>
                      <SelectValue
                        placeholder={provider ? 'Select model' : 'Select provider first'}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel>Models</SelectLabel>
                        {models.map((model) => (
                          <SelectItem key={model} value={model}>
                            {model}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {/* </FormControl> */}
                  <StepFieldHint
                    message={formErrors.llmModel?.message}
                    showValidation={shouldShowValidation('llmModel')}
                    fallback="Models are filtered based on the selected provider."
                  />
                </FormItem>
              )}
            />
            {showApiTokenField && (
              <FormField
                control={form.control}
                name="llmApiToken"
                rules={{
                  validate: (value) => {
                    if (!showApiTokenField) {
                      return true;
                    }
                    if (!value) {
                      return 'Select an API token.';
                    }
                    return true;
                  },
                }}
                render={({ field }) => (
                  <FormItem className="flex-1 space-y-2">
                    <FormLabel htmlFor="llm-api-token">API token</FormLabel>
                    <FormControl>
                      <Select
                        value={field.value || ''}
                        onValueChange={(value) => {
                          field.onChange(value);
                          updateState('llmApiToken', value);
                        }}
                      >
                        <SelectTrigger
                          id="llm-api-token"
                          className="w-full"
                          isError={formErrors.llmApiToken}
                        >
                          <SelectValue placeholder="Select token" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectLabel>API tokens</SelectLabel>
                            {apiTokens.map((token) => {
                              const secondaryText =
                                token.maskedValue ||
                                token.masked_value ||
                                token.subtitle ||
                                token.hint ||
                                token.description ||
                                token.preview ||
                                token.value;

                              return (
                                <SelectItem key={token.id} value={token.id} className="py-2">
                                  <div className="flex flex-col gap-0.5 text-left">
                                    <span className="text-sm font-medium text-foreground">
                                      {token.label}
                                    </span>
                                    {secondaryText ? (
                                      <span className="text-xs text-muted-foreground font-mono truncate">
                                        {secondaryText}
                                      </span>
                                    ) : null}
                                  </div>
                                </SelectItem>
                              );
                            })}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FormControl>
                    <StepFieldHint
                      message={formErrors.llmApiToken?.message}
                      showValidation={shouldShowValidation('llmApiToken')}
                      fallback="Choose the default API token for this agent."
                    />
                  </FormItem>
                )}
              />
            )}
          </div>

          <div className="border-t border-border pt-6 mt-6">
            <h3 className="text-sm font-semibold mb-4">Advanced Configuration</h3>
            <div className="space-y-4">
              <div className="flex flex-col gap-4 md:flex-row md:gap-4">
                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem className="flex-1 space-y-2">
                      <FormLabel htmlFor="agent-category">Category</FormLabel>
                      <FormControl>
                        <Input id="agent-category" {...field} disabled className="bg-muted" />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="useCase"
                  render={({ field }) => (
                    <FormItem className="flex-1 space-y-2">
                      <FormLabel htmlFor="agent-use-case">Use Case</FormLabel>
                      <FormControl>
                        <Input id="agent-use-case" {...field} disabled className="bg-muted" />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="vectorSearchEnabled"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                    <label
                      htmlFor="vector-search-switch"
                      className="flex-1 space-y-0.5 cursor-pointer"
                    >
                      <FormLabel className="text-base cursor-pointer">Vector Search</FormLabel>
                      <FormDescription>
                        Enable vector search capabilities for this agent
                      </FormDescription>
                    </label>
                    <FormControl>
                      <Switch
                        id="vector-search-switch"
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked);
                          updateState('vectorSearchEnabled', checked);
                        }}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="isRag"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                    <label htmlFor="is-rag-switch" className="flex-1 space-y-0.5 cursor-pointer">
                      <FormLabel className="text-base cursor-pointer">RAG Mode</FormLabel>
                      <FormDescription>
                        Enable Retrieval-Augmented Generation for enhanced context
                      </FormDescription>
                    </label>
                    <FormControl>
                      <Switch
                        id="is-rag-switch"
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked);
                          updateState('isRag', checked);
                        }}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              {/* Quick Prompts Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <FormLabel>Quick Prompts</FormLabel>
                    <FormDescription>
                      Add up to 5 quick prompts for common tasks (optional)
                    </FormDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const prompts = form.getValues('quickPrompts') || [];
                      if (prompts.length < 5) {
                        const updated = [...prompts, { label: '', prompt: '' }];
                        form.setValue('quickPrompts', updated, { shouldTouch: false });
                        updateState('quickPrompts', updated);
                        form.clearErrors('quickPrompts');
                        setQuickPromptsTouched([
                          ...quickPromptsTouched,
                          { label: false, prompt: false },
                        ]);
                      }
                    }}
                    disabled={(form.getValues('quickPrompts') || []).length >= 5}
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add Prompt
                  </Button>
                </div>

                {(form.getValues('quickPrompts') || []).length > 0 && (
                  <div className="border rounded-lg pb-6 pt-2 space-y-4">
                    {(form.getValues('quickPrompts') || []).map((item, index) => (
                      <div key={index} className="px-3">
                        <div className="flex flex-col md:flex-row items-start gap-2 relative">
                          <div className="w-full md:w-40 relative">
                            <Input
                              placeholder="Label"
                              value={item.label}
                              onChange={(e) => {
                                const prompts = form.getValues('quickPrompts') || [];
                                const updated = prompts.map((p, i) =>
                                  i === index ? { ...p, label: e.target.value } : p
                                );
                                form.setValue('quickPrompts', updated, { shouldDirty: true });
                                updateState('quickPrompts', updated);

                                // Mark prompt as touched if label has content
                                if (e.target.value.trim()) {
                                  const newTouched = [...quickPromptsTouched];
                                  if (!newTouched[index]) newTouched[index] = {};
                                  newTouched[index].label = true;
                                  newTouched[index].prompt = true;
                                  setQuickPromptsTouched(newTouched);
                                }
                              }}
                              onBlur={(e) => {
                                const newTouched = [...quickPromptsTouched];
                                if (!newTouched[index]) newTouched[index] = {};
                                newTouched[index].label = true;
                                if (e.target.value.trim()) {
                                  newTouched[index].prompt = true;
                                }
                                setQuickPromptsTouched(newTouched);
                                form.trigger('quickPrompts');
                              }}
                              isError={quickPromptsTouched[index]?.label && !item.label?.trim()}
                            />
                            {quickPromptsTouched[index]?.label && !item.label?.trim() && (
                              <p className="absolute px-1 text-sm text-destructive mt-1">
                                Label is required
                              </p>
                            )}
                          </div>
                          <div className="flex-1 w-full relative">
                            <Input
                              placeholder="Prompt text"
                              value={item.prompt}
                              onChange={(e) => {
                                const prompts = form.getValues('quickPrompts') || [];
                                const updated = prompts.map((p, i) =>
                                  i === index ? { ...p, prompt: e.target.value } : p
                                );
                                form.setValue('quickPrompts', updated, { shouldDirty: true });
                                updateState('quickPrompts', updated);

                                // Mark label as touched if prompt has content
                                if (e.target.value.trim()) {
                                  const newTouched = [...quickPromptsTouched];
                                  if (!newTouched[index]) newTouched[index] = {};
                                  newTouched[index].label = true;
                                  newTouched[index].prompt = true;
                                  setQuickPromptsTouched(newTouched);
                                }
                              }}
                              onBlur={(e) => {
                                const newTouched = [...quickPromptsTouched];
                                if (!newTouched[index]) newTouched[index] = {};
                                newTouched[index].prompt = true;
                                if (e.target.value.trim()) {
                                  newTouched[index].label = true;
                                }
                                setQuickPromptsTouched(newTouched);
                                form.trigger('quickPrompts');
                              }}
                              isError={quickPromptsTouched[index]?.prompt && !item.prompt?.trim()}
                            />
                            {quickPromptsTouched[index]?.prompt && !item.prompt?.trim() && (
                              <p className="px-1 text-sm text-destructive mt-1">
                                Prompt is required
                              </p>
                            )}
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              const prompts = form.getValues('quickPrompts') || [];
                              const updated = prompts.filter((_, i) => i !== index);
                              form.setValue('quickPrompts', updated, { shouldTouch: false });
                              updateState('quickPrompts', updated);

                              // Remove touched state for the deleted row
                              const newTouched = quickPromptsTouched.filter((_, i) => i !== index);
                              setQuickPromptsTouched(newTouched);

                              if (updated.length === 0) {
                                form.clearErrors('quickPrompts');
                              }
                            }}
                            className="flex-shrink-0 w-full md:w-auto self-start"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </form>
      </Form>
    </>
  );
}

AgentDetailsStep.propTypes = {
  values: PropTypes.shape({
    name: PropTypes.string,
    description: PropTypes.string,
    systemPrompt: PropTypes.string,
    llmProvider: PropTypes.string,
    llmModel: PropTypes.string,
    llmApiToken: PropTypes.string,
    vectorSearchEnabled: PropTypes.bool,
    isRag: PropTypes.bool,
    category: PropTypes.string,
    useCase: PropTypes.string,
    quickPrompts: PropTypes.arrayOf(
      PropTypes.shape({
        label: PropTypes.string,
        prompt: PropTypes.string,
      })
    ),
  }).isRequired,
  showValidation: PropTypes.bool,
  onFieldChange: PropTypes.func.isRequired,
};
