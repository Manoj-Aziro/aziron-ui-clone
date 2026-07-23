import { createContext, useContext } from 'react';

export const SignalReferenceContext = createContext({
  incident: null,
  claimVerdict: 'unverified',
});

const safeAnchorPart = (value) =>
  String(value || '')
    .trim()
    .replace(/[^A-Za-z0-9_.:-]+/g, '-');

export const evidenceAnchorId = (id) => `signal-evidence-${safeAnchorPart(id)}`;
export const eventAnchorId = (id) => `signal-event-${safeAnchorPart(id)}`;

const eventID = (event) => event?.id || event?.event_id;

export function resolveSignalReference(incident, reference) {
  const ref = String(reference || '').trim();
  if (!ref) return { reference: ref, resolved: false, kind: 'unknown' };

  const explicitEvidence = ref.startsWith('evidence:');
  const explicitEvent = ref.startsWith('event:');
  const rawID = explicitEvidence || explicitEvent ? ref.slice(ref.indexOf(':') + 1) : ref;
  const evidence = (Array.isArray(incident?.evidence) ? incident.evidence : []).find(
    (item) => String(item?.id || '') === rawID
  );
  if (evidence && !explicitEvent) {
    return {
      reference: ref,
      resolved: true,
      kind: 'evidence',
      record: evidence,
      href: `#${evidenceAnchorId(rawID)}`,
    };
  }

  const event = (Array.isArray(incident?.events) ? incident.events : []).find(
    (item) => String(eventID(item) || '') === rawID
  );
  if (event && !explicitEvidence) {
    return {
      reference: ref,
      resolved: true,
      kind: 'event',
      record: event,
      href: `#${eventAnchorId(rawID)}`,
    };
  }
  return {
    reference: ref,
    resolved: false,
    kind: explicitEvidence ? 'evidence' : explicitEvent ? 'event' : 'unknown',
  };
}

export function referencesResolve(incident, references, { requireAny = false } = {}) {
  const refs = Array.isArray(references) ? references.filter(Boolean) : [];
  if (requireAny && refs.length === 0) return false;
  return refs.every((reference) => resolveSignalReference(incident, reference).resolved);
}

export function deriveIncidentClaimVerdict(incident, responsePlan) {
  const assessment = responsePlan?.diagnostic_assessment;
  if (!assessment || typeof assessment !== 'object') return 'unverified';
  const status = String(assessment.status || '').toLowerCase();
  if (status === 'contradicted' || Number(assessment.contradicting_checks) > 0) {
    return 'contradicted';
  }
  if (status !== 'supported') return status === 'candidate' ? 'candidate' : 'unverified';

  const checks = Array.isArray(assessment.checks) ? assessment.checks : [];
  const required = Number(assessment.required_checks) || 0;
  const missing = Array.isArray(assessment.missing_evidence)
    ? assessment.missing_evidence.filter(Boolean)
    : [];
  const contradictingRefs = Array.isArray(assessment.contradicting_evidence_refs)
    ? assessment.contradicting_evidence_refs.filter(Boolean)
    : [];
  const supportingRefs = Array.isArray(assessment.supporting_evidence_refs)
    ? assessment.supporting_evidence_refs.filter(Boolean)
    : [];
  const checksSupported =
    required > 0 &&
    checks.length >= required &&
    checks.every((check) => {
      const refs = Array.isArray(check?.supporting_evidence_refs)
        ? check.supporting_evidence_refs.filter(Boolean)
        : [];
      return (
        String(check?.status || '').toLowerCase() === 'evaluated' &&
        String(check?.classification || '').toLowerCase() === 'supporting' &&
        referencesResolve(incident, refs, { requireAny: true }) &&
        !(Array.isArray(check?.missing_evidence) && check.missing_evidence.filter(Boolean).length)
      );
    });
  return checksSupported &&
    !missing.length &&
    !contradictingRefs.length &&
    referencesResolve(incident, supportingRefs, { requireAny: true })
    ? 'supported'
    : 'candidate';
}

export function useSignalReferenceIncident() {
  return useContext(SignalReferenceContext).incident;
}

export function useSignalClaimVerdict() {
  return useContext(SignalReferenceContext).claimVerdict;
}
