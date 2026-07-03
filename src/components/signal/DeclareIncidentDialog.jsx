import { useState } from 'react';
import { Megaphone, Siren } from 'lucide-react';
import { toast } from 'sonner';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { signalApi } from '@/services/signalApiService';

const REPORTER = 'dominic@aziro.com';
const SEVERITIES = ['P1', 'P2', 'P3', 'P4'];

// DeclareIncidentDialog — the human-intake path (same engine path as Slack /
// Teams / Jira). Picks a service (from the live topology), a severity, and a
// free-text "what is broken?", then POSTs to signalApi.declare and hands the
// resulting incident back to the caller (which navigates to its detail). If an
// incident is already open on that service the backend attaches to it rather
// than opening a duplicate.
export default function DeclareIncidentDialog({ open, onOpenChange, services = [], onDeclared }) {
  const [service, setService] = useState('');
  const [severity, setSeverity] = useState('P3');
  const [title, setTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Effective service is DERIVED, not synced via an effect: the user's pick,
  // else the first topology node. No stale-value flash on open.
  const effectiveService = service || services[0] || '';

  const submit = async () => {
    if (!effectiveService || !title.trim()) {
      toast.error('Pick a service and describe what is broken');
      return;
    }
    setSubmitting(true);
    try {
      const res = await signalApi.declare({
        service: effectiveService,
        severity,
        title: title.trim(),
        reporter: REPORTER,
        channel: 'ui',
      });
      const incident = res?.incident || res;
      toast.success(`Incident declared on ${effectiveService}`);
      setTitle('');
      onOpenChange?.(false);
      onDeclared?.(incident);
    } catch (err) {
      toast.error(err.message || 'Failed to declare incident');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-primary" />
            Declare an incident
          </DialogTitle>
          <DialogDescription>
            Same engine path as /signal in Slack, @Signal in Teams, and Jira adoption. If an
            incident is already open on that service your report attaches to it — no second ticket.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_120px]">
            <div className="space-y-1.5">
              <Label htmlFor="declare-service">Service</Label>
              <Select
                value={effectiveService}
                onValueChange={setService}
                disabled={!services.length}
              >
                <SelectTrigger id="declare-service">
                  <SelectValue placeholder={services.length ? 'Select service' : 'No services'} />
                </SelectTrigger>
                <SelectContent>
                  {services.map((svc) => (
                    <SelectItem key={svc} value={svc}>
                      {svc}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="declare-severity">Severity</Label>
              <Select value={severity} onValueChange={setSeverity}>
                <SelectTrigger id="declare-severity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SEVERITIES.map((sev) => (
                    <SelectItem key={sev} value={sev}>
                      {sev}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="declare-title">What is broken?</Label>
            <Input
              id="declare-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="checkout errors after the 14:00 deploy"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !submitting) submit();
              }}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange?.(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={submitting}>
            <Siren className="h-4 w-4" />
            {submitting ? 'Declaring…' : 'Declare'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
