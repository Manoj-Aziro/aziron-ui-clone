import { useState } from 'react';
import { ChevronUp, Cloud, Copy, Dices, Download, KeyRound, Wrench } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { sourceMeta } from '@/components/signal/atoms';
import { signalApi } from '@/services/signalApiService';
import { ago } from '@/lib/signal/format';
import { cn } from '@/lib/utils';

// AwsStackWizard — the prominent AWS onboarding wizard from the prototype
// Integrations view (GET /api/v1/signal/stacks/aws). One CloudFormation deploy
// wires CloudWatch alarms, CloudTrail change calls, and EventBridge (RDS + Health)
// events into Signal. Steps: (1) save a shared X-Signal-Token onto the three
// EventBridge-fed sources, (2) download/copy the ingest + evidence templates and
// deploy CLI, (3) verify live source state, plus the use-case → rule → chain map
// and a checklist. The token is saved via updateIntegration on cloudwatch /
// cloudtrail / eventbridge (EventBridge API destinations can't sign bodies).

const TOKEN_SOURCES = ['cloudwatch', 'cloudtrail', 'eventbridge'];

function randToken() {
  const bytes = new Uint8Array(24);
  (window.crypto || {}).getRandomValues?.(bytes);
  return `sigtok_${Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')}`;
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = `data:text/plain;charset=utf-8,${encodeURIComponent(text || '')}`;
  a.download = name;
  a.click();
}

function copy(text, label) {
  navigator.clipboard?.writeText(text || '');
  toast.success(`${label} copied`);
}

function StatusLight({ on, children }) {
  return (
    <span className={cn('text-[10px] font-bold', on ? 'text-success' : 'text-warning')}>
      ● {children}
    </span>
  );
}

function StepHeading({ children }) {
  return <div className="mb-1.5 text-[11px] font-extrabold text-foreground">{children}</div>;
}

export default function AwsStackWizard({ awsStack, sourceStats, onChanged }) {
  const [open, setOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState('');

  const data = awsStack || {};
  const st = data.stack || {};
  const tokenSet = !!data.token_set;
  const stats = sourceStats || {};

  const saveToken = async () => {
    const v = tokenInput.trim();
    if (!v) {
      setSaveResult('enter or generate a token first');
      return;
    }
    setSaving(true);
    try {
      // Save the same static token onto all three EventBridge-fed sources.
      for (const key of TOKEN_SOURCES) {
        await signalApi.updateIntegration(key, { token: v });
      }
      setSaveResult('✓ saved — pass the same value as the SignalToken stack parameter');
      toast.success('Token saved to cloudwatch · cloudtrail · eventbridge');
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Failed to save token');
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400">
        <Cloud className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-foreground">Connect an AWS stack</div>
        <div className="mt-0.5 text-[10px] font-medium text-muted-foreground">
          one CloudFormation deploy wires alarms, change calls, RDS + Health events into Signal —
          auth, retries and DLQ included
        </div>
      </div>
      <StatusLight on={tokenSet}>token {tokenSet ? 'configured' : 'not set'}</StatusLight>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setOpen((v) => !v)}>
        {open ? <ChevronUp className="h-4 w-4" /> : <Wrench className="h-4 w-4" />}
        {open ? 'Hide onboarding' : 'Open onboarding'}
      </Button>
    </div>
  );

  if (!open) {
    return (
      <section className="overflow-hidden rounded-xl border border-amber-200 bg-card dark:border-amber-500/30">
        {header}
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-amber-200 bg-card dark:border-amber-500/30">
      <div className="border-b border-border">{header}</div>
      <div className="space-y-5 p-4">
        {/* 1 · Shared token */}
        <div>
          <StepHeading>
            1 · Shared token (EventBridge API destinations can&rsquo;t sign request bodies — the
            Connection attaches this static header instead)
          </StepHeading>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[300px] flex-1 space-y-1.5">
              <Label htmlFor="aws-token" className="text-[11px] text-muted-foreground">
                X-Signal-Token — saved on cloudwatch · cloudtrail · eventbridge
              </Label>
              <Input
                id="aws-token"
                type={showToken ? 'text' : 'password'}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="sigtok_…"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setTokenInput(randToken());
                setShowToken(true);
              }}
            >
              <Dices className="h-4 w-4" />
              Generate
            </Button>
            <Button size="sm" className="gap-1.5" onClick={saveToken} disabled={saving}>
              <KeyRound className="h-4 w-4" />
              Save to the 3 sources
            </Button>
            {saveResult ? (
              <span className="text-[10.5px] font-bold text-primary">{saveResult}</span>
            ) : null}
          </div>
        </div>

        {/* 2 · Deploy ingest wiring */}
        <div>
          <StepHeading>
            2 · Deploy the ingest wiring (CloudFormation — Connection, 3 API destinations, invoke
            role, SQS DLQ, 4 rules)
          </StepHeading>
          <div className="mb-2 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2"
              onClick={() => download('signal-ingest.yaml', st.ingest_template)}
            >
              <Download className="h-3.5 w-3.5" />
              signal-ingest.yaml
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2"
              onClick={() => copy(st.ingest_template, 'Template')}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy template
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2"
              onClick={() => copy(st.deploy_cli, 'Deploy CLI')}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy deploy CLI
            </Button>
          </div>
          {st.deploy_cli ? (
            <pre className="max-h-[180px] overflow-auto whitespace-pre rounded-lg bg-slate-900 px-3.5 py-3 font-mono text-[10px] leading-relaxed text-slate-200">
              {st.deploy_cli}
            </pre>
          ) : null}
        </div>

        {/* 3 · Evidence read-back role */}
        <div>
          <StepHeading>
            3 · Evidence read-back role (read-only, ExternalId-guarded — what the RCA agent assumes
            for DescribeAlarms / GetMetricData / LookupEvents / DescribeEvents)
          </StepHeading>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2"
              onClick={() => download('signal-evidence-role.yaml', st.evidence_template)}
            >
              <Download className="h-3.5 w-3.5" />
              signal-evidence-role.yaml
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2"
              onClick={() => copy(st.evidence_template, 'Template')}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy template
            </Button>
          </div>
        </div>

        {/* 4 · In-cluster senders */}
        <div>
          <StepHeading>4 · In-cluster senders (not on the bus)</StepHeading>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            EKS Kubernetes events (kubernetes-event-exporter), FluentBit log patterns, and
            in-cluster Prometheus/Grafana post directly to their ingest endpoints with per-source
            HMAC — open <b>Setup &amp; connect</b> on those cards below for the exact manifests.
          </p>
        </div>

        {/* 5 · Verify — live source state */}
        <div>
          <StepHeading>5 · Verify — live source state</StepHeading>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {(data.sources || []).map((x) => {
              const meta = sourceMeta(x.key);
              const s = stats[x.key];
              return (
                <li key={x.key} className="flex items-center gap-3 px-3 py-2.5">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: meta.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-medium text-foreground">{meta.name}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">
                      {x.enabled ? 'enabled' : 'disabled'} ·{' '}
                      {x.has_token ? 'token ✓' : x.has_hmac ? 'HMAC ✓' : 'no credential'}
                      {s
                        ? ` · ${s.count} events, last ${ago(s.last_seen)}`
                        : ' · waiting for first event'}
                    </div>
                  </div>
                  <StatusLight on={!!s}>{s ? 'receiving' : 'not receiving'}</StatusLight>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Use cases */}
        {(st.use_cases || []).length ? (
          <div>
            <StepHeading>
              What this wiring catches (AWS use cases → rule → chain → replayable demo)
            </StepHeading>
            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Use case</TableHead>
                    <TableHead>AWS signal</TableHead>
                    <TableHead>Rule</TableHead>
                    <TableHead>Ingest endpoint</TableHead>
                    <TableHead>Causal chain</TableHead>
                    <TableHead>Demo scenario</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {st.use_cases.map((u, i) => (
                    <TableRow key={`${u.name}-${i}`}>
                      <TableCell className="text-[12px] font-medium text-foreground">
                        {u.name}
                      </TableCell>
                      <TableCell className="text-[10.5px] text-muted-foreground">
                        {u.signal}
                      </TableCell>
                      <TableCell className="font-mono text-[10px] text-foreground">
                        {u.rule}
                      </TableCell>
                      <TableCell className="font-mono text-[10px] text-primary">
                        {(u.endpoint || '').replace(/^https?:\/\/[^/]+/, '')}
                      </TableCell>
                      <TableCell className="text-[10.5px] text-foreground">{u.chain}</TableCell>
                      <TableCell className="font-mono text-[10px] text-muted-foreground">
                        {u.demo}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        ) : null}

        {/* Checklist */}
        {(st.checklist || []).length ? (
          <div>
            <StepHeading>Checklist</StepHeading>
            <div className="space-y-2">
              {st.checklist.map((c) => (
                <div key={c.step} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/15 font-mono text-[11px] font-bold text-primary">
                    {c.step}
                  </span>
                  <span className="text-[12px] leading-snug text-foreground">
                    <b>{c.title}</b> — <span className="text-muted-foreground">{c.detail}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Notes */}
        {(st.notes || []).length ? (
          <div className="space-y-1 border-t border-dashed border-border pt-3">
            {st.notes.map((n, i) => (
              <div key={i} className="text-[10.5px] leading-relaxed text-muted-foreground">
                · {n}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
