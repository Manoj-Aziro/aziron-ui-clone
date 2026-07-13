import { useState } from 'react';
import { CalendarOff, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { hhmmss } from '@/lib/signal/format';
import { cn } from '@/lib/utils';

// MaintenanceCard — the maintenance-windows manager from the prototype Settings
// view. While a window is active the engine auto-suppresses matching alerts (all
// services, or a scoped csv). Start creates a window for N minutes; End now closes
// an active one early. Data + mutations flow through the settings hook.

export default function MaintenanceCard({ windows, onAdd, onEnd }) {
  const [name, setName] = useState('');
  const [services, setServices] = useState('');
  const [minutes, setMinutes] = useState('30');
  const [busy, setBusy] = useState(false);

  const list = windows || [];

  const add = async () => {
    setBusy(true);
    try {
      const parsedServices = services
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await onAdd?.({
        name: name || 'maintenance',
        services: parsedServices,
        minutes: parseInt(minutes || '30', 10) || 30,
      });
      setName('');
      setServices('');
      setMinutes('30');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
        <CalendarOff className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">Maintenance windows</h2>
        <span className="ml-auto text-[10px] text-muted-foreground">
          alerts auto-suppressed while active
        </span>
      </div>
      <div className="p-4">
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <div className="min-w-[150px] flex-1 space-y-1.5">
            <Label htmlFor="mw-name" className="text-[11px] text-muted-foreground">
              Name
            </Label>
            <Input
              id="mw-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="db maintenance"
            />
          </div>
          <div className="min-w-[170px] flex-1 space-y-1.5">
            <Label htmlFor="mw-svcs" className="text-[11px] text-muted-foreground">
              Services (csv · blank = all)
            </Label>
            <Input
              id="mw-svcs"
              value={services}
              onChange={(e) => setServices(e.target.value)}
              placeholder="orders-db,orders-api"
            />
          </div>
          <div className="w-[90px] space-y-1.5">
            <Label htmlFor="mw-min" className="text-[11px] text-muted-foreground">
              Minutes
            </Label>
            <Input
              id="mw-min"
              inputMode="numeric"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </div>
          <Button className="gap-1.5" onClick={add} disabled={busy}>
            <Plus className="h-4 w-4" />
            Start
          </Button>
        </div>

        {list.length ? (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {list.map((m) => {
              const active = new Date(m.until) > new Date();
              return (
                <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <CalendarOff className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                      <span className="truncate">{m.name}</span>
                      <span
                        className={cn(
                          'text-[10px] font-bold',
                          active ? 'text-warning' : 'text-muted-foreground'
                        )}
                      >
                        {active ? `ACTIVE · until ${hhmmss(m.until)}` : 'ended'}
                      </span>
                    </div>
                    <div className="font-mono text-[10.5px] text-muted-foreground">
                      {m.services && m.services.length ? m.services.join(', ') : 'all services'} ·{' '}
                      {m.suppressed || 0} alerts absorbed
                    </div>
                  </div>
                  {active ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => onEnd?.(m.id)}
                    >
                      End now
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
            No maintenance windows yet.
          </p>
        )}
      </div>
    </section>
  );
}
