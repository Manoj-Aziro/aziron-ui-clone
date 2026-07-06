import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { ArrowUp, ArrowDown, X, Plus, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { setLlmFallbackChain } from '@/services/llmProvidersService';
import { errMsg } from './utils';

const ADVANCE_ON = ['rate_limit', 'server_error', 'timeout', 'model_not_found', 'authentication'];

// Screen B (P2) — cross-provider fallback chain editor. The ordered list of
// fallback providers tried after this one. Reorder with up/down; the server runs
// DFS cycle detection on save and rejects cycles (surfaced as an error toast).
export default function FallbackChainEditor({ provider, allProviders, onSaved }) {
  const initialChain = Array.isArray(provider.fallback?.chain) ? provider.fallback.chain : [];
  const initialAdvance = Array.isArray(provider.fallback?.advance_on)
    ? provider.fallback.advance_on
    : ['rate_limit', 'server_error', 'timeout', 'model_not_found'];

  const [chain, setChain] = useState(initialChain);
  const [advanceOn, setAdvanceOn] = useState(initialAdvance);
  const [toAdd, setToAdd] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setChain(Array.isArray(provider.fallback?.chain) ? provider.fallback.chain : []);
    setAdvanceOn(
      Array.isArray(provider.fallback?.advance_on)
        ? provider.fallback.advance_on
        : ['rate_limit', 'server_error', 'timeout', 'model_not_found']
    );
  }, [provider]);

  const available = (allProviders || [])
    .map((p) => p.name)
    .filter((n) => n !== provider.name && !chain.includes(n));

  const selfLoop = chain.includes(provider.name);

  const move = (i, dir) => {
    const next = [...chain];
    const t = i + dir;
    if (t < 0 || t >= next.length) return;
    [next[i], next[t]] = [next[t], next[i]];
    setChain(next);
  };
  const remove = (i) => setChain(chain.filter((_, idx) => idx !== i));
  const add = () => {
    if (toAdd && !chain.includes(toAdd)) {
      setChain([...chain, toAdd]);
      setToAdd('');
    }
  };
  const toggleAdvance = (c) =>
    setAdvanceOn((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));

  const save = async () => {
    if (selfLoop) {
      toast.error('A provider cannot fall back to itself');
      return;
    }
    setSaving(true);
    try {
      await setLlmFallbackChain(provider.id, { chain, advance_on: advanceOn });
      toast.success('Fallback chain saved');
      onSaved?.();
    } catch (err) {
      // Server returns 400 on a detected cycle — surface it as the cycle warning.
      toast.error(errMsg(err, 'Failed to save fallback chain'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-xl">
      <p className="text-sm text-muted-foreground">
        Providers tried after{' '}
        <span className="font-medium text-foreground">
          {provider.display_name || provider.name}
        </span>{' '}
        when a request is advanceable. The server rejects any chain that would form a cycle.
      </p>

      {selfLoop && (
        <div className="flex items-center gap-2 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4" /> A provider cannot appear in its own chain.
        </div>
      )}

      <div className="space-y-2">
        <div className="rounded-md border border-border/60 divide-y">
          {chain.length === 0 && (
            <div className="px-3 py-3 text-sm text-muted-foreground">
              No fallback configured — dynamic env order is used at runtime.
            </div>
          )}
          {chain.map((name, i) => (
            <div key={name} className="flex items-center gap-2 px-3 py-2">
              <span className="text-xs text-muted-foreground w-5">{i + 1}.</span>
              <span className="flex-1 font-medium">{name}</span>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                disabled={i === 0}
                onClick={() => move(i, -1)}
                aria-label="Move up"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                disabled={i === chain.length - 1}
                onClick={() => move(i, 1)}
                aria-label="Move down"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 text-destructive"
                onClick={() => remove(i)}
                aria-label="Remove"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>

        {available.length > 0 && (
          <div className="flex items-center gap-2">
            <div className="w-56">
              <Select value={toAdd} onValueChange={setToAdd}>
                <SelectTrigger showChevron>
                  <SelectValue placeholder="Add provider…" />
                </SelectTrigger>
                <SelectContent>
                  {available.map((n) => (
                    <SelectItem key={n} value={n}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button size="sm" variant="outline" onClick={add} disabled={!toAdd}>
              <Plus className="h-4 w-4 mr-1" /> Add
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Advance on</p>
        <div className="flex flex-wrap gap-2">
          {ADVANCE_ON.map((c) => {
            const on = advanceOn.includes(c);
            return (
              <button
                key={c}
                type="button"
                onClick={() => toggleAdvance(c)}
                className="focus:outline-none"
              >
                <Badge variant={on ? 'default' : 'outline'} className="cursor-pointer">
                  {c}
                </Badge>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Error categories that hand off to the next provider. Others surface immediately.
        </p>
      </div>

      <div className="flex justify-end">
        <Button onClick={save} disabled={saving || selfLoop}>
          {saving ? 'Saving…' : 'Save chain'}
        </Button>
      </div>
    </div>
  );
}

FallbackChainEditor.propTypes = {
  provider: PropTypes.object.isRequired,
  allProviders: PropTypes.array,
  onSaved: PropTypes.func,
};
