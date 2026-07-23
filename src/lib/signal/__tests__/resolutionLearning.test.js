import { describe, expect, it } from 'vitest';

import {
  buildResolutionOutcomePayload,
  incidentEvidenceOptions,
  normalizeResolutionLearning,
  parseEvidenceRefs,
} from '../resolutionLearning';

describe('resolution learning normalization', () => {
  it('unwraps learning envelopes and keeps recommendation eligibility fail-closed', () => {
    const learning = normalizeResolutionLearning({
      learning: {
        status: 'verified',
        current_outcome: {
          outcome_id: 'OUT-1',
          cause_category: 'capacity',
          root_cause: 'Worker pool was exhausted',
          mitigation: 'Raised the bounded worker limit',
          effectiveness: 'effective',
          verification_status: 'verified',
          eligible_for_recommendation: true,
          evidence_refs: ['EVT-1', 'EVD-1'],
          runbook_id: 'worker-recovery',
          runbook_version: 'v2',
          runbook_step_id: 'raise-limit',
        },
        prior_cases: [
          {
            incident_id: 'INC-OLD-1',
            verification_status: 'verified',
            eligible_for_recommendation: true,
            effectiveness: 'effective',
          },
          {
            incident_id: 'INC-OLD-2',
            effectiveness: 'effective',
          },
        ],
      },
    });

    expect(learning.status).toBe('verified');
    expect(learning.outcome).toMatchObject({
      id: 'OUT-1',
      rootCause: 'Worker pool was exhausted',
      recommendationEligible: true,
      runbook: { id: 'worker-recovery', version: 'v2', stepId: 'raise-limit' },
    });
    expect(learning.priorCases[0].recommendationEligible).toBe(true);
    expect(learning.priorCases[1].recommendationEligible).toBe(false);
  });

  it('never promotes a partial or contradicted outcome into a recommendation precedent', () => {
    const partial = normalizeResolutionLearning({
      outcome: {
        verification_status: 'verified',
        eligible_for_recommendation: true,
        effectiveness: 'partially_effective',
      },
    });
    const contradicted = normalizeResolutionLearning({
      outcome: {
        verified: true,
        verification_status: 'contradicted',
        eligible_for_recommendation: true,
        effectiveness: 'effective',
      },
    });

    expect(partial.outcome.recommendationEligible).toBe(false);
    expect(contradicted.outcome.verified).toBe(false);
    expect(contradicted.outcome.recommendationEligible).toBe(false);
  });

  it('respects an explicit no-gap status instead of inferring missing knowledge', () => {
    const learning = normalizeResolutionLearning(
      { status: 'not_applicable', knowledge_gap: false },
      { id: 'INC-1', state: 'RESOLVED' }
    );
    expect(learning.knowledgeGap).toBe(false);
    expect(learning.knowledgeGapExplicit).toBe(true);
  });

  it('derives the resolved gap without inventing an outcome', () => {
    const learning = normalizeResolutionLearning({}, { id: 'INC-1', state: 'RESOLVED' });
    expect(learning.knowledgeGap).toBe(true);
    expect(learning.outcome).toBeNull();
    expect(learning.questions.length).toBeGreaterThanOrEqual(5);
  });

  it('builds only the allowlisted operator payload and published runbook identity', () => {
    expect(
      buildResolutionOutcomePayload({
        cause_category: 'capacity',
        root_cause: '  queue exhausted  ',
        mitigation: '  raised limit  ',
        effectiveness: 'effective',
        evidence_refs: ['EVT-1', 'EVT-1', 'bad ref', 'EVD:2'],
        runbook: { id: 'queue-recovery', version: 'v3', step_id: 'scale-workers' },
        actor: 'forged',
        tenant_id: 'other-tenant',
        verification_status: 'verified',
      })
    ).toEqual({
      cause_category: 'capacity',
      root_cause: 'queue exhausted',
      mitigation: 'raised limit',
      effectiveness: 'effective',
      evidence_refs: ['EVT-1', 'EVD:2'],
      runbook_id: 'queue-recovery',
      runbook_version: 'v3',
      runbook_step_id: 'scale-workers',
    });
  });

  it('parses safe unique references and exposes selectable incident IDs only', () => {
    expect(parseEvidenceRefs('EVT-1, EVD/2\nEVT-1, bad ref')).toEqual(['EVT-1', 'EVD/2']);
    expect(
      incidentEvidenceOptions({
        events: [{ id: 'EVT-1' }, { event_id: 'EVT-2' }, { id: 'bad ref' }],
        evidence: [{ id: 'EVD-1' }, { evidence_id: 'EVT-1' }],
      })
    ).toEqual([
      { id: 'EVT-1', kind: 'event' },
      { id: 'EVT-2', kind: 'event' },
      { id: 'EVD-1', kind: 'evidence' },
    ]);
  });
});
