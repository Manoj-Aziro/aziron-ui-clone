import { useEffect, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { StepFieldHint } from './StepFieldHint';
import apiClient from '@/lib/apiClient';

export function AgentDetailsStep({ values, errors, showValidation, onFieldChange }) {
  const provider = values.llmProvider || '';
  const [providers, setProviders] = useState([]);
  const [providerToModels, setProviderToModels] = useState({});

  useEffect(() => {
    let mounted = true;
    async function loadModels() {
      try {
        const response = await apiClient.get('/api/v1/search/discovery/models', {
          // if this endpoint is public in your setup, you can uncomment:
          // skipAuth: true,
        });
        const data = response?.data?.data || {};
        const providerNames = Object.keys(data);
        const mapping = {};
        providerNames.forEach((p) => {
          // Flatten arrays (per shape in prompt)
          const list = data[p] || [];
          const first = list[0];
          mapping[p] = Array.isArray(first?.models) ? first.models : [];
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

  const models = useMemo(() => {
    return provider ? providerToModels[provider] || [] : [];
  }, [provider, providerToModels]);

  function handleProviderChange(nextProvider) {
    onFieldChange('llmProvider', nextProvider);
    // reset/clear model when provider changes
    onFieldChange('llmModel', '');
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="agent-name">Agent name</Label>
        <Input
          id="agent-name"
          value={values.name}
          onChange={(event) => onFieldChange('name', event.target.value)}
          aria-invalid={Boolean(showValidation && errors.name)}
        />
        <StepFieldHint
          message={errors.name}
          showValidation={showValidation}
          fallback="Give your agent a memorable, action-oriented name."
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="agent-description">Description</Label>
        <Textarea
          id="agent-description"
          value={values.description}
          onChange={(event) => onFieldChange('description', event.target.value)}
          rows={5}
          aria-invalid={Boolean(showValidation && errors.description)}
        />
        <StepFieldHint
          message={errors.description}
          showValidation={showValidation}
          fallback="Help collaborators quickly understand scope and guardrails."
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="agent-system-prompt">System prompt</Label>
        <Textarea
          id="agent-system-prompt"
          value={values.systemPrompt}
          onChange={(event) => onFieldChange('systemPrompt', event.target.value)}
          rows={6}
          aria-invalid={Boolean(showValidation && errors.systemPrompt)}
        />
        <StepFieldHint
          message={errors.systemPrompt}
          showValidation={showValidation}
          fallback="This sets the default behavior and priorities for the agent."
        />
      </div>

      <div className="flex flex-col gap-4 md:flex-row">
        <div className="flex-1 space-y-2">
          <Label htmlFor="llm-provider">LLM provider</Label>
          <Select value={provider} onValueChange={handleProviderChange}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select provider" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Providers</SelectLabel>
                {providers.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <StepFieldHint
            message={errors.llmProvider}
            showValidation={showValidation}
            fallback="Choose the default model provider for this agent."
          />
        </div>

        <div className="flex-1 space-y-2">
          <Label htmlFor="llm-model">LLM model</Label>
          <Select
            value={values.llmModel || ''}
            onValueChange={(v) => onFieldChange('llmModel', v)}
            disabled={!provider}
          >
            <SelectTrigger className="w-full">
              <SelectValue
                placeholder={provider ? 'Select model' : 'Select provider first'}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Models</SelectLabel>
                {models.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <StepFieldHint
            message={errors.llmModel}
            showValidation={showValidation}
            fallback="Models are filtered based on the selected provider."
          />
        </div>
      </div>
    </div>
  );
}


