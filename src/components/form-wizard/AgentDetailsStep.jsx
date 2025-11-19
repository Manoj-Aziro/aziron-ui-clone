import { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useForm } from 'react-hook-form';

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
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form';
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
    <Form {...form}>
      <form className="space-y-6">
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
                />
              </FormControl>
              <StepFieldHint
                message={formErrors.name?.message}
                showValidation={shouldShowValidation('name')}
                fallback="Give your agent a memorable, action-oriented name."
              />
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
                />
              </FormControl>
              <StepFieldHint
                message={formErrors.description?.message}
                showValidation={shouldShowValidation('description')}
                fallback="Help collaborators quickly understand scope and guardrails."
              />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="systemPrompt"
          rules={{
            required: 'System prompt is required.',
          }}
          render={({ field }) => (
            <FormItem className="space-y-2">
              <FormLabel htmlFor="agent-system-prompt">System prompt</FormLabel>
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
                />
              </FormControl>
              <StepFieldHint
                message={formErrors.systemPrompt?.message}
                showValidation={shouldShowValidation('systemPrompt')}
                fallback="This sets the default behavior and priorities for the agent."
              />
            </FormItem>
          )}
        />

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
                    <SelectTrigger id="llm-provider" className="w-full">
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
                <FormControl>
                  <Select
                    value={field.value || ''}
                    onValueChange={(value) => {
                      field.onChange(value);
                      updateState('llmModel', value);
                    }}
                    disabled={!provider}
                  >
                    <SelectTrigger id="llm-model" className="w-full">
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
                </FormControl>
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
                      <SelectTrigger id="llm-api-token" className="w-full">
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
      </form>
    </Form>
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
  }).isRequired,
  showValidation: PropTypes.bool,
  onFieldChange: PropTypes.func.isRequired,
};
