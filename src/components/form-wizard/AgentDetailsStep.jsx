import { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useForm } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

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
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import apiClient from '@/lib/apiClient';
import { useSidebar } from '@/components/ui/sidebar';

function normalizeValues(values = {}) {
  return {
    name: values.name || '',
    description: values.description || '',
    systemPrompt: values.systemPrompt || '',
    llmProvider: values.llmProvider || '',
    llmModel: values.llmModel || '',
    temperature:
      values.temperature !== undefined && values.temperature !== '' ? values.temperature : 0.7,
    isRag: values.isRag ?? false,
    quickPrompts: values.quickPrompts || [],
    // Phase 3 auto-routing inputs.
    skills: Array.isArray(values.skills) ? values.skills : [],
    reasoningEnabled: values.reasoningEnabled ?? false,
    modelMode: values.modelMode || 'explicit',
  };
}

export function AgentDetailsStep({ values, onFieldChange }) {
  const { t } = useTranslation(['agent-wizard-fields', 'agent-wizard']);
  const normalizedValues = useMemo(() => normalizeValues(values), [values]);
  const form = useForm({
    defaultValues: normalizedValues,
    mode: 'onChange',
  });
  const formErrors = form.formState.errors;

  const lastSyncedRef = useRef(normalizedValues);
  const [quickPromptsTouched, setQuickPromptsTouched] = useState([]);

  const [providers, setProviders] = useState([]);
  const [providerToModels, setProviderToModels] = useState({});
  const [availableSkills, setAvailableSkills] = useState([]);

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

  // Load the skill catalog (Phase 3) after models so existing tests that mock the
  // first discovery call (models) are unaffected. Skills are optional.
  useEffect(() => {
    let mounted = true;
    async function loadSkills() {
      try {
        const response = await apiClient.get('/api/v1/search/discovery/skills');
        const data = response?.data?.data || [];
        if (mounted) setAvailableSkills(Array.isArray(data) ? data : []);
      } catch {
        if (mounted) setAvailableSkills([]);
      }
    }
    loadSkills();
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
  const modelMode = form.watch('modelMode');
  const models = useMemo(() => {
    return provider ? providerToModels[provider] || [] : [];
  }, [provider, providerToModels]);
  const updateState = (field, value) => {
    lastSyncedRef.current = {
      ...lastSyncedRef.current,
      [field]: value,
    };
    onFieldChange(field, value);
  };

  const sidebar = useSidebar();
  const isMobile = sidebar?.isMobile ?? false;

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

    // Model + mode are provider-scoped; reset to explicit so the merged model
    // dropdown re-prompts for this provider's selection (model or Auto).
    form.setValue('modelMode', 'explicit', { shouldDirty: true });
    updateState('modelMode', 'explicit');
  };

  // The model dropdown now carries an "Auto" option that encodes model_mode.
  // Selecting it keeps llmModel as a concrete fallback (the backend stores a real
  // model id and the auto-router resolves the actual model at request time).
  const handleModelChange = (value) => {
    if (value === 'auto') {
      form.setValue('modelMode', 'auto', { shouldDirty: true });
      updateState('modelMode', 'auto');
      const current = form.getValues('llmModel');
      if (!current && models.length > 0) {
        form.setValue('llmModel', models[0], { shouldDirty: true, shouldValidate: true });
        updateState('llmModel', models[0]);
      }
      return;
    }
    form.setValue('modelMode', 'explicit', { shouldDirty: true });
    updateState('modelMode', 'explicit');
    form.setValue('llmModel', value, { shouldDirty: true, shouldValidate: true });
    updateState('llmModel', value);
  };

  return (
    <Form {...form}>
      <form className="space-y-6">
        <FormField
          control={form.control}
          name="name"
          rules={{
            required: t('nameLabel'),
            minLength: {
              value: 3,
              message: t('nameLabel'),
            },
          }}
          render={({ field }) => (
            <FormItem className="space-y-2">
              <FormLabel htmlFor="agent-name">{t('nameLabel')}</FormLabel>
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
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="description"
          rules={{
            required: t('descriptionLabel'),
          }}
          render={({ field }) => (
            <FormItem className="space-y-2">
              <FormLabel htmlFor="agent-description">{t('descriptionLabel')}</FormLabel>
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
                />
              </FormControl>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="systemPrompt"
          rules={{
            required: t('systemPromptLabel'),
          }}
          render={({ field }) => (
            <FormItem className="space-y-2">
              <FormLabel htmlFor="agent-system-prompt">{t('systemPromptLabel')}</FormLabel>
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
                />
              </FormControl>
            </FormItem>
          )}
        />

        <div className="flex flex-col gap-4 md:flex-row md:flex-wrap">
          <FormField
            control={form.control}
            name="llmProvider"
            rules={{
              required: t('llmProviderLabel'),
            }}
            render={({ field }) => (
              <FormItem className="flex-1 space-y-2">
                <FormLabel htmlFor="llm-provider">{t('llmProviderLabel')}</FormLabel>
                <FormControl>
                  <Select value={field.value || ''} onValueChange={handleProviderChange}>
                    <SelectTrigger
                      id="llm-provider"
                      className="w-full"
                      isError={formErrors.llmProvider}
                    >
                      <SelectValue placeholder={t('llmProviderPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel>{t('llmProvidersLabel')}</SelectLabel>
                        {providers.map((provider) => (
                          <SelectItem key={provider} value={provider}>
                            {provider}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </FormControl>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="llmModel"
            rules={{
              required: t('llmModelLabel'),
            }}
            render={({ field }) => (
              <FormItem className="flex-1 space-y-2">
                <FormLabel htmlFor="llm-model">{t('llmModelLabel')}</FormLabel>
                {/* <FormControl> */}
                <Select
                  value={modelMode === 'auto' ? 'auto' : field.value || ''}
                  onValueChange={handleModelChange}
                  disabled={!provider}
                >
                  <SelectTrigger id="llm-model" className="w-full" isError={formErrors.llmModel}>
                    <SelectValue
                      placeholder={
                        provider ? t('llmModelPlaceholder') : t('llmModelPlaceholderNoProvider')
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>{t('llmModelsLabel')}</SelectLabel>
                      {/* Auto: top option, encodes model_mode="auto". The auto-router
                          picks the model from the agent's skills/flags at request time. */}
                      <SelectItem value="auto">
                        {t('llmModelAuto', 'Auto — pick by skills')}
                      </SelectItem>
                      {models.map((model) => (
                        <SelectItem key={model} value={model}>
                          {model}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {/* </FormControl> */}
              </FormItem>
            )}
          />
        </div>

        <div className="border-t border-border pt-6 mt-6" data-testid="advanced-config-section">
          <h3 className="text-sm font-semibold mb-4">{t('advancedConfigTitle')}</h3>
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="temperature"
              rules={{
                required: t('temperatureLabel'),
                validate: (value) => {
                  const num = parseFloat(value);
                  if (isNaN(num) || num < 0 || num > 1) {
                    return t('temperatureRangeHint');
                  }
                  return true;
                },
              }}
              render={({ field }) => (
                <FormItem className="space-y-2" data-testid="temperature-field">
                  <div className="flex items-center justify-between">
                    <div>
                      <FormLabel htmlFor="agent-temperature">{t('temperatureLabel')}</FormLabel>
                      <FormDescription>{t('temperatureHint')}</FormDescription>
                    </div>
                    <span className="text-sm font-mono font-semibold text-foreground min-w-[3rem] text-right">
                      {parseFloat(field.value).toFixed(2)}
                    </span>
                  </div>
                  <FormControl>
                    <div className="space-y-3">
                      <Slider
                        id="agent-temperature"
                        min={0}
                        max={1}
                        step={0.01}
                        value={[field.value]}
                        onValueChange={([val]) => {
                          field.onChange(val);
                          updateState('temperature', val);
                        }}
                        aria-label={t('temperatureLabel')}
                      />
                      <div className="flex justify-between text-[11px] text-muted-foreground select-none">
                        <span>0 — {t('temperatureLabelPrecise')}</span>
                        <span>0.5 — {t('temperatureLabelBalanced')}</span>
                        <span>1 — {t('temperatureLabelCreative')}</span>
                      </div>
                    </div>
                  </FormControl>
                  {formErrors.temperature && (
                    <p className="text-sm text-destructive">{formErrors.temperature.message}</p>
                  )}
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="isRag"
              render={({ field }) => (
                <FormItem
                  className="flex items-center justify-between space-y-0"
                  data-testid="is-rag-field"
                >
                  <div className="w-2/3">
                    <FormLabel htmlFor="agent-is-rag">{t('ragModeLabel')}</FormLabel>
                    <FormDescription>{t('ragModeDescription')}</FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      id="agent-is-rag"
                      checked={Boolean(field.value)}
                      onCheckedChange={(checked) => {
                        field.onChange(checked);
                        updateState('isRag', checked);
                      }}
                      aria-label={t('ragModeLabel')}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            {/* Model selection mode is folded into the model dropdown above (its
                "Auto" option sets model_mode); no separate control needed. */}

            {/* Phase 3: agent-level reasoning flag (used by Auto mode). */}
            <FormField
              control={form.control}
              name="reasoningEnabled"
              render={({ field }) => (
                <FormItem
                  className="flex items-center justify-between space-y-0"
                  data-testid="reasoning-enabled-field"
                >
                  <div className="w-2/3">
                    <FormLabel htmlFor="agent-reasoning">{t('reasoningEnabledLabel')}</FormLabel>
                    <FormDescription>{t('reasoningEnabledHint')}</FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      id="agent-reasoning"
                      checked={Boolean(field.value)}
                      onCheckedChange={(checked) => {
                        field.onChange(checked);
                        updateState('reasoningEnabled', checked);
                      }}
                      aria-label={t('reasoningEnabledLabel')}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            {/* Phase 3: skills multi-select (drives Auto-mode tier/capability needs). */}
            <FormField
              control={form.control}
              name="skills"
              render={({ field }) => {
                const selected = Array.isArray(field.value) ? field.value : [];
                const toggle = (name, checked) => {
                  const next = checked
                    ? Array.from(new Set([...selected, name]))
                    : selected.filter((s) => s !== name);
                  field.onChange(next);
                  updateState('skills', next);
                };
                return (
                  <FormItem className="space-y-2" data-testid="skills-field">
                    <FormLabel>{t('skillsLabel')}</FormLabel>
                    <FormDescription>{t('skillsHint')}</FormDescription>
                    {availableSkills.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t('skillsEmpty')}</p>
                    ) : (
                      <div className="grid grid-cols-1 gap-1 rounded-md border border-border/60 p-1 sm:grid-cols-2">
                        {availableSkills.map((skill) => (
                          <Label
                            key={skill.name}
                            htmlFor={`skill-${skill.name}`}
                            className="flex items-start gap-3 rounded-md px-3 py-2 text-sm cursor-pointer hover:bg-muted/40"
                          >
                            <Checkbox
                              id={`skill-${skill.name}`}
                              checked={selected.includes(skill.name)}
                              onCheckedChange={(checked) => toggle(skill.name, Boolean(checked))}
                            />
                            <span>
                              <span className="font-medium">
                                {skill.display_name || skill.name}
                              </span>
                              {skill.min_tier && (
                                <span className="ml-2 text-xs text-muted-foreground">
                                  {skill.min_tier}
                                </span>
                              )}
                            </span>
                          </Label>
                        ))}
                      </div>
                    )}
                  </FormItem>
                );
              }}
            />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-2/3">
                  <FormLabel>{t('quickPromptsLabel')}</FormLabel>
                  <FormDescription>{t('quickPromptsHint')}</FormDescription>
                </div>
                <Button
                  data-testid="add-quick-prompt-button"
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
                  <Plus className="h-4 w-4" />
                  {isMobile ? t('quickPromptsAddMobileButton') : t('quickPromptsAddButton')}
                </Button>
              </div>

              {(form.getValues('quickPrompts') || []).length > 0 && (
                <div
                  data-testid="quick-prompts-list"
                  className="border rounded-lg pb-6 pt-2 space-y-4"
                >
                  {(form.getValues('quickPrompts') || []).map((item, index) => (
                    <div key={index} data-testid={`quick-prompt-row-${index}`} className="px-3">
                      <div className="flex flex-row md:flex-row items-start gap-4 relative">
                        <div className="md:contents flex w-full flex-col gap-2 md:flex-row md:w-[90%] md:gap-2">
                          <div className="w-full md:w-40 relative">
                            <Input
                              data-testid={`quick-prompt-label-${index}`}
                              placeholder={t('quickPromptsLabelPlaceholder')}
                              value={item.label}
                              onChange={(e) => {
                                const prompts = form.getValues('quickPrompts') || [];
                                const updated = prompts.map((p, i) =>
                                  i === index ? { ...p, label: e.target.value } : p
                                );
                                form.setValue('quickPrompts', updated, { shouldDirty: true });
                                updateState('quickPrompts', updated);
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
                              <p className="px-1 text-sm text-destructive mt-1">
                                {t('quickPromptsLabelRequired')}
                              </p>
                            )}
                          </div>
                          <div className="flex-1 w-full relative">
                            <Input
                              data-testid={`quick-prompt-prompt-${index}`}
                              placeholder={t('quickPromptsPromptPlaceholder')}
                              value={item.prompt}
                              onChange={(e) => {
                                const prompts = form.getValues('quickPrompts') || [];
                                const updated = prompts.map((p, i) =>
                                  i === index ? { ...p, prompt: e.target.value } : p
                                );
                                form.setValue('quickPrompts', updated, { shouldDirty: true });
                                updateState('quickPrompts', updated);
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
                                {t('quickPromptsPromptRequired')}
                              </p>
                            )}
                          </div>
                        </div>
                        <Button
                          data-testid={`quick-prompt-delete-${index}`}
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const prompts = form.getValues('quickPrompts') || [];
                            const updated = prompts.filter((_, i) => i !== index);
                            form.setValue('quickPrompts', updated, { shouldTouch: false });
                            updateState('quickPrompts', updated);
                            const newTouched = quickPromptsTouched.filter((_, i) => i !== index);
                            setQuickPromptsTouched(newTouched);
                            if (updated.length === 0) {
                              form.clearErrors('quickPrompts');
                            }
                          }}
                          className="flex-shrink-0 w-auto self-center md:self-start"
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
  );
}

AgentDetailsStep.propTypes = {
  values: PropTypes.shape({
    name: PropTypes.string,
    description: PropTypes.string,
    systemPrompt: PropTypes.string,
    llmProvider: PropTypes.string,
    llmModel: PropTypes.string,
    temperature: PropTypes.number,
    isRag: PropTypes.bool,
    quickPrompts: PropTypes.arrayOf(
      PropTypes.shape({
        label: PropTypes.string,
        prompt: PropTypes.string,
      })
    ),
    skills: PropTypes.arrayOf(PropTypes.string),
    reasoningEnabled: PropTypes.bool,
    modelMode: PropTypes.oneOf(['explicit', 'auto']),
  }).isRequired,
  onFieldChange: PropTypes.func.isRequired,
};
