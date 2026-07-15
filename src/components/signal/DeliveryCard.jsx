import { useState } from 'react';
import { Save, Ticket } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signalApi } from '@/services/signalApiService';

// DeliveryCard — the Jira & Slack delivery routing from the prototype Integrations
// view. Edits the destinations used by ticket rendering and the agent's notify step
// on the next incident (PUT /api/v1/signal/delivery). Simulated-mode today; live
// delivery is the M4 swap.

export default function DeliveryCard({ delivery, onSaved, readOnly = false }) {
  const jira = delivery?.jira_project || '';
  const slack = delivery?.slack_channel || '';
  const mode = delivery?.mode || delivery?.jira_mode || 'unknown';
  const [jiraProject, setJiraProject] = useState(jira);
  const [slackChannel, setSlackChannel] = useState(slack);
  const [saving, setSaving] = useState(false);
  // Re-seed the inputs when the polled delivery config changes, adjusting state
  // during render (React "storing information from previous renders") instead of
  // a sync-prop-to-state effect that would flash the stale value.
  const [seed, setSeed] = useState({ jira, slack });
  if (seed.jira !== jira || seed.slack !== slack) {
    setSeed({ jira, slack });
    setJiraProject(jira);
    setSlackChannel(slack);
  }

  const save = async () => {
    setSaving(true);
    try {
      await signalApi.putDelivery({ jira_project: jiraProject, slack_channel: slackChannel });
      toast.success('Delivery routing applied');
      onSaved?.();
    } catch (err) {
      toast.error(err.message || 'Failed to save delivery routing');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
        <Ticket className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">Delivery — Jira &amp; Slack</h2>
        <span className="ml-auto text-[10px] text-muted-foreground">
          {mode} mode · {delivery?.durable_outbox ? 'durable outbox' : 'outbox unavailable'}
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[150px] flex-1 space-y-1.5">
          <Label htmlFor="dlv-jira" className="text-[11px] text-muted-foreground">
            Jira project
          </Label>
          <Input
            id="dlv-jira"
            value={jiraProject}
            onChange={(e) => setJiraProject(e.target.value)}
            placeholder="SIG"
            readOnly={readOnly}
          />
        </div>
        <div className="min-w-[190px] flex-1 space-y-1.5">
          <Label htmlFor="dlv-slack" className="text-[11px] text-muted-foreground">
            Slack channel
          </Label>
          <Input
            id="dlv-slack"
            value={slackChannel}
            onChange={(e) => setSlackChannel(e.target.value)}
            placeholder="#incidents"
            readOnly={readOnly}
          />
        </div>
        {!readOnly ? (
          <Button className="gap-1.5" onClick={save} disabled={saving}>
            <Save className="h-4 w-4" />
            Apply
          </Button>
        ) : null}
        <p className="w-full text-[10.5px] text-muted-foreground">
          {readOnly
            ? 'Viewer and responder access can inspect delivery health; an admin changes routing.'
            : 'Used by the incident delivery outbox for one Jira issue and Slack thread per incident.'}
        </p>
      </div>
    </section>
  );
}
