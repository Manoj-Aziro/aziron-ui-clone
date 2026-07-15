import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpenCheck,
  BrainCircuit,
  CheckCircle2,
  History,
  LoaderCircle,
  NotebookPen,
  ShieldCheck,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  RESOLUTION_CAUSE_CATEGORIES,
  RESOLUTION_EFFECTIVENESS,
  buildResolutionOutcomePayload,
  incidentEvidenceOptions,
  normalizeResolutionLearning,
  parseEvidenceRefs,
} from '@/lib/signal/resolutionLearning';
import { cn } from '@/lib/utils';

const EMPTY_FORM = {
  cause_category: 'unknown',
  root_cause: '',
  mitigation: '',
  effectiveness: 'unknown',
  runbook_id: '',
  runbook_version: '',
  runbook_step_id: '',
  additional_evidence_refs: '',
};

function LearningDegraded({ onRetry, hasSnapshot }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300/60 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span role="status" aria-live="polite" className="min-w-0 flex-1">
        Resolution learning is degraded.{' '}
        {hasSnapshot
          ? 'Showing the last successful knowledge snapshot.'
          : 'Incident and response-plan data remain available.'}
      </span>
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Retry learning
        </Button>
      ) : null}
    </div>
  );
}

function OutcomeSummary({ outcome }) {
  const contradicted = outcome.verificationStatus === 'contradicted';
  const verified = outcome.verified && !contradicted;
  return (
    <article className="rounded-lg border border-border bg-background p-3">
      <div className="flex flex-wrap items-center gap-2">
        {verified ? (
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <NotebookPen className="h-4 w-4 text-violet-600 dark:text-violet-400" />
        )}
        <span className="text-xs font-bold text-foreground">
          {contradicted
            ? 'Contradicted outcome'
            : verified
              ? 'Verified outcome'
              : 'Operator-reported outcome'}
        </span>
        <span
          className={cn(
            'ml-auto rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
            outcome.recommendationEligible
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
          )}
        >
          {outcome.recommendationEligible
            ? 'Eligible for recommendation'
            : 'Not eligible for recommendation'}
        </span>
      </div>
      <dl className="mt-3 grid gap-3 text-xs md:grid-cols-2">
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Root cause · {outcome.causeCategory || 'uncategorized'}
          </dt>
          <dd className="mt-1 whitespace-pre-wrap text-foreground">
            {outcome.rootCause || 'No root cause was recorded.'}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Mitigation · {outcome.effectiveness || 'unknown effectiveness'}
          </dt>
          <dd className="mt-1 whitespace-pre-wrap text-foreground">
            {outcome.mitigation || 'No mitigation was recorded.'}
          </dd>
        </div>
      </dl>
      {outcome.evidenceRefs.length ? (
        <p className="mt-3 font-mono text-[9.5px] text-muted-foreground">
          evidence: {outcome.evidenceRefs.join(', ')}
        </p>
      ) : null}
      {outcome.verificationBasis ? (
        <p className="mt-2 text-[10.5px] text-muted-foreground">
          Verification basis: {outcome.verificationBasis}
        </p>
      ) : null}
      {outcome.runbook ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[10.5px] text-muted-foreground">
          <BookOpenCheck className="h-3.5 w-3.5" />
          <span>{outcome.runbook.id || 'Runbook'}</span>
          {outcome.runbook.version ? <span>· {outcome.runbook.version}</span> : null}
          {outcome.runbook.stepId ? <span>· step {outcome.runbook.stepId}</span> : null}
        </div>
      ) : null}
    </article>
  );
}

function PriorCase({ item }) {
  const verifiedPrecedent = item.recommendationEligible;
  const contextLabel = item.verified ? 'Verified context' : 'Operator-reported context';
  return (
    <article className="rounded-lg border border-border bg-background p-3">
      <div className="flex flex-wrap items-center gap-2">
        {verifiedPrecedent ? (
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <History className="h-4 w-4 text-violet-600 dark:text-violet-400" />
        )}
        <span
          className={cn(
            'rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
            verifiedPrecedent
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'bg-violet-500/10 text-violet-700 dark:text-violet-300'
          )}
        >
          {verifiedPrecedent ? 'Verified precedent' : contextLabel}
        </span>
        <span className="text-[10px] font-semibold text-muted-foreground">
          {verifiedPrecedent ? 'Eligible for recommendation' : 'Not eligible for recommendation'}
        </span>
        {item.similarity !== null ? (
          <span className="ml-auto font-mono text-[9.5px] text-muted-foreground">
            {Math.round(item.similarity * 100)}% similar
          </span>
        ) : null}
      </div>
      <div className="mt-2 text-xs text-foreground">
        {item.incidentId ? (
          <Link
            to={`/signal/incidents/${encodeURIComponent(item.incidentId)}`}
            className="font-semibold text-primary hover:underline"
          >
            {item.incidentId}
          </Link>
        ) : (
          <span className="font-semibold">Prior incident</span>
        )}
        {item.title ? ` · ${item.title}` : ''}
      </div>
      {item.summary || item.outcome?.mitigation ? (
        <p className="mt-1 text-[11px] text-muted-foreground">
          {item.summary || item.outcome.mitigation}
        </p>
      ) : null}
      {item.matchReasons.length ? (
        <p className="mt-1 text-[10px] text-muted-foreground">
          Matched on: {item.matchReasons.join(' · ')}
        </p>
      ) : null}
    </article>
  );
}

function ResolutionOutcomeDialog({ incident, open, onOpenChange, onRecord, pending }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedRefs, setSelectedRefs] = useState([]);
  const [validationError, setValidationError] = useState('');
  const options = useMemo(() => incidentEvidenceOptions(incident), [incident]);
  const evidenceInvalid = validationError.startsWith('Evidence references');
  const runbookInvalid = validationError.startsWith('Runbook ID');

  const reset = () => {
    setForm(EMPTY_FORM);
    setSelectedRefs([]);
    setValidationError('');
  };

  const changeOpen = (nextOpen) => {
    onOpenChange(nextOpen);
    if (!nextOpen) reset();
  };

  const update = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setValidationError('');
  };

  const toggleRef = (id, checked) => {
    setSelectedRefs((current) =>
      checked ? [...new Set([...current, id])] : current.filter((item) => item !== id)
    );
  };

  const submit = async (event) => {
    event.preventDefault();
    const rawRefs = form.additional_evidence_refs
      .split(/[\n,]/)
      .map((item) => item.trim())
      .filter(Boolean);
    const parsedRefs = parseEvidenceRefs(rawRefs);
    if (rawRefs.length !== parsedRefs.length) {
      setValidationError(
        'Evidence references may contain only letters, numbers, period, underscore, colon, slash, or hyphen.'
      );
      return;
    }
    const runbookID = form.runbook_id.trim();
    const runbookVersion = form.runbook_version.trim();
    const runbookStepID = form.runbook_step_id.trim();
    if (Boolean(runbookID) !== Boolean(runbookVersion) || (runbookStepID && !runbookID)) {
      setValidationError(
        'Runbook ID and version are required together. Step ID is optional after a runbook is identified.'
      );
      return;
    }
    const payload = buildResolutionOutcomePayload({
      cause_category: form.cause_category,
      root_cause: form.root_cause,
      mitigation: form.mitigation,
      effectiveness: form.effectiveness,
      evidence_refs: [...selectedRefs, ...parsedRefs],
      runbook: {
        id: form.runbook_id,
        version: form.runbook_version,
        step_id: form.runbook_step_id,
      },
    });
    const result = await onRecord?.(payload);
    if (result?.ok) changeOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-w-3xl" bodyClassName="min-h-0 overflow-y-auto">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Record resolution outcome · {incident?.id}</DialogTitle>
            <DialogDescription>
              Capture what the operator learned. This records reusable knowledge; it does not reopen
              or resolve the incident and never executes infrastructure changes.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="signal-resolution-cause-category"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Cause category
              </label>
              <select
                id="signal-resolution-cause-category"
                value={form.cause_category}
                onChange={update('cause_category')}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {RESOLUTION_CAUSE_CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="signal-resolution-effectiveness"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Mitigation effectiveness
              </label>
              <select
                id="signal-resolution-effectiveness"
                value={form.effectiveness}
                onChange={update('effectiveness')}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {RESOLUTION_EFFECTIVENESS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label
                htmlFor="signal-resolution-root-cause"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Confirmed root cause
              </label>
              <Textarea
                id="signal-resolution-root-cause"
                value={form.root_cause}
                onChange={update('root_cause')}
                required
                maxLength={2000}
                className="min-h-20"
                placeholder="Describe the confirmed causal mechanism, not only the alert symptom"
              />
            </div>
            <div className="md:col-span-2">
              <label
                htmlFor="signal-resolution-mitigation"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Mitigation performed
              </label>
              <Textarea
                id="signal-resolution-mitigation"
                value={form.mitigation}
                onChange={update('mitigation')}
                required
                maxLength={2000}
                className="min-h-20"
                placeholder="Describe the operator action and the observed result"
              />
            </div>
          </div>

          <fieldset className="mt-4 rounded-lg border border-border p-3">
            <legend className="px-1 text-xs font-semibold text-foreground">
              Supporting incident records
            </legend>
            {options.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {options.map((option, index) => {
                  const controlId = `signal-resolution-evidence-${index}`;
                  return (
                    <div key={option.id} className="flex min-w-0 items-start gap-2">
                      <Checkbox
                        id={controlId}
                        checked={selectedRefs.includes(option.id)}
                        onCheckedChange={(checked) => toggleRef(option.id, checked === true)}
                      />
                      <label
                        htmlFor={controlId}
                        className="min-w-0 cursor-pointer text-[11px] text-foreground"
                      >
                        <span className="mr-1 text-[9px] uppercase text-muted-foreground">
                          {option.kind}
                        </span>
                        <span className="break-all font-mono">{option.id}</span>
                      </label>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                No selectable event or evidence IDs were returned with this incident.
              </p>
            )}
            <label
              htmlFor="signal-resolution-extra-evidence"
              className="mt-3 block text-xs font-medium text-foreground"
            >
              Additional evidence references
            </label>
            <Input
              id="signal-resolution-extra-evidence"
              value={form.additional_evidence_refs}
              onChange={update('additional_evidence_refs')}
              aria-describedby={
                evidenceInvalid
                  ? 'signal-resolution-evidence-help signal-resolution-form-error'
                  : 'signal-resolution-evidence-help'
              }
              aria-invalid={evidenceInvalid}
              placeholder="EVT-123, EVD-456"
              className="mt-1"
            />
            <p
              id="signal-resolution-evidence-help"
              className="mt-1 text-[10px] text-muted-foreground"
            >
              Comma- or line-separated IDs only. Invalid references are rejected, not submitted.
            </p>
          </fieldset>

          <fieldset className="mt-4 rounded-lg border border-border p-3">
            <legend className="px-1 text-xs font-semibold text-foreground">
              Optional runbook metadata
            </legend>
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <label
                  htmlFor="signal-resolution-runbook-id"
                  className="mb-1 block text-[11px] font-medium text-foreground"
                >
                  Runbook ID
                </label>
                <Input
                  id="signal-resolution-runbook-id"
                  value={form.runbook_id}
                  onChange={update('runbook_id')}
                  maxLength={128}
                  aria-invalid={runbookInvalid}
                  aria-describedby={runbookInvalid ? 'signal-resolution-form-error' : undefined}
                  placeholder="orders-api-recovery"
                />
              </div>
              <div>
                <label
                  htmlFor="signal-resolution-runbook-version"
                  className="mb-1 block text-[11px] font-medium text-foreground"
                >
                  Version
                </label>
                <Input
                  id="signal-resolution-runbook-version"
                  value={form.runbook_version}
                  onChange={update('runbook_version')}
                  maxLength={128}
                  aria-invalid={runbookInvalid}
                  aria-describedby={runbookInvalid ? 'signal-resolution-form-error' : undefined}
                  placeholder="v2.1"
                />
              </div>
              <div>
                <label
                  htmlFor="signal-resolution-runbook-step-id"
                  className="mb-1 block text-[11px] font-medium text-foreground"
                >
                  Step ID
                </label>
                <Input
                  id="signal-resolution-runbook-step-id"
                  value={form.runbook_step_id}
                  onChange={update('runbook_step_id')}
                  maxLength={128}
                  aria-invalid={runbookInvalid}
                  aria-describedby={runbookInvalid ? 'signal-resolution-form-error' : undefined}
                  placeholder="verify-recovery"
                />
              </div>
            </div>
          </fieldset>

          {validationError ? (
            <p
              id="signal-resolution-form-error"
              role="alert"
              className="mt-3 text-xs font-semibold text-destructive"
            >
              {validationError}
            </p>
          ) : null}

          <DialogFooter className="mt-4 border-t border-border pt-3">
            <Button type="button" variant="outline" onClick={() => changeOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!form.root_cause.trim() || !form.mitigation.trim() || pending}
            >
              {pending ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <NotebookPen className="h-4 w-4" />
              )}
              Record operator outcome
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function ResolutionLearningCard({
  incident,
  learning,
  loading = false,
  error = null,
  canRecord = false,
  onRetry,
  onRecord,
  pending = false,
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const hasSnapshot = Boolean(learning);
  const model = hasSnapshot ? learning : normalizeResolutionLearning({}, incident);
  const resolvedWithoutOutcome =
    String(incident?.state || '').toUpperCase() === 'RESOLVED' &&
    !model.outcome &&
    !model.knowledgeGapExplicit &&
    model.status !== 'not_applicable';
  const missingOutcomeGap =
    hasSnapshot && !model.outcome && (model.knowledgeGap || resolvedWithoutOutcome);
  const outcomeVerificationGap = hasSnapshot && Boolean(model.outcome) && model.knowledgeGap;

  return (
    <section
      aria-labelledby="signal-resolution-learning-title"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
        <BrainCircuit className="h-4 w-4 text-primary" aria-hidden="true" />
        <h2 id="signal-resolution-learning-title" className="text-sm font-semibold text-foreground">
          Resolution learning
        </h2>
        <span className="ml-auto text-[10px] text-muted-foreground">
          knowledge is evidence-gated
        </span>
      </div>
      <div className="space-y-4 p-4">
        {error ? <LearningDegraded onRetry={onRetry} hasSnapshot={hasSnapshot} /> : null}

        {loading && !hasSnapshot ? (
          <div role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading resolution knowledge…
          </div>
        ) : null}

        {!loading && !hasSnapshot && !error ? (
          <p className="text-xs text-muted-foreground">
            No resolution-learning summary is available.
          </p>
        ) : null}

        {missingOutcomeGap ? (
          <div className="rounded-lg border border-amber-300/60 bg-amber-500/10 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-300" />
              <h3 className="text-sm font-bold text-foreground">Resolution knowledge gap</h3>
              {model.closureMode ? (
                <span className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
                  {model.closureMode.replaceAll('_', ' ')}
                </span>
              ) : null}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              The workflow was closed without a structured resolution outcome. Signal will not
              invent the root cause or mitigation; an operator must record what actually happened
              before this incident can teach future recommendations.
            </p>
            <h4 className="mt-3 text-[10px] font-semibold uppercase tracking-wide text-foreground">
              Questions Signal still needs answered
            </h4>
            <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
              {model.questions.map((question) => (
                <li key={question.id} className="flex gap-2">
                  <span aria-hidden="true" className="text-amber-700 dark:text-amber-300">
                    •
                  </span>
                  <span>
                    {question.prompt}
                    {question.required ? (
                      <span className="ml-1 text-[9px] font-bold uppercase text-amber-700 dark:text-amber-300">
                        required
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
            {canRecord ? (
              <Button type="button" size="sm" className="mt-4" onClick={() => setDialogOpen(true)}>
                <NotebookPen className="h-4 w-4" />
                Record resolution outcome
              </Button>
            ) : (
              <p className="mt-3 text-[10.5px] text-muted-foreground">
                Viewer access can inspect the gap; responders and admins can record an outcome.
              </p>
            )}
          </div>
        ) : null}

        {model.outcome ? <OutcomeSummary outcome={model.outcome} /> : null}

        {outcomeVerificationGap ? (
          <div className="rounded-lg border border-amber-300/60 bg-amber-500/10 p-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-300" />
              <h3 className="text-xs font-bold text-foreground">Outcome verification gap</h3>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Signal has an operator-reported outcome, but stored closure evidence has not verified
              it. The report remains useful context and is not eligible to influence remediation
              recommendations.
            </p>
            {model.questions.length ? (
              <ul className="mt-2 space-y-1 text-[10.5px] text-muted-foreground">
                {model.questions.map((question) => (
                  <li key={question.id}>• {question.prompt}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {model.priorCases.length ? (
          <div>
            <h3 className="text-xs font-semibold text-foreground">Prior-case insights</h3>
            <p className="mt-1 text-[10.5px] text-muted-foreground">
              Only explicitly verified and eligible precedents may influence a recommendation.
              Operator reports remain visible as context.
            </p>
            {model.recommendationPolicy ? (
              <p className="mt-1 font-mono text-[9.5px] text-muted-foreground">
                policy: {model.recommendationPolicy}
              </p>
            ) : null}
            <div className="mt-2 grid gap-2 lg:grid-cols-2">
              {model.priorCases.map((item) => (
                <PriorCase key={item.key} item={item} />
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {canRecord ? (
        <ResolutionOutcomeDialog
          incident={incident}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onRecord={onRecord}
          pending={pending}
        />
      ) : null}
    </section>
  );
}
