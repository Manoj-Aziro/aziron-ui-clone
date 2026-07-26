// RunbookAuthoring — the workstation Runbooks tab (P5.5). An admin authors a
// markdown runbook, PREVIEWS it (the deterministic compiler shows exactly which
// sections became typed executable steps and which degraded to reference
// prose), then PUBLISHES it as an immutable version attached to the workstation.
// The compiler is the safety keystone: a mutating step that omits its policy
// never compiles — the preview makes that visible before publish.
import PropTypes from 'prop-types';
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, Upload } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { signalApi } from '@/services/signalApiService';

const micro = 'text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';
const mono = 'font-mono';

const STARTER = `---
id: my-service-oom
version: 1
services: [my-service]
verifier_ids: []
---

## Restart the deployment
kind: remediation
mode: approval_required
policy: approval_required
operator_level: L2
action: restart
mutating: true
target: deploy/my-service

Rolling restart to clear leaked connections.
`;

export default function RunbookAuthoring({ workstationId, runbooks = [], onPublished }) {
  const [markdown, setMarkdown] = useState(STARTER);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  const doPreview = async () => {
    setBusy(true);
    try {
      const result = await signalApi.compileRunbook(
        markdown,
        'workstation',
        `workstation:${workstationId}`
      );
      setPreview(result);
    } catch (err) {
      setPreview({ compiled: false, error: err.response?.data?.error || err.message });
    } finally {
      setBusy(false);
    }
  };

  const doPublish = async () => {
    setBusy(true);
    try {
      const result = await signalApi.publishWorkstationRunbook(workstationId, markdown);
      toast.success(`Runbook published — version ${result.version}`);
      onPublished?.(result.workstation);
      setPreview(null);
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Publish failed';
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const canPublish = preview?.compiled && (preview.steps?.length || 0) > 0;

  return (
    <div className="grid gap-3">
      <div>
        <div className={micro}>author a runbook (markdown)</div>
        <Textarea
          value={markdown}
          onChange={(e) => {
            setMarkdown(e.target.value);
            setPreview(null);
          }}
          rows={14}
          className={cn(mono, 'mt-1 text-[12px]')}
          spellCheck={false}
        />
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={doPreview}>
          <FileText className="mr-1.5 h-3.5 w-3.5" />
          Preview
        </Button>
        <Button
          size="sm"
          disabled={busy || !canPublish}
          onClick={doPublish}
          title={
            !canPublish ? 'Preview a runbook with at least one compiled step first' : undefined
          }
        >
          <Upload className="mr-1.5 h-3.5 w-3.5" />
          Publish
        </Button>
      </div>

      {preview ? (
        preview.compiled ? (
          <div className="rounded-lg border border-border bg-card px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Compiles — {preview.frontmatter?.id} v{preview.frontmatter?.version} ·{' '}
              {preview.steps?.length || 0} executable step
              {(preview.steps?.length || 0) === 1 ? '' : 's'}
            </div>
            {preview.steps?.length ? (
              <ul className="mt-1.5 grid gap-1">
                {preview.steps.map((step) => (
                  <li key={step.id} className="flex flex-wrap items-center gap-2 text-[11.5px]">
                    <span
                      className={cn(mono, 'rounded border border-border px-1.5 py-0.5 text-[9px]')}
                    >
                      {step.operator_level || '—'} · {step.policy || 'advisory'}
                    </span>
                    <b>{step.title}</b>
                    {step.action ? (
                      <span className="text-muted-foreground">→ {step.action}</span>
                    ) : null}
                    {step.mutating ? (
                      <span className="text-amber-600 dark:text-amber-400">mutating</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {preview.reference_only?.length ? (
              <div className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                <span>
                  reference-only (not executable — no typed block, or a mutating step without a
                  declared policy): {preview.reference_only.join(', ')}
                </span>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex items-start gap-1.5 rounded-lg border border-red-400/50 bg-red-500/[0.06] px-3 py-2.5 text-[12px] text-red-700 dark:text-red-400">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Does not compile: {preview.error}
          </div>
        )
      ) : null}

      {runbooks.length ? (
        <div>
          <div className={micro}>published on this workstation</div>
          <ul className="mt-1 grid gap-1">
            {runbooks.map((rb) => (
              <li
                key={`${rb.runbook_id}-${rb.version}`}
                className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1 text-[11.5px]"
              >
                <b>{rb.runbook_id}</b>
                <span className={cn(mono, 'text-[10px] text-muted-foreground')}>v{rb.version}</span>
                <span className="text-muted-foreground">
                  {rb.step_count} step{rb.step_count === 1 ? '' : 's'}
                </span>
                {rb.published_by ? (
                  <span className={cn(micro, 'normal-case tracking-normal')}>
                    by {rb.published_by}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

RunbookAuthoring.propTypes = {
  workstationId: PropTypes.string.isRequired,
  runbooks: PropTypes.array,
  onPublished: PropTypes.func,
};
