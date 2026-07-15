import { useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';

import CustomFlowModelEntry from './CustomFlowModelEntry';
import {
  INHERIT_GLOBAL,
  flowModelOptions,
  flowModelValue,
  stringMapFromLLMModels,
} from './flowModelConstants';

// FlowModelSelect is an inline auto-saving model picker for ONE flow family on ONE repo.
// "Global" (no override) inherits the tenant-wide default from the Flow models card; picking
// a model pins this repo's flow to it. PATCHes the git-connection with the FULL llm_models
// map (the backend replaces the map) and reflects the persisted value back into the hook.
export default function FlowModelSelect({ connection, flow, globalModels, onSaved }) {
  const [saving, setSaving] = useState(false);
  const current = flowModelValue(connection.llm_models, flow.key);
  const globalDefault = flowModelValue(globalModels, flow.key);
  const overridden = current !== '';
  const options = flowModelOptions(current, globalDefault);

  const saveModel = async (nextValue) => {
    if (nextValue === current) return;
    const next = stringMapFromLLMModels(connection.llm_models);
    if (nextValue) next[flow.key] = nextValue;
    else delete next[flow.key];
    setSaving(true);
    try {
      const res = await pulseApi.updateGitConnection(connection.id, { llm_models: next });
      onSaved?.(connection.id, { llm_models: res?.llm_models ?? next });
      toast.success(
        nextValue
          ? `${flow.title} pinned to ${nextValue} for ${connection.repo_full_name}`
          : `${flow.title} back to the global default for ${connection.repo_full_name}`
      );
    } catch (error) {
      toast.error(error.message || `Failed to update ${flow.label} model`);
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (value) => {
    saveModel(value === INHERIT_GLOBAL ? '' : value);
  };

  const inheritLabel = globalDefault ? `Global (${globalDefault})` : 'Global (Pulse default)';
  return (
    <Select
      value={overridden ? current : INHERIT_GLOBAL}
      onValueChange={handleChange}
      disabled={saving}
    >
      <SelectTrigger
        data-testid={`flow-model-${flow.key}`}
        title={`${flow.title} — ${overridden ? `pinned to ${current}` : `using ${inheritLabel.toLowerCase()}`}. Auto-saves on change.`}
        className={cn(
          'h-6 w-auto justify-start gap-1 rounded border px-1.5 py-0 text-xs font-normal shadow-none',
          overridden
            ? 'border-violet-500/40 bg-violet-500/10 text-violet-700 hover:bg-violet-500/15 dark:text-violet-300'
            : 'border-border/60 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
        )}
      >
        <span className="max-w-[180px] truncate">
          {flow.label}: {saving ? 'saving…' : overridden ? current : 'global'}
        </span>
        {saving ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <ChevronDown className="h-3 w-3 opacity-50" />
        )}
      </SelectTrigger>
      <SelectContent className="w-64" onOpenAutoFocus={(e) => e.preventDefault()}>
        <SelectItem value={INHERIT_GLOBAL}>{inheritLabel}</SelectItem>
        {options.map((model) => (
          <SelectItem key={model} value={model}>
            {model}
          </SelectItem>
        ))}
        <CustomFlowModelEntry
          seed={current || globalDefault}
          disabled={saving}
          onSubmit={saveModel}
        />
      </SelectContent>
    </Select>
  );
}
