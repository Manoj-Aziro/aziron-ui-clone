import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Check, Eye, EyeOff, Loader2, X } from 'lucide-react';
import { useParams } from 'react-router-dom';

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import aiVoiceIcon from '@/assets/svg/ai-voice.svg';
import {
  getAllowedProviders,
  validateProviderKey as validateProviderKeyService,
  getProviderKey,
} from '@/services/apiService';

const PROVIDER_LABELS = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  'azure openai': 'Azure OpenAI',
  'google vertex ai': 'Google Vertex AI',
  cohere: 'Cohere',
};

function capitalizeWord(s) {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const PROVIDER_MODELS = ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini'];

export function CreateApiKeyCard({
  apiKeyName,
  description,
  provider,
  providerApiKey,
  isSubmitting = false,
  onChange,
  onCancel,
  onCreate,
  mode = 'create',
}) {
  const { tabSubAction } = useParams();
  const [isApiKeyVisible, setIsApiKeyVisible] = useState(false);
  const [validationStatus, setValidationStatus] = useState('idle'); // idle | validating | success
  const [apiKeyError, setApiKeyError] = useState('');
  const [nameError, setNameError] = useState('');
  const [providerError, setProviderError] = useState('');
  const [modelsError, setModelsError] = useState('');
  const [selectedModels, setSelectedModels] = useState([]);
  const [availableProviderModels, setAvailableProviderModels] = useState([]);
  const [providerOptions, setProviderOptions] = useState([]);
  const [isLoadingProviders, setIsLoadingProviders] = useState(false);
  const [providersError, setProvidersError] = useState('');

  const handleFieldChange = (field, value) => {
    onChange?.({ field, value });
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    let valid = true;
    // Validate API Key Name
    if (!apiKeyName || !apiKeyName.trim()) {
      setNameError('API Key Name is required.');
      valid = false;
    } else {
      setNameError('');
    }
    // Validate Provider
    if (!provider || !provider.trim()) {
      setProviderError('Provider is required.');
      valid = false;
    } else {
      setProviderError('');
    }
    // Validate Provider API Key
    if (!providerApiKey || !providerApiKey.trim()) {
      setApiKeyError('Provider API Key is required.');
      valid = false;
    } else {
      setApiKeyError('');
    }
    // Validate Models (after key validated)
    if (validationStatus === 'success' && selectedModels.length === 0) {
      setModelsError('At least one model must be selected.');
      valid = false;
    } else {
      setModelsError('');
    }
    if (!valid) return;
    onCreate?.();
  };

  const handlePasteApiKey = (event) => {
    if (!event.clipboardData) return;
    event.preventDefault();
    const text = event.clipboardData.getData('text') || '';
    const trimmed = text.trim();
    if (trimmed) {
      handleFieldChange('providerApiKey', trimmed);
      // validate immediately on paste only
      validateProviderKey(trimmed);
    }
  };

  const toggleApiKeyVisibility = () => {
    if (validationStatus === 'success') return;
    setIsApiKeyVisible((prev) => !prev);
  };

  const validateProviderKey = async (valueOverride) => {
    const value = (valueOverride || providerApiKey || '').trim();
    // Ensure a provider is selected before validating
    const selectedProvider = typeof provider === 'string' && provider.trim() ? provider.trim() : '';
    if (!selectedProvider) {
      setProviderError('Provider is required.');
      return;
    }
    setProviderError('');
    if (!value) {
      setValidationStatus('idle');
      setApiKeyError('Provider API Key is required.');
      return;
    }
    setApiKeyError('');
    try {
      setValidationStatus('validating');
      const payload = {
        provider:
          typeof selectedProvider === 'string' ? selectedProvider.toLowerCase() : selectedProvider,
        api_key: value,
      };

      const res = await validateProviderKeyService(payload);

      const result = res?.data;
      if (result?.success) {
        setValidationStatus('success');
        // Support response shapes where models live in result.data.models
        const modelsFromResult =
          (Array.isArray(result.models) && result.models) ||
          (Array.isArray(result.data?.models) && result.data.models) ||
          [];
        setAvailableProviderModels(modelsFromResult);
        // do not auto-select models; user can pick from dropdown
      } else {
        setValidationStatus('failed');
        const msg = result?.message || 'Validation failed';
        throw new Error(msg);
      }
    } catch (error) {
      console.error('Failed to validate API key:', error);
      setValidationStatus('failed');
      setApiKeyError(error?.message || 'Failed to validate API key.');
    }
  };

  // When editing and parent did not supply apiKeyName (e.g. page refresh),
  // fetch the key using the route param and prefill via onChange.
  useEffect(() => {
    if (mode !== 'edit') return;
    if (apiKeyName && apiKeyName.trim()) return; // already have data
    if (!tabSubAction) return;

    let cancelled = false;
    let decodedKey = tabSubAction;
    try {
      decodedKey = decodeURIComponent(tabSubAction);
    } catch {
      // ignore decode errors, use raw value
    }

    const fetchForEdit = async () => {
      try {
        const res = await getProviderKey(decodedKey);
        const data = res?.data?.data ?? res?.data;
        if (!data || cancelled) return;

        handleFieldChange('apiKeyName', data.key_name || data.name || '');
        handleFieldChange('description', data.description || data.display_name || '');
        handleFieldChange('provider', data.provider || '');
        // never prefill the secret
        handleFieldChange('providerApiKey', '');

        const models = Array.isArray(data.allowed_models) ? data.allowed_models : [];
        if (models.length > 0) {
          setSelectedModels(models);
          setAvailableProviderModels(models);
          handleFieldChange('providerModels', models);
          setValidationStatus('success');
        } else {
          handleFieldChange('providerModels', []);
        }
      } catch (error) {
        console.error('Failed to load API key for edit:', error);
      }
    };

    fetchForEdit();

    return () => {
      cancelled = true;
    };
  }, [mode, apiKeyName, tabSubAction]);

  // Reset validation state when provider changes
  useEffect(() => {
    setValidationStatus('idle');
    setSelectedModels([]);
    handleFieldChange('providerModels', []);
    setAvailableProviderModels([]);
    if (apiKeyError) setApiKeyError('');
    if (providerError) setProviderError('');
  }, [provider]);

  useEffect(() => {
    setValidationStatus('idle');
    setSelectedModels([]);
    setAvailableProviderModels([]);
    if (providerApiKey) {
      handleFieldChange('providerModels', []);
    }
  }, [providerApiKey]);

  const hasValidatedKey = validationStatus === 'success';

  useEffect(() => {
    let mounted = true;
    const fetchProviders = async () => {
      setIsLoadingProviders(true);
      setProvidersError('');
      try {
        const res = await getAllowedProviders();

        const payload = res?.data;
        let rawList = [];

        if (Array.isArray(payload)) {
          rawList = payload;
        } else if (Array.isArray(payload?.data)) {
          rawList = payload.data;
        } else if (Array.isArray(payload?.providers)) {
          rawList = payload.providers;
        }

        // Normalize into { label, value } items
        const items = (rawList || []).map((it) => {
          if (typeof it === 'string') {
            const raw = String(it);
            const key = raw.toLowerCase();
            const label = PROVIDER_LABELS[key] || capitalizeWord(raw);
            return { label, value: raw };
          }
          const rawLabel = it.name || it.provider || it.id || JSON.stringify(it);
          const value = it.provider || it.name || it.id || rawLabel;
          const label = PROVIDER_LABELS[String(value).toLowerCase()] || rawLabel;
          return { label, value };
        });

        if (mounted) {
          setProviderOptions(items);
          if (!items || items.length === 0) {
            setProvidersError('No providers available');
          }
        }
      } catch (error) {
        console.error('Failed to fetch allowed providers:', error);
        if (mounted) {
          setProvidersError('Failed to load providers');
          setProviderOptions([]);
        }
      } finally {
        if (mounted) setIsLoadingProviders(false);
      }
    };

    fetchProviders();

    return () => {
      mounted = false;
    };
  }, []);

  const toggleModel = (model) => {
    setSelectedModels((prev) => {
      const exists = prev.includes(model);
      const next = exists ? prev.filter((m) => m !== model) : [...prev, model];
      handleFieldChange('providerModels', next);
      return next;
    });
  };

  const clearModel = (model) => {
    setSelectedModels((prev) => {
      const next = prev.filter((m) => m !== model);
      handleFieldChange('providerModels', next);
      return next;
    });
  };

  const handleKeyDown = (e) => {
    const allowedKeys = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab'];

    // Allow Ctrl/Cmd shortcuts (paste, copy, select all)
    if (e.ctrlKey || e.metaKey) return;

    // Allow navigation + delete keys
    if (allowedKeys.includes(e.key)) return;

    // Block everything else (typing)
    e.preventDefault();
  };
  return (
    <Card className="border-secondary bg-card hover:bg-card shadow-none hover:shadow-none">
      <form onSubmit={handleSubmit} className="flex flex-col h-full" autoComplete="off">
        <CardHeader className="py-4 border-b border-secondary space-y-0 hidden md:flex">
          <CardTitle className="text-lg text-foreground font-medium">
            {mode === 'edit' ? 'Update API Key' : 'Create API Key'}
          </CardTitle>
          <CardDescription className="text-secondary-foreground">
            Securely generate and manage access for integrations.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex-1 space-y-6 pt-0 max-h-[calc(100vh-250px)] overflow-y-auto pt-4">
          <div className="space-y-2  max-w-xs">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="api-key-name" className="text-sm font-medium text-foreground">
                API Key Name <span className="text-destructive">*</span>
              </label>
            </div>
            <Input
              id="api-key-name"
              value={apiKeyName}
              onChange={(e) => {
                handleFieldChange('apiKeyName', e.target.value);
                if (nameError) setNameError('');
              }}
              isError={nameError}
              placeholder="e.g. OpenAI Production"
              // required removed, handled by React validation
            />
            {nameError && <p className="text-xs text-destructive mt-1">{nameError}</p>}
            <p className="text-sm text-muted-foreground">
              A unique name to identify this key across your organization.
            </p>
          </div>

          <div className="space-y-2  max-w-xs">
            <label htmlFor="api-key-description" className="text-sm font-medium text-foreground">
              Description <span className="text-[11px] text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id="api-key-description"
              value={description}
              onChange={(e) => handleFieldChange('description', e.target.value)}
              placeholder="Used by backend service for production AI calls."
              rows={5}
              className="resize-none"
            />
          </div>

          <div className="space-y-2  max-w-xs">
            <label htmlFor="ai-provider" className="text-sm font-medium text-foreground">
              Select AI provider
            </label>
            <Select
              value={provider}
              onValueChange={(value) => {
                handleFieldChange('provider', value);
                if (providerError) setProviderError('');
              }}
            >
              <SelectTrigger
                id="ai-provider"
                className="w-full"
                showChevron
                isError={providerError}
              >
                <div className="flex w-full items-center gap-2 text-sm">
                  {!provider && (
                    <span className="inline-flex h-5 w-5 items-center justify-center overflow-hidden rounded-full bg-muted">
                      <img src={aiVoiceIcon} alt="AI provider" className="h-4 w-4" />
                    </span>
                  )}
                  <span className="truncate text-left text-muted-foreground">
                    {provider || 'Choose provider'}
                  </span>
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {isLoadingProviders && (
                    <SelectItem key="loading" value="">
                      Loading providers...
                    </SelectItem>
                  )}
                  {!isLoadingProviders && providersError && (
                    <SelectItem key="error" value="">
                      Failed to load providers
                    </SelectItem>
                  )}
                  {!isLoadingProviders &&
                    providerOptions.length > 0 &&
                    providerOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {providerError && <p className="text-xs text-destructive mt-1">{providerError}</p>}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="provider-api-key" className="text-sm font-medium text-foreground">
                Provider API Key <span className="text-destructive">*</span>
              </label>
            </div>

            <div className="flex gap-4">
              <div className="space-y-1 max-w-xs">
                <div className="relative">
                  <Input
                    id="provider-api-key"
                    type={isApiKeyVisible ? 'text' : 'password'}
                    value={providerApiKey}
                    onChange={(e) => {
                      handleFieldChange('providerApiKey', e.target.value);
                      if (apiKeyError) setApiKeyError('');
                    }}
                    onPaste={handlePasteApiKey}
                    onKeyDown={handleKeyDown}
                    // validation triggered only on paste
                    placeholder="Paste secret key"
                    className="font-mono tracking-tight pr-16"
                    // required removed, handled by React validation
                  />
                  <div className="absolute inset-y-0 right-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleApiKeyVisibility}
                      className="text-muted-foreground hover:text-foreground"
                      aria-label={isApiKeyVisible ? 'Hide API key' : 'Show API key'}
                    >
                      {validationStatus === 'success' ? (
                        <Check className="h-4 w-4 text-emerald-500" />
                      ) : isApiKeyVisible ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  Enter the API key issued by the provider. It will be encrypted and never shown
                  again.
                </p>
                {apiKeyError && <p className="text-xs text-destructive mt-1">{apiKeyError}</p>}
              </div>
              <div className="text-sm flex gap-4">
                <div className="h-3 w-3">
                  {validationStatus === 'validating' && (
                    <Loader2 className="h-4 w-4 animate-spin mt-2" />
                  )}
                </div>
                <div>
                  <div className="font-medium text-muted-foregound">Status:</div>{' '}
                  {validationStatus === 'validating' && (
                    <span className="inline-flex items-center gap-1">
                      {/* <Loader2 className="h-3 w-3 animate-spin" /> */}
                      <span>Validating API key...</span>
                    </span>
                  )}
                  {validationStatus === 'idle' && <span>Waiting for validation</span>}
                  {validationStatus === 'success' && (
                    <>
                      {' '}
                      <span className="">API key validated successfully.</span>
                      <span> {(availableProviderModels.length || 0) + ' models available'}</span>
                    </>
                  )}
                  {validationStatus === 'failed' && (
                    <span className="text-destructive">Validation Failed</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {hasValidatedKey && (
            <div className="mt-2 flex flex-col gap-4 md:flex-row md:items-start">
              <div className="flex-1 space-y-2 max-w-xs">
                <label className="text-sm font-medium text-foreground">
                  Select provider Models <span className="text-destructive">*</span>
                </label>
                {modelsError && <p className="text-xs text-destructive mt-1">{modelsError}</p>}
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="flex h-9 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <span className="truncate text-left text-muted-foreground">
                        {selectedModels.length === 0
                          ? 'Choose models'
                          : `${selectedModels.length} model${selectedModels.length > 1 ? 's' : ''} selected`}
                      </span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[280px] p-2" align="start" sideOffset={4}>
                    <div className="flex flex-col gap-1">
                      {(() => {
                        const modelsSource =
                          availableProviderModels.length > 0
                            ? availableProviderModels
                            : PROVIDER_MODELS;
                        return (
                          modelsSource.length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  const allSelected = selectedModels.length === modelsSource.length;
                                  const next = allSelected ? [] : [...modelsSource];
                                  setSelectedModels(next);
                                  handleFieldChange('providerModels', next);
                                }}
                                className="flex w-full items-center justify-between rounded px-2 py-1.5 text-sm hover:bg-muted"
                              >
                                <div className="flex items-center gap-2">
                                  <Checkbox
                                    checked={
                                      selectedModels.length === modelsSource.length &&
                                      modelsSource.length > 0
                                    }
                                    className="h-3.5 w-3.5"
                                  />
                                  <span className="truncate text-left">Select all models</span>
                                </div>
                              </button>
                              <div className="my-1 h-px bg-border" />
                            </>
                          )
                        );
                      })()}
                      {(availableProviderModels.length > 0
                        ? availableProviderModels
                        : PROVIDER_MODELS
                      ).map((model) => {
                        const checked = selectedModels.includes(model);
                        return (
                          <button
                            key={model}
                            type="button"
                            onClick={() => toggleModel(model)}
                            className="flex w-full items-center justify-between rounded px-2 py-1.5 text-sm hover:bg-muted"
                          >
                            <div className="flex items-center gap-2">
                              <span className="truncate text-left">{model}</span>
                            </div>
                            {checked && <Check className="h-3.5 w-3.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="flex-1 space-y-2">
                <label className="text-sm font-medium text-foreground">Selected Models</label>
                <div className="flex flex-wrap gap-2">
                  {selectedModels.length === 0 && (
                    <span className="text-xs text-muted-foreground">No models selected yet.</span>
                  )}
                  {selectedModels.map((model) => (
                    <button
                      key={model}
                      type="button"
                      className="inline-flex items-center gap-1 rounded-lg border border-border p-2 text-xs text-foreground"
                    >
                      <span className="truncate max-w-[120px] mr-1">{model}</span>
                      <X className="h-3 w-3" onClick={() => clearModel(model)} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex items-center justify-end gap-2 pt-4 border-t border-secondary ">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="default"
            disabled={
              isSubmitting || (!(mode === 'edit') && !hasValidatedKey) || !(apiKeyName || '').trim()
            }
          >
            {mode === 'edit' ? 'Update API Key' : 'Create API Key'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

CreateApiKeyCard.propTypes = {
  apiKeyName: PropTypes.string,
  description: PropTypes.string,
  provider: PropTypes.string,
  providerApiKey: PropTypes.string,
  isSubmitting: PropTypes.bool,
  onChange: PropTypes.func,
  onCancel: PropTypes.func,
  onCreate: PropTypes.func,
  mode: PropTypes.oneOf(['create', 'edit']),
};

export default CreateApiKeyCard;
