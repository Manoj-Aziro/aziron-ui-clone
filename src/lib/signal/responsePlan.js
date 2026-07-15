const nonNegativeInteger = (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return Math.trunc(value);
};

export function normalizeEvidenceAssessment(value) {
  const assessment = value && typeof value === 'object' ? value : {};
  const primaryUnbound = nonNegativeInteger(assessment.attribution_unbound_queries);
  const compatibilityUnbound = nonNegativeInteger(assessment.unbound);
  const attributionUnbound = primaryUnbound ?? compatibilityUnbound;

  return {
    ...assessment,
    executed: nonNegativeInteger(assessment.executed) ?? 0,
    corroborating: nonNegativeInteger(assessment.corroborating) ?? 0,
    empty: nonNegativeInteger(assessment.empty) ?? 0,
    unavailable: nonNegativeInteger(assessment.unavailable) ?? 0,
    failed: nonNegativeInteger(assessment.failed) ?? 0,
    // Null deliberately means the backend did not report binding coverage. It
    // must not be rendered as zero because that would imply every query was
    // safely attributed.
    attribution_unbound_queries: attributionUnbound,
    unbound: attributionUnbound,
  };
}

export function normalizeResponsePlan(value) {
  if (!value || typeof value !== 'object') return null;

  return {
    ...value,
    // New backends always serialize this field. Treat an omitted field from an
    // older or partial payload as an ephemeral preview so the UI never labels
    // an unproven object as an audited response-plan revision.
    preview: value.preview === false ? false : true,
    based_on_revision: nonNegativeInteger(value.based_on_revision) ?? 0,
    evidence_assessment: normalizeEvidenceAssessment(value.evidence_assessment),
  };
}

export function responsePlanBaseline(value) {
  const plan = normalizeResponsePlan(value);
  if (!plan) return 0;
  return plan.preview ? plan.based_on_revision : (nonNegativeInteger(plan.revision) ?? 0);
}
