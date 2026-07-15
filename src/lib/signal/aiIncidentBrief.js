const COMPLETE_EVIDENCE = new Set(['ok', 'complete', 'completed', 'success', 'succeeded']);
const EMPTY_EVIDENCE = new Set(['empty', 'no_data', 'no-data']);
const DEGRADED_EVIDENCE = new Set([
  'degraded',
  'error',
  'failed',
  'rejected',
  'timeout',
  'unavailable',
]);

const clampConfidence = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, Math.round(parsed)));
};

const remediationSteps = (rca) => {
  if (Array.isArray(rca?.remediation)) return rca.remediation;
  return Array.isArray(rca?.remediation?.steps) ? rca.remediation.steps : [];
};

const evidenceResult = (item) => {
  if (item?.result && typeof item.result === 'object') return item.result;
  if (typeof item?.result !== 'string' || !item.result.trim()) return null;
  try {
    return JSON.parse(item.result);
  } catch {
    return null;
  }
};

// A successful provider call is not automatically supporting evidence. Signal
// records the bounded result count returned by every MCP observability tool;
// zero matches means the query executed, but it did not corroborate the RCA.
export const evidenceObservationCount = (item) => {
  const result = evidenceResult(item);
  const candidates = [
    result?.metadata?.results_count,
    result?.count,
    Array.isArray(result?.series) ? result.series.length : undefined,
    Array.isArray(result?.logs) ? result.logs.length : undefined,
    Array.isArray(result?.traces) ? result.traces.length : undefined,
  ];
  const count = candidates.find(
    (value) =>
      value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value))
  );
  return count === undefined ? null : Number(count);
};

export const effectiveEvidenceStatus = (item) => {
  const status = String(item?.status || 'unknown').toLowerCase();
  if (COMPLETE_EVIDENCE.has(status) && evidenceObservationCount(item) === 0) return 'empty';
  return status;
};

// Build a decision brief exclusively from fields already returned by the
// incident detail endpoint. Keeping this derivation pure makes an absent or
// partially rolled-out AI contract explicit instead of inventing agent work.
export function buildAiIncidentBrief(incident = {}) {
  const rca = incident.rca || {};
  const state = String(incident.state || 'OPEN').toUpperCase();
  const evidence = Array.isArray(incident.evidence) ? incident.evidence : [];
  const steps = remediationSteps(rca);
  const confidence = clampConfidence(rca.confidence);
  const executedEvidence = evidence.filter((item) =>
    COMPLETE_EVIDENCE.has(String(item?.status || '').toLowerCase())
  );
  const evidenceSupporting = executedEvidence.filter(
    (item) => evidenceObservationCount(item) > 0
  ).length;
  const evidenceEmpty = evidence.filter((item) => {
    const status = String(item?.status || '').toLowerCase();
    return (
      EMPTY_EVIDENCE.has(status) ||
      (COMPLETE_EVIDENCE.has(status) && evidenceObservationCount(item) === 0)
    );
  }).length;
  const evidenceDegraded = evidence.filter((item) =>
    DEGRADED_EVIDENCE.has(String(item?.status || '').toLowerCase())
  ).length;
  // Legacy RCA strings are useful citations in the detail panel, but they do
  // not prove that a provider query executed. This fallback reports stored
  // facts only; readiness belongs exclusively to the backend response plan.
  const hasEvidence = evidenceSupporting > 0;
  const hasRunbook = Boolean(
    incident.runbook_url || rca.runbook_url || rca.remediation?.runbook_url || steps.length
  );
  const acknowledged = Boolean(incident.acked_by || incident.acked_at);
  const hasOwner = Boolean(incident.owner);
  const hasRcaClaim = Boolean(rca.root_cause);
  const phase = 'Unknown';
  const headline = `Incident state is ${state}; action and resolution readiness are unknown without a current backend response plan.`;
  const nextAction =
    'This fallback reports stored incident fields only. It does not authorize execution, remediation, or resolution.';
  const activeTier = null;
  const decisionGate = 'Blocked · current response plan required';

  const missingInputs = [];
  missingInputs.push('current response plan');
  if (!acknowledged && state !== 'RESOLVED') missingInputs.push('acknowledgement');
  if (!hasOwner && state !== 'RESOLVED') missingInputs.push('owner');
  if (!hasEvidence) missingInputs.push('non-empty provider results');
  if (!hasRcaClaim) missingInputs.push('RCA claim');
  if (!hasRunbook) missingInputs.push('runbook reference');

  return {
    activeTier,
    confidence,
    decisionGate,
    evidenceComplete: executedEvidence.length,
    evidenceDegraded,
    evidenceEmpty,
    evidenceSupporting,
    evidenceTotal: evidence.length,
    headline,
    missingInputs,
    nextAction,
    phase,
    tierGuidance: [
      {
        id: 'L1',
        title: 'Recorded triage fields',
        copy: `${acknowledged ? 'Acknowledgement recorded' : 'No acknowledgement recorded'} · ${
          hasOwner ? `owner ${incident.owner}` : 'no owner recorded'
        }.`,
      },
      {
        id: 'L2',
        title: 'Recorded analysis fields',
        copy: `${hasRcaClaim ? 'RCA claim recorded' : 'No RCA claim recorded'} · reported confidence ${confidence} of 100 · ${evidenceSupporting} non-empty provider result${evidenceSupporting === 1 ? '' : 's'}.`,
      },
      {
        id: 'L3',
        title: 'Recorded recovery fields',
        copy: `Incident state ${state} · runbook reference ${
          hasRunbook ? 'present' : 'not recorded'
        } · recovery readiness unknown.`,
      },
    ],
  };
}
