/**
 * SearchTypeahead — Combobox bound to AppStateContext.
 * Built with Popover + Input + Button (no shadcn Command needed).
 *
 * Props (from node.config / node.props):
 *   placeholder  — input placeholder
 *   dataBinding  — {endpoint, params: [stateKey to set]}
 *   displayKey   — property key of each option to show (default "label")
 *   valueKey     — property key to use as option value (default "value")
 *   appId        — app UUID (passed down from AppNode)
 *
 * Fetches options from /api/v1/pulse/apps/{appId}/data/{endpoint}.
 * On select → sets AppStateContext[dataBinding.params[0]] = selectedValue.
 */
import { useState, useEffect, useRef } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChevronsUpDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppState } from '../app-renderer/AppStateContext';
import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

export default function SearchTypeahead({ node, appId }) {
  const cfg = node?.config ?? node?.props ?? {};
  const {
    placeholder = 'Search…',
    dataBinding,
    displayKey = 'label',
    valueKey = 'value',
  } = cfg;

  const { appState, setAppStateKey } = useAppState();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);

  const stateKey = dataBinding?.params?.[0];
  const selectedValue = stateKey ? appState[stateKey] : null;

  useEffect(() => {
    if (!appId || !dataBinding?.endpoint) return;
    setLoading(true);
    const url = API_ENDPOINTS.PULSE_APPS.DATA(appId, dataBinding.endpoint);
    apiClient
      .get(url)
      .then((res) => setOptions(Array.isArray(res.data) ? res.data : []))
      .catch(() => setOptions([]))
      .finally(() => setLoading(false));
  }, [appId, dataBinding?.endpoint]);

  const filtered = query
    ? options.filter((o) =>
        String(o[displayKey] ?? '').toLowerCase().includes(query.toLowerCase())
      )
    : options;

  const selectedLabel =
    options.find((o) => o[valueKey] === selectedValue)?.[displayKey] ?? selectedValue ?? placeholder;

  const handleSelect = (val) => {
    if (stateKey) setAppStateKey(stateKey, val);
    setOpen(false);
    setQuery('');
  };

  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v) setTimeout(() => inputRef.current?.focus(), 50); }}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between text-sm"
        >
          <span className="truncate">{selectedLabel}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[280px] p-1" align="start">
        <Input
          ref={inputRef}
          placeholder={placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mb-1 h-8 text-sm"
        />
        <div className="max-h-[220px] overflow-y-auto">
          {loading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
          ) : filtered.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No options found.</p>
          ) : (
            filtered.map((opt) => (
              <button
                key={opt[valueKey]}
                type="button"
                onClick={() => handleSelect(opt[valueKey])}
                className={cn(
                  'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground cursor-pointer',
                  selectedValue === opt[valueKey] && 'font-medium'
                )}
              >
                <Check
                  className={cn(
                    'h-4 w-4 shrink-0',
                    selectedValue === opt[valueKey] ? 'opacity-100' : 'opacity-0'
                  )}
                />
                {opt[displayKey]}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
