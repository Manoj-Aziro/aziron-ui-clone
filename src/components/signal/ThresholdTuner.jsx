import { useEffect, useState } from 'react';
import { SlidersHorizontal, Check } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

// ThresholdTuner — the "Tune thresholds" panel from the Correlation view of the
// prototype (aziron-signal/web/index.html fillTune/applyTune). Hot-tunes the live
// engine: the five dimension weights (which MUST sum to 1.0 — validated client
// side before the request is allowed) plus the attach threshold, confidence gate,
// and buffer-min-events. On apply it PUTs the whole config bundle via the parent's
// onApply (signalApi.putConfig); the change is live for the very next event.

const WEIGHT_KEYS = ['signature', 'topology', 'causal', 'change', 'temporal'];

function seed(config) {
  const w = config?.weights || {};
  return {
    signature: Number(w.signature) || 0,
    topology: Number(w.topology) || 0,
    causal: Number(w.causal) || 0,
    change: Number(w.change) || 0,
    temporal: Number(w.temporal) || 0,
    attach_threshold: Number(config?.attach_threshold) || 0.6,
    confidence_gate: Number(config?.confidence_gate) || 70,
    buffer_min_events: Number(config?.buffer_min_events) || 3,
  };
}

export default function ThresholdTuner({ open, config, onApply, saving = false }) {
  const [form, setForm] = useState(() => seed(config));

  // Reseed from live config each time the panel opens so it reflects the latest
  // engine state (and any change made elsewhere between opens).
  useEffect(() => {
    if (open) setForm(seed(config));
  }, [open, config]);

  if (!open) return null;

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const num = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };

  const weightSum = WEIGHT_KEYS.reduce((sum, key) => sum + num(form[key]), 0);
  const sumValid = Math.abs(weightSum - 1) <= 0.01;
  const canApply = sumValid && !saving;

  const handleApply = async () => {
    if (!canApply) return;
    await onApply?.({
      weights: {
        signature: num(form.signature),
        topology: num(form.topology),
        causal: num(form.causal),
        change: num(form.change),
        temporal: num(form.temporal),
      },
      attach_threshold: num(form.attach_threshold),
      confidence_gate: parseInt(form.confidence_gate, 10) || 0,
      buffer_min_events: parseInt(form.buffer_min_events, 10) || 0,
    });
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <SlidersHorizontal className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">Tune thresholds</h2>
        <span className="ml-auto font-mono text-[10px] text-muted-foreground">
          applies immediately · survives restart · PUT /api/v1/signal/config
        </span>
      </div>

      <div className="space-y-4 px-4 py-4">
        {/* weights row — must sum to 1.0 */}
        <div className="flex flex-wrap items-end gap-3">
          {WEIGHT_KEYS.map((key) => (
            <div key={key} className="w-28 space-y-1.5">
              <Label
                htmlFor={`signal-tune-${key}`}
                className="text-[11px] capitalize text-muted-foreground"
              >
                {key}
              </Label>
              <Input
                id={`signal-tune-${key}`}
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={form[key]}
                onChange={(e) => setField(key, e.target.value)}
              />
            </div>
          ))}
          <div className="pb-2 text-[11px] font-bold">
            Σ{' '}
            <span className={cn('font-mono', sumValid ? 'text-emerald-600' : 'text-destructive')}>
              {weightSum.toFixed(2)}
            </span>
          </div>
        </div>

        {/* thresholds row */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-40 space-y-1.5">
            <Label htmlFor="signal-tune-attach" className="text-[11px] text-muted-foreground">
              Attach threshold
            </Label>
            <Input
              id="signal-tune-attach"
              type="number"
              step="0.05"
              min="0.2"
              max="0.95"
              value={form.attach_threshold}
              onChange={(e) => setField('attach_threshold', e.target.value)}
            />
          </div>
          <div className="w-40 space-y-1.5">
            <Label htmlFor="signal-tune-gate" className="text-[11px] text-muted-foreground">
              Confidence gate %
            </Label>
            <Input
              id="signal-tune-gate"
              type="number"
              step="5"
              min="50"
              max="100"
              value={form.confidence_gate}
              onChange={(e) => setField('confidence_gate', e.target.value)}
            />
          </div>
          <div className="w-40 space-y-1.5">
            <Label htmlFor="signal-tune-buffer" className="text-[11px] text-muted-foreground">
              Buffer min events
            </Label>
            <Input
              id="signal-tune-buffer"
              type="number"
              step="1"
              min="2"
              max="10"
              value={form.buffer_min_events}
              onChange={(e) => setField('buffer_min_events', e.target.value)}
            />
          </div>
          <Button className="gap-1.5" onClick={handleApply} disabled={!canApply}>
            <Check className="h-4 w-4" />
            Apply
          </Button>
          {!sumValid ? (
            <span className="pb-2 text-[10.5px] font-semibold text-destructive">
              Weights must sum to 1.00
            </span>
          ) : null}
        </div>

        <p className="text-[10.5px] leading-relaxed text-muted-foreground">
          Weights must sum to 1.0. Higher <b>attach threshold</b> = stricter joining (more, smaller
          incidents); lower = aggressive folding. The <b>confidence gate</b> holds Jira delivery for
          re-analysis below it; ≥90% RCA (plus a change anchor) unlocks the guarded rollback.
        </p>
      </div>
    </div>
  );
}
