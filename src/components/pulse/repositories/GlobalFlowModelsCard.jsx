import { useState } from 'react';
import { ChevronDown, Cpu, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';

import CustomFlowModelEntry from './CustomFlowModelEntry';
import {
  FLOW_MODEL_KEYS,
  PULSE_DEFAULT,
  flowModelOptions,
  flowModelValue,
  stringMapFromLLMModels,
} from './flowModelConstants';

// GlobalFlowModelsCard edits the tenant-wide default model per flow family
// (autonomy_settings.llm_models). Every linked repo without its own override inherits
// these; "Pulse default" leaves the flow on the built-in env/default chain.
export default function GlobalFlowModelsCard({ globalModels, onSaved }) {
  const [savingKey, setSavingKey] = useState(null);

  const handleChange = async (key, value) => {
    const nextValue = value === PULSE_DEFAULT ? '' : value;
    const currentValue = flowModelValue(globalModels, key);
    if (nextValue === currentValue) return;
    const next = stringMapFromLLMModels(globalModels);
    if (nextValue) next[key] = nextValue;
    else delete next[key];
    setSavingKey(key);
    try {
      const res = await pulseApi.updateAutonomy({ llm_models: next });
      onSaved?.(res?.llm_models ?? next);
      toast.success(
        nextValue
          ? `All repos default to ${nextValue} for ${key}`
          : `${key} back to the Pulse default`
      );
    } catch (error) {
      toast.error(error.message || 'Failed to update global flow models');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="rounded-lg border bg-card px-4 py-3" data-testid="global-flow-models">
      <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <Cpu className="h-4 w-4 text-muted-foreground" />
            Flow models
            <span className="rounded-md border bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              global defaults
            </span>
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Every repo inherits these unless it pins its own model on the card below.
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          {FLOW_MODEL_KEYS.map(({ key, label, title }) => {
            const value = flowModelValue(globalModels, key);
            const options = flowModelOptions(value);
            return (
              <label
                key={key}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <span title={title}>{label}</span>
                <Select
                  value={value || PULSE_DEFAULT}
                  onValueChange={(v) => handleChange(key, v)}
                  disabled={savingKey === key || globalModels == null}
                >
                  <SelectTrigger
                    data-testid={`global-flow-model-${key}`}
                    title={`${title} — global default. Auto-saves on change.`}
                    className={cn(
                      'h-7 w-auto justify-start gap-1 rounded border px-2 py-0 text-xs font-normal shadow-none',
                      value
                        ? 'border-violet-500/40 bg-violet-500/10 text-violet-700 hover:bg-violet-500/15 dark:text-violet-300'
                        : 'border-border/60 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <span className="max-w-[170px] truncate">
                      {savingKey === key ? 'saving…' : value || 'Pulse default'}
                    </span>
                    {savingKey === key ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <ChevronDown className="h-3 w-3 opacity-50" />
                    )}
                  </SelectTrigger>
                  <SelectContent className="w-56" onOpenAutoFocus={(e) => e.preventDefault()}>
                    <SelectItem value={PULSE_DEFAULT}>Pulse default</SelectItem>
                    {options.map((model) => (
                      <SelectItem key={model} value={model}>
                        {model}
                      </SelectItem>
                    ))}
                    <CustomFlowModelEntry
                      seed={value}
                      disabled={savingKey === key}
                      onSubmit={(model) => handleChange(key, model)}
                    />
                  </SelectContent>
                </Select>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
