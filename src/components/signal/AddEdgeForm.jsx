import { useState } from 'react';
import { Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

// AddEdgeForm — the runtime "add dependency edge" control from the Topology view
// (POST /signal/api/v1/topology/edges). Two free-text fields (dependent service →
// its dependency) plus a submit; on success the parent re-polls the graph. Kept a
// dumb controlled form — the request + toast live in useSignalTopology.addEdge.
export default function AddEdgeForm({ onSubmit, submitting = false }) {
  const [service, setService] = useState('');
  const [dependsOn, setDependsOn] = useState('');

  const canSubmit = service.trim() && dependsOn.trim() && !submitting;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    const ok = await onSubmit?.({
      service: service.trim(),
      depends_on: dependsOn.trim(),
    });
    if (ok) {
      setService('');
      setDependsOn('');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-end gap-3"
      aria-label="Add dependency edge"
    >
      <div className="min-w-[200px] flex-1 space-y-1.5">
        <Label htmlFor="signal-edge-service" className="text-[11px] text-muted-foreground">
          Service (dependent)
        </Label>
        <Input
          id="signal-edge-service"
          value={service}
          onChange={(e) => setService(e.target.value)}
          placeholder="checkout-service"
        />
      </div>
      <div className="min-w-[200px] flex-1 space-y-1.5">
        <Label htmlFor="signal-edge-depends" className="text-[11px] text-muted-foreground">
          Depends on
        </Label>
        <Input
          id="signal-edge-depends"
          value={dependsOn}
          onChange={(e) => setDependsOn(e.target.value)}
          placeholder="orders-api"
        />
      </div>
      <Button type="submit" className="gap-1.5" disabled={!canSubmit}>
        <Plus className="h-4 w-4" />
        Add edge
      </Button>
      <p className="w-full text-[11px] text-muted-foreground">
        Discovery workers (OTel spans / k8s / Event Explorer) write into this same graph.
      </p>
    </form>
  );
}
