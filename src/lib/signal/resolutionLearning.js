export const RESOLUTION_CAUSE_CATEGORIES = [
  { value: 'application', label: 'Application defect' },
  { value: 'change', label: 'Deployment or change' },
  { value: 'configuration', label: 'Configuration' },
  { value: 'capacity', label: 'Capacity or saturation' },
  { value: 'dependency', label: 'Dependency failure' },
  { value: 'infrastructure', label: 'Infrastructure' },
  { value: 'data', label: 'Data or state' },
  { value: 'security', label: 'Security' },
  { value: 'process', label: 'Process or human action' },
  { value: 'unknown', label: 'Unknown' },
];

export const RESOLUTION_EFFECTIVENESS = [
  { value: 'effective', label: 'Effective' },
  { value: 'partially_effective', label: 'Partially effective' },
  { value: 'ineffective', label: 'Ineffective' },
  { value: 'unknown', label: 'Not yet known' },
];

export const DEFAULT_RESOLUTION_QUESTIONS = [
  'What was the confirmed root cause?',
  'What mitigation restored or stabilized the service?',
  'Was the mitigation fully effective?',
  'Which event or evidence records support the outcome?',
  'Does a reusable runbook exist for the next responder?',
];

const MAX_EVIDENCE_REFS = 50;
const SAFE_REFERENCE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;

const asObject = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};

const firstArray = (...values) => values.find(Array.isArray) || [];

const lower = (value) =>
  String(value || '')
    .trim()
    .toLowerCase();

const cleanText = (value) => (typeof value === 'string' ? value.trim() : '');

const uniqueStrings = (values, predicate = () => true) => [
  ...new Set(values.map(cleanText).filter((value) => value && predicate(value))),
];

export function parseEvidenceRefs(value) {
  const values = Array.isArray(value) ? value : String(value || '').split(/[\n,]/);
  return uniqueStrings(values, (item) => SAFE_REFERENCE.test(item)).slice(0, MAX_EVIDENCE_REFS);
}

export function incidentEvidenceOptions(incident) {
  const options = [];
  const seen = new Set();
  const add = (value, kind) => {
    const id = cleanText(value);
    if (!id || !SAFE_REFERENCE.test(id) || seen.has(id)) return;
    seen.add(id);
    options.push({ id, kind });
  };

  firstArray(incident?.events).forEach((event) => add(event?.id || event?.event_id, 'event'));
  firstArray(incident?.event_ids).forEach((eventID) => add(eventID, 'event'));
  firstArray(incident?.evidence, incident?.evidence_records).forEach((item) =>
    add(item?.id || item?.evidence_id, 'evidence')
  );
  return options.slice(0, MAX_EVIDENCE_REFS);
}

function normalizeRunbook(value, fallback = {}) {
  const source = { ...asObject(fallback), ...asObject(value) };
  const id = cleanText(source.id || source.runbook_id);
  const version = cleanText(source.version || source.revision);
  const stepId = cleanText(source.step_id || source.runbook_step_id);
  return id || version || stepId ? { id, version, stepId } : null;
}

function normalizeOutcome(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = asObject(value);
  const verificationStatus = lower(
    source.verification_status || source.validation_status || source.status
  );
  // Recommendation eligibility is deliberately fail-closed. An outcome is a
  // verified precedent only when the API explicitly says both that it is
  // verified and eligible. A human report without those claims remains useful
  // context, but cannot silently become an automated remediation precedent.
  const verified =
    verificationStatus !== 'contradicted' &&
    (source.verified === true || verificationStatus === 'verified');
  const explicitlyEligible =
    source.recommendation_eligible === true ||
    source.eligible_for_recommendation === true ||
    lower(source.eligibility) === 'eligible';
  const effectiveness = cleanText(source.effectiveness || source.mitigation_effectiveness);

  return {
    id: cleanText(source.id || source.outcome_id),
    causeCategory: cleanText(source.cause_category || source.category),
    rootCause: cleanText(source.root_cause || source.cause),
    mitigation: cleanText(source.mitigation || source.remediation),
    effectiveness,
    evidenceRefs: parseEvidenceRefs(source.evidence_refs || source.evidence_ids),
    runbook: normalizeRunbook(source.runbook, {
      id: source.runbook_id,
      version: source.runbook_version,
      step_id: source.runbook_step_id,
    }),
    verificationStatus: verificationStatus || 'operator_reported',
    verified,
    recommendationEligible: verified && explicitlyEligible && lower(effectiveness) === 'effective',
    verificationBasis: cleanText(source.verification_basis),
    recordedAt: cleanText(source.recorded_at || source.created_at),
    recordedBy: cleanText(source.recorded_by || source.actor),
  };
}

function normalizePriorCase(value, index) {
  const source = asObject(value);
  const outcome = normalizeOutcome(source.outcome || source.resolution_outcome || source);
  const verificationStatus = lower(
    source.verification_status || source.validation_status || source.precedent_status
  );
  const verified =
    verificationStatus !== 'contradicted' &&
    (source.verified === true ||
      verificationStatus === 'verified' ||
      lower(source.precedent_type || source.kind) === 'verified_precedent' ||
      outcome?.verified === true);
  const explicitlyEligible =
    source.recommendation_eligible === true ||
    source.eligible_for_recommendation === true ||
    lower(source.eligibility) === 'eligible' ||
    outcome?.recommendationEligible === true;
  const effectiveness = lower(source.effectiveness || outcome?.effectiveness);
  const similarity = Number(source.similarity ?? source.score);

  return {
    key: cleanText(source.id || source.incident_id) || `prior-case-${index}`,
    incidentId: cleanText(source.incident_id || source.id),
    title: cleanText(source.title || source.incident_title),
    summary: cleanText(source.summary || source.insight || source.outcome_summary),
    matchReasons: uniqueStrings(firstArray(source.match_reasons, source.reasons)),
    similarity: Number.isFinite(similarity) ? Math.max(0, Math.min(1, similarity)) : null,
    outcome,
    verificationStatus: verificationStatus || outcome?.verificationStatus || 'operator_reported',
    verified,
    recommendationEligible: verified && explicitlyEligible && effectiveness === 'effective',
  };
}

function normalizeQuestion(value, index) {
  if (typeof value === 'string') {
    return { id: `question-${index + 1}`, prompt: cleanText(value), required: false };
  }
  const source = asObject(value);
  return {
    id: cleanText(source.id) || `question-${index + 1}`,
    prompt: cleanText(source.prompt || source.question || source.text),
    required: source.required === true,
  };
}

export function normalizeResolutionLearning(value, incident = null) {
  const envelope = asObject(value);
  const source = asObject(
    envelope.resolution_learning || envelope.learning || envelope.data || envelope
  );
  const outcome = normalizeOutcome(
    source.current_outcome ||
      source.resolution_outcome ||
      source.outcome ||
      envelope.current_outcome ||
      envelope.outcome
  );
  const priorCases = firstArray(
    source.prior_cases,
    source.prior_outcomes,
    source.precedents,
    source.similar_cases,
    source.insights
  ).map(normalizePriorCase);
  const suppliedQuestions = firstArray(
    source.questions,
    source.structured_questions,
    source.missing_questions
  )
    .map(normalizeQuestion)
    .filter((question) => question.prompt);
  const gapValue = source.knowledge_gap ?? source.has_knowledge_gap ?? source.gap;
  const gapIsExplicit = gapValue !== undefined;
  const explicitGap =
    typeof gapValue === 'object' ? asObject(gapValue).status !== 'complete' : gapValue === true;
  const resolved = lower(incident?.state) === 'resolved';

  return {
    incidentId: cleanText(source.incident_id || envelope.incident_id || incident?.id),
    status:
      lower(source.status || envelope.status) || (outcome ? outcome.verificationStatus : 'missing'),
    closureMode: cleanText(source.closure_mode || source.resolution_mode),
    knowledgeGap: gapIsExplicit ? explicitGap : !outcome && resolved,
    knowledgeGapExplicit: gapIsExplicit,
    outcome,
    priorCases,
    recommendationPolicy: cleanText(source.recommendation_policy),
    questions: suppliedQuestions.length
      ? suppliedQuestions
      : DEFAULT_RESOLUTION_QUESTIONS.map(normalizeQuestion),
    updatedAt: cleanText(source.updated_at || source.generated_at || envelope.generated_at),
  };
}

export function buildResolutionOutcomePayload(value) {
  const source = asObject(value);
  const category = lower(source.cause_category);
  const effectiveness = lower(source.effectiveness);
  const allowedCategories = new Set(RESOLUTION_CAUSE_CATEGORIES.map((item) => item.value));
  const allowedEffectiveness = new Set(RESOLUTION_EFFECTIVENESS.map((item) => item.value));
  const runbook = normalizeRunbook(source.runbook, {
    id: source.runbook_id,
    version: source.runbook_version,
    step_id: source.runbook_step_id,
  });

  return {
    cause_category: allowedCategories.has(category) ? category : 'unknown',
    root_cause: cleanText(source.root_cause),
    mitigation: cleanText(source.mitigation),
    effectiveness: allowedEffectiveness.has(effectiveness) ? effectiveness : 'unknown',
    evidence_refs: parseEvidenceRefs(source.evidence_refs),
    ...(runbook?.id ? { runbook_id: runbook.id } : {}),
    ...(runbook?.version ? { runbook_version: runbook.version } : {}),
    ...(runbook?.stepId ? { runbook_step_id: runbook.stepId } : {}),
  };
}
