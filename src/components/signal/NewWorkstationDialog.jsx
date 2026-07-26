import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

// NewWorkstationDialog — the client-side new-workstation form ported from the vanilla
// new-workstation dialog. A workstation is one end-to-end ingestion workflow; created
// rows persist to localStorage as honest WIP shells until the workstation API ships.

const EMPTY = { name: '', environment: '', region: '', app: '', description: '' };

export default function NewWorkstationDialog({ open, onOpenChange, onCreate }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleOpenChange = (next) => {
    if (!next) {
      setForm(EMPTY);
      setError('');
    }
    onOpenChange(next);
  };

  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await onCreate({
        name: form.name,
        labels: {
          environment: form.environment,
          region: form.region,
          app: form.app,
        },
        description: form.description,
      });
      if (result?.error) {
        setError(result.error);
        return;
      }
      setForm(EMPTY);
      setError('');
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>New workstation</DialogTitle>
          <DialogDescription>
            A workstation is one end-to-end ingestion workflow: its own source instances,
            credentials, use-case wiring and funnel. Labels are structured key:value pairs.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="ws-name">Workstation name</Label>
            <Input
              id="ws-name"
              autoFocus
              placeholder="stg02"
              value={form.name}
              onChange={set('name')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submit();
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ws-env" className="font-mono text-[11px]">
                environment
              </Label>
              <Input
                id="ws-env"
                placeholder="staging"
                value={form.environment}
                onChange={set('environment')}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ws-region" className="font-mono text-[11px]">
                region
              </Label>
              <Input
                id="ws-region"
                placeholder="eu-west-1"
                value={form.region}
                onChange={set('region')}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ws-app" className="font-mono text-[11px]">
              app
            </Label>
            <Input id="ws-app" placeholder="aziron-mesh" value={form.app} onChange={set('app')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ws-desc">Description (optional)</Label>
            <Input
              id="ws-desc"
              placeholder="Second staging mesh — canary ingestion"
              value={form.description}
              onChange={set('description')}
            />
          </div>
          {error ? <p className="text-[12px] font-medium text-destructive">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? 'Creating…' : 'Create workstation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
