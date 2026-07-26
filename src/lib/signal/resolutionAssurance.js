const ASSESSMENT_STATUSES = new Set([
  'pending',
  'verified',
  'contradicted',
  'inconclusive',
  'expired',
]);

const GATE_STATUS_MAP = {
  ready: 'ready',
  blocked: 'blocked',
  closed_verified: 'verified',
  closed_override: 'overridden',
  closed_without_recovery_proof: 'unverified',
};

const REOPENABLE_STATUSES = new Set([
  'contradicted',
  'inconclusive',
  'expired',
  'overridden',
  'unverified',
  'unknown',
]);

export const resolutionAssuranceCopy = {
  pending: {
    label: 'Recovery verification pending',
    tone: 'warning',
  },
  verified: {
    label: 'Recovery verified',
    tone: 'success',
  },
  contradicted: {
    label: 'Recovery contradicted',
    tone: 'danger',
  },
  inconclusive: {
    label: 'Recovery inconclusive',
    tone: 'warning',
  },
  expired: {
    label: 'Recovery assurance expired',
    tone: 'warning',
  },
  overridden: {
    label: 'Closed by audited override',
    tone: 'warning',
  },
  unverified: {
    label: 'Recovery not verified',
    tone: 'warning',
  },
  blocked: {
    label: 'Resolution blocked',
    tone: 'warning',
  },
  ready: {
    label: 'Recovery checks ready',
    tone: 'success',
  },
  unknown: {
    label: 'Recovery verification unknown',
    tone: 'warning',
  },
};

const array = (value) => (Array.isArray(value) ? value : []);

const isExpired = (value, now) => {
  if (!value) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp <= now;
};

// This is a fail-closed UI projection. It never infers recovery from the
// incident workflow state, an RCA confidence score, or an unknown backend
// status. A positive assurance requires both a recognized verified assessment
// and at least one stored supporting evidence reference.
export function buildResolutionAssurance(
  incident = {},
  responsePlan = null,
  resolutionGate = null,
  now = Date.now()
) {
  const assessment = responsePlan?.resolution_assessment;

  if (assessment) {
    const reportedStatus = String(assessment.status || '').toLowerCase();
    const supportingEvidenceRefs = array(assessment.supporting_evidence_refs);
    let status = ASSESSMENT_STATUSES.has(reportedStatus) ? reportedStatus : 'unknown';

    if (status === 'verified' && isExpired(assessment.valid_until, now)) status = 'expired';
    if (status === 'verified' && supportingEvidenceRefs.length === 0) status = 'inconclusive';

    return {
      ...resolutionAssuranceCopy[status],
      status,
      reportedStatus: reportedStatus || 'unknown',
      source: 'resolution_assessment',
      summary: assessment.summary || 'No recovery assurance summary was recorded.',
      recommendation: assessment.recommendation || '',
      supportingEvidenceRefs,
      contradictingEvidenceRefs: array(assessment.contradicting_evidence_refs),
      missingEvidence: array(assessment.missing_evidence),
      assessment,
    };
  }

  const gate = resolutionGate || responsePlan?.resolution_gate;
  const gateStatus = String(gate?.status || '').toLowerCase();
  let status = GATE_STATUS_MAP[gateStatus] || 'unknown';
  const closureEvidenceRefs = array(gate?.closure?.evidence_refs);

  // Compatibility gates may pre-date the post-closure assessment. They remain
  // useful, but a green legacy gate still needs a concrete recovery citation.
  if (status === 'verified' && closureEvidenceRefs.length === 0) status = 'inconclusive';
  if (String(incident?.state || '').toUpperCase() === 'RESOLVED' && !gate) status = 'unknown';

  return {
    ...resolutionAssuranceCopy[status],
    status,
    reportedStatus: gateStatus || 'unknown',
    source: gate ? 'resolution_gate' : 'none',
    summary:
      gate?.reason ||
      'No current recovery assessment is available; workflow state alone is not proof of recovery.',
    recommendation: status === 'verified' ? 'remain_resolved' : '',
    supportingEvidenceRefs: closureEvidenceRefs,
    contradictingEvidenceRefs: [],
    missingEvidence: [],
    assessment: null,
  };
}

export function canReopenFromAssurance(incident, assurance) {
  return (
    String(incident?.state || '').toUpperCase() === 'RESOLVED' &&
    REOPENABLE_STATUSES.has(assurance?.status)
  );
}
