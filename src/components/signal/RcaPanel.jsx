import { Fingerprint, Wrench, CheckCircle2 } from 'lucide-react';

import { cn } from '@/lib/utils';
import { hhmmss } from '@/lib/signal/format';

// ConfidenceRing — the RCA confidence donut. Full circumference is 2πr with r=31
// ≈ 194.8 (matching the prototype's dasharray math). Amber while the RCA is
// pending investigation, green once synthesized.
function ConfidenceRing({ confidence, pending }) {
  const conf = Math.max(0, Math.min(100, Number(confidence) || 0));
  const circumference = 194.8;
  const dash = (conf / 100) * circumference;
  return (
    <div className="relative h-[74px] w-[74px] shrink-0">
      <svg viewBox="0 0 74 74" className="h-full w-full -rotate-90">
        <circle cx="37" cy="37" r="31" fill="none" className="stroke-muted" strokeWidth="7" />
        <circle
          cx="37"
          cy="37"
          r="31"
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          className={cn(
            'transition-[stroke-dasharray] duration-700 ease-out',
            pending ? 'stroke-amber-500' : 'stroke-emerald-600'
          )}
          strokeDasharray={`${dash} ${circumference}`}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-mono text-sm font-bold text-foreground">{conf}%</div>
          <div className="text-[8px] uppercase tracking-wide text-muted-foreground">confidence</div>
        </div>
      </div>
    </div>
  );
}

// RcaPanel — the root-cause box: model line, root-cause statement, change-anchor
// note, confidence ring, evidence, and numbered remediation with blast radius.
export default function RcaPanel({ incident }) {
  const rca = incident?.rca || {};
  const anchor = incident?.change_anchor;
  const evidence = rca.evidence || [];
  const remediation = rca.remediation || [];
  const impacted = rca.impacted_services || [];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-primary/25 bg-gradient-to-b from-primary/5 to-transparent p-4">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center gap-2">
              <span className="rounded border border-red-200 bg-red-50 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
                Root cause
              </span>
              <span className="text-[10px] font-semibold text-muted-foreground">
                engine: {rca.model || '—'} · LLM provider pluggable
                {rca.pending ? ' · PENDING INVESTIGATION' : ''}
              </span>
            </div>
            <h3 className="text-sm font-bold leading-snug text-foreground">
              {rca.root_cause || 'analyzing…'}
            </h3>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              {anchor ? (
                <>
                  Change anchor: <b className="text-foreground">{anchor.ref}</b> ({anchor.kind} on{' '}
                  {anchor.service} at {hhmmss(anchor.at)}) · chain:{' '}
                  <b className="text-foreground">{incident.chain_name || '—'}</b>
                </>
              ) : (
                <>
                  No change anchor in lookback window — organic/infra cause. Chain:{' '}
                  <b className="text-foreground">{incident.chain_name || '—'}</b>
                </>
              )}
            </p>
          </div>
          <ConfidenceRing confidence={rca.confidence} pending={rca.pending} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Fingerprint className="h-4 w-4 text-primary" />
            Evidence
          </div>
          {evidence.length ? (
            <div className="space-y-1.5">
              {evidence.map((item, i) => (
                <div key={i} className="flex gap-2 text-[12px] text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-muted-foreground">No evidence yet.</div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Wrench className="h-4 w-4 text-primary" />
              Remediation
            </span>
            {rca.estimated_resolution ? (
              <span className="text-[10px] text-muted-foreground">{rca.estimated_resolution}</span>
            ) : null}
          </div>
          {remediation.length ? (
            <div className="space-y-1.5">
              {remediation.map((step, i) => (
                <div key={i} className="flex gap-2 text-[12px] text-foreground">
                  <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary/10 font-mono text-[9px] font-bold text-primary">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-muted-foreground">No remediation steps yet.</div>
          )}
          {impacted.length ? (
            <div className="mt-3 text-[10.5px] text-muted-foreground">
              Blast radius:{' '}
              {impacted.map((svc, i) => (
                <span key={svc}>
                  {i > 0 ? ' · ' : ''}
                  <span className="font-mono text-foreground">{svc}</span>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
