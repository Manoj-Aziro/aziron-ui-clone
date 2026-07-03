import { useState } from 'react';
import { Save } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

// WindowsForm — the lifecycle-windows editor from the prototype Settings view.
// Every field is a duration in seconds; edits are applied together via
// PUT /signal/api/v1/config { windows } and take effect on correlation immediately.
// The keys match the backend windowsDTO exactly.

const WINDOW_FIELDS = [
  { key: 'quiet_after_sec', label: 'QUIET after silence' },
  { key: 'reopen_window_sec', label: 'REOPEN from QUIET' },
  { key: 'resolved_reopen_window_sec', label: 'RESOLVED reopen guard' },
  { key: 'dedup_search_window_sec', label: 'Dedup search window' },
  { key: 'noise_window_sec', label: 'Noise window' },
  { key: 'change_lookback_sec', label: 'Change-anchor lookback' },
  { key: 'buffer_wait_sec', label: 'Event buffer wait' },
  { key: 'chain_window_sec', label: 'Causal-chain window' },
];

export default function WindowsForm({ windows, profile, onSave, onSwitchProfile, saving }) {
  const [values, setValues] = useState({});
  // Re-seed from the polled config by adjusting state during render, keyed on the
  // actual seconds values — so a background poll returning a new object reference
  // (same values) won't clobber an in-progress edit, and no sync-to-prop effect.
  const [seedKey, setSeedKey] = useState(null);
  const nextKey = windows ? WINDOW_FIELDS.map(({ key }) => windows[key] ?? 0).join(',') : null;
  if (windows && nextKey !== seedKey) {
    setSeedKey(nextKey);
    const next = {};
    WINDOW_FIELDS.forEach(({ key }) => {
      next[key] = String(windows[key] ?? 0);
    });
    setValues(next);
  }

  const apply = () => {
    const payload = {};
    WINDOW_FIELDS.forEach(({ key }) => {
      payload[key] = parseInt(values[key] || '0', 10) || 0;
    });
    onSave?.(payload);
  };

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">Lifecycle windows</h2>
        <span className="ml-auto text-[10.5px] text-muted-foreground">
          profile: <b className="text-foreground">{profile || '—'}</b> ·{' '}
          <button
            type="button"
            onClick={onSwitchProfile}
            className="font-mono font-semibold text-primary hover:underline"
            disabled={saving}
          >
            switch
          </button>
        </span>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        {WINDOW_FIELDS.map(({ key, label }) => (
          <div key={key} className="space-y-1.5">
            <Label htmlFor={`win-${key}`} className="text-[11px] text-muted-foreground">
              {label}
            </Label>
            <div className="relative">
              <Input
                id={`win-${key}`}
                inputMode="numeric"
                value={values[key] ?? ''}
                onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                className="pr-10 font-mono"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">
                sec
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-end border-t border-border px-4 py-3">
        <Button className="gap-1.5" onClick={apply} disabled={saving}>
          <Save className="h-4 w-4" />
          Apply windows
        </Button>
      </div>
    </section>
  );
}
