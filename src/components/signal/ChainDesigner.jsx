import { useState } from 'react';
import { Plus, Save, X, ChevronRight } from 'lucide-react';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

// ChainDesigner — the "New / Edit causal chain" workflow from the Correlation view
// of the prototype (aziron-signal/web/index.html openChainEditor/saveChain),
// reimplemented as a shadcn sheet (drawer). A chain correlates events whose
// classes appear together — ≥2 distinct ordered steps trigger. Fields: name (read
// only when editing), enabled, ordered class steps (picked from the engine's live
// vocabulary in chains().classes), a root-cause template ({anchor} substituted),
// and one-remediation-per-line. On save it POSTs to signalApi.upsertChain via the
// parent's onSave; the parent closes + re-polls.

function emptyState() {
  return { name: '', steps: [], root_cause: '', remText: '', enabled: true };
}

function fromChain(chain) {
  if (!chain) return emptyState();
  return {
    name: chain.name || '',
    steps: Array.isArray(chain.steps) ? [...chain.steps] : [],
    root_cause: chain.root_cause || '',
    remText: (chain.remediation || []).join('\n'),
    enabled: chain.enabled !== false,
  };
}

export default function ChainDesigner({
  open,
  onOpenChange,
  chain = null,
  classes = [],
  onSave,
  saving = false,
}) {
  const editing = Boolean(chain);
  const [form, setForm] = useState(() => fromChain(chain));
  const [pendingClass, setPendingClass] = useState('');

  // Reseed the form when the drawer opens (new chain vs a specific edit),
  // adjusting state during render keyed on open+chain — no sync-to-prop effect.
  const seedKey = open ? (chain?.name ?? '__new__') : null;
  const [seededFor, setSeededFor] = useState(null);
  if (seedKey !== seededFor) {
    setSeededFor(seedKey);
    if (open) {
      setForm(fromChain(chain));
      setPendingClass('');
    }
  }

  const addStep = () => {
    if (!pendingClass) return;
    setForm((prev) =>
      prev.steps.includes(pendingClass) ? prev : { ...prev, steps: [...prev.steps, pendingClass] }
    );
  };

  const removeStep = (index) => {
    setForm((prev) => ({
      ...prev,
      steps: prev.steps.filter((_, i) => i !== index),
    }));
  };

  const canSave = form.name.trim() && form.steps.length >= 2 && !saving;

  const handleSave = async () => {
    if (!canSave) return;
    const body = {
      name: form.name.trim(),
      enabled: form.enabled,
      steps: form.steps,
      root_cause: form.root_cause,
      remediation: form.remText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    };
    const ok = await onSave?.(body);
    if (ok) onOpenChange?.(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{editing ? 'Edit causal chain' : 'New causal chain'}</SheetTitle>
          <SheetDescription>
            A chain correlates events whose classes appear together — ≥2 distinct steps trigger.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-4 py-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1 space-y-1.5">
              <Label htmlFor="signal-chain-name" className="text-[11px] text-muted-foreground">
                Chain name
              </Label>
              <Input
                id="signal-chain-name"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Cache Stampede"
                readOnly={editing}
                className={editing ? 'text-muted-foreground' : undefined}
              />
            </div>
            <label className="inline-flex items-center gap-2 pb-2 text-[11px] font-medium text-muted-foreground">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
                className="h-4 w-4 accent-primary"
              />
              enabled
            </label>
          </div>

          <div className="space-y-2">
            <Label className="text-[11px] text-muted-foreground">
              Steps — ordered event classes (2–8, from the normalizer&rsquo;s vocabulary)
            </Label>
            <div className="flex min-h-[2.25rem] flex-wrap items-center gap-x-1 gap-y-2 rounded-lg border border-border bg-muted/20 px-2 py-2">
              {form.steps.length ? (
                form.steps.map((step, i) => (
                  <span key={`${step}-${i}`} className="inline-flex items-center gap-1">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 font-mono text-[10.5px] font-bold text-foreground">
                      {step}
                      <button
                        type="button"
                        onClick={() => removeStep(i)}
                        className="text-destructive"
                        aria-label={`Remove ${step}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                    {i < form.steps.length - 1 ? (
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : null}
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-muted-foreground">no steps yet — add below</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="min-w-[220px] flex-1">
                <Select value={pendingClass} onValueChange={setPendingClass}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select an event class…" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                className="gap-1.5"
                onClick={addStep}
                disabled={!pendingClass}
              >
                <Plus className="h-4 w-4" />
                Add step
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signal-chain-root" className="text-[11px] text-muted-foreground">
              Root cause template — <span className="font-mono">{'{anchor}'}</span> is replaced with
              the linked deployment/config change
            </Label>
            <Input
              id="signal-chain-root"
              value={form.root_cause}
              onChange={(e) => setForm((prev) => ({ ...prev, root_cause: e.target.value }))}
              placeholder="Cache stampede — hot key expiry flooding the backend{anchor}"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signal-chain-rem" className="text-[11px] text-muted-foreground">
              Remediation — one step per line
            </Label>
            <Textarea
              id="signal-chain-rem"
              rows={3}
              value={form.remText}
              onChange={(e) => setForm((prev) => ({ ...prev, remText: e.target.value }))}
              placeholder={'Warm the cache\nRaise the TTL jitter\nAdd a request coalescer'}
            />
          </div>

          {form.name.trim() && form.steps.length < 2 ? (
            <p className="text-[11px] font-medium text-destructive">
              A chain needs at least 2 ordered steps to trigger.
            </p>
          ) : null}
        </div>

        <SheetFooter>
          <Button variant="outline" onClick={() => onOpenChange?.(false)}>
            Cancel
          </Button>
          <Button className="gap-1.5" onClick={handleSave} disabled={!canSave}>
            <Save className="h-4 w-4" />
            {editing ? 'Save chain' : 'Create chain'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
