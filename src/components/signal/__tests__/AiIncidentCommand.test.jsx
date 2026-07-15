import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { buildAiIncidentBrief } from '@/lib/signal/aiIncidentBrief';
import AiIncidentCommand from '../AiIncidentCommand';

const BASE_INCIDENT = {
  id: 'INC-1',
  state: 'OPEN',
  acked_by: 'l1@aziro.com',
  owner: 'orders-oncall',
  runbook_url: 'https://runbooks.example/orders',
  evidence: [
    {
      id: 'metric-1',
      provider: 'prometheus',
      status: 'complete',
      result: { metadata: { results_count: 1 }, series: [{}] },
    },
    {
      id: 'log-1',
      provider: 'loki',
      status: 'ok',
      result: JSON.stringify({ metadata: { results_count: 2 }, logs: [{}, {}] }),
    },
  ],
  rca: {
    confidence: 88,
    pending: false,
    root_cause: 'A connection-pool regression exhausted database capacity.',
    remediation: ['Restore the previous pool limit.'],
  },
};

const EVIDENCE_BOUND_INCIDENT = {
  ...BASE_INCIDENT,
  evidence: [
    ...BASE_INCIDENT.evidence,
    { id: 'pool-saturation', provider: 'prometheus', status: 'ok' },
    { id: 'pool-incident', provider: 'prometheus', status: 'ok' },
    { id: 'pool-baseline', provider: 'prometheus', status: 'ok' },
  ],
  events: [
    { id: 'deploy-42', event_type: 'Deployment', service: 'orders-api' },
    { id: 'evt-orders-1', event_type: 'PoolSaturation', service: 'orders-api' },
    { id: 'evt-orders-2', event_type: 'DatabaseErrors', service: 'orders-api' },
  ],
};

const RESPONSE_PLAN = {
  id: 'INC-1-R002',
  revision: 2,
  preview: false,
  based_on_revision: 0,
  generated_at: '2026-07-15T10:00:00Z',
  planner: 'signal-response-planner/v1',
  evidence_assessment: {
    executed: 3,
    corroborating: 2,
    empty: 1,
    unavailable: 0,
    failed: 0,
    attribution_unbound_queries: 0,
    summary: '3 queries executed; 2 contained observations',
  },
  structured_runbook: true,
  runbook_available: true,
  runbook_url: 'https://runbooks.example/orders',
  runbook_selection: {
    status: 'matched',
    reason: 'normalized alert fields matched failure mode db-pool-exhaustion@2.1.0',
    catalog_version: '2026.07.15',
    runbook_id: 'orders-service-response',
    runbook_version: '3.2.0',
    failure_mode_id: 'db-pool-exhaustion',
    failure_mode_version: '2.1.0',
    matched_event_ids: ['evt-orders-1', 'evt-orders-2'],
  },
  infrastructure_execution: 'disabled',
  hypotheses: [
    {
      id: 'INC-1-H01',
      statement: 'The database pool regressed after deployment.',
      confidence: 82,
      supporting_evidence_refs: ['evidence:pool-saturation'],
      contradicting_evidence_refs: [],
      context_refs: ['event:deploy-42'],
      missing_evidence: ['A post-deploy database connection sample.'],
      verification_steps: ['Compare pool saturation before and after deployment.'],
    },
  ],
  decisions: [
    {
      id: 'INC-1-R002-D01',
      mode: 'observe',
      operator_level: 'L1',
      policy: 'advisory',
      title: 'Verify current impact',
      instruction: 'Confirm the alert is still firing.',
      rationale: 'Observation must precede remediation.',
      source: 'selected_failure_mode',
      selected: true,
      target: 'deployment/orders-api',
      preconditions: ['Confirm the incident resource matches the target.'],
      risk: 'low',
      blast_radius: 'read-only inspection of one deployment',
      timeout: '5m',
      idempotency: 'safe to repeat',
      deep_link: 'https://grafana.example/d/orders-service',
      evidence_refs: ['E-1'],
      verification: 'Attach current service-health evidence.',
      execution_allowed: false,
    },
  ],
  resolution_gate: {
    status: 'blocked',
    can_resolve: false,
    override_allowed: true,
    reason: 'recovery is not corroborated',
    checks: [],
  },
};

const SUPPORTED_DIAGNOSTIC_ASSESSMENT = {
  status: 'supported',
  summary: 'Pool saturation is materially above the healthy baseline.',
  failure_mode_id: 'db-pool-exhaustion',
  failure_mode_version: '2.1.0',
  required_checks: 1,
  supporting_checks: 1,
  contradicting_checks: 0,
  context_checks: 0,
  inconclusive_checks: 0,
  checks: [
    {
      id: 'pool-saturation',
      version: '2.1.0',
      title: 'Compare database pool saturation',
      kind: 'metric',
      classification: 'supporting',
      status: 'evaluated',
      summary: 'Incident utilization exceeds the catalog threshold and healthy baseline.',
      provider: 'prometheus',
      query_type: 'diagnostic_db_pool_saturation',
      incident_query_type: 'diagnostic_db_pool_saturation_incident',
      baseline_query_type: 'diagnostic_db_pool_saturation_baseline',
      template_id: 'orders.db.pool-utilization',
      template_version: '2.1.0',
      comparator: 'gte',
      threshold: 0.2,
      aggregation: 'max',
      value: 0.42,
      baseline_value: 0.08,
      delta: 0.34,
      incident_sample_count: 12,
      baseline_sample_count: 10,
      incident_evidence_ref: 'evidence:pool-incident',
      baseline_evidence_ref: 'evidence:pool-baseline',
      supporting_evidence_refs: ['evidence:pool-incident'],
      contradicting_evidence_refs: [],
      context_refs: ['event:deploy-42'],
      missing_evidence: [],
    },
  ],
  supporting_evidence_refs: ['evidence:pool-incident'],
  contradicting_evidence_refs: [],
  context_refs: ['event:deploy-42'],
  missing_evidence: [],
};

const DECISION_PACK = {
  id: 'INC-1-DP002',
  schema_version: 'signal.incident-decision-pack/v1',
  revision: 2,
  preview: false,
  based_on_revision: 1,
  incident_id: 'INC-1',
  response_plan_id: 'INC-1-R002',
  response_plan_revision: 2,
  generated_at: '2026-07-15T10:02:00Z',
  provider: 'aziron-ai',
  model: 'incident-reasoner',
  model_version: '2026-07-15',
  prompt_version: 'decision-pack-v1',
  shadow: true,
  fallback: false,
  hypotheses: [
    {
      id: 'INC-1-DP-H01',
      statement: 'The AI pack attributes saturation to the deployment configuration.',
      confidence: 78,
      supporting_evidence_refs: ['evidence:bounded-pool-metric'],
      contradicting_evidence_refs: [],
      context_refs: ['event:deploy-42'],
      missing_evidence: ['A database-side connection sample.'],
      verification_steps: ['Compare the configured and observed pool ceilings.'],
    },
  ],
  operator_briefs: [
    {
      level: 'L2',
      objective: 'Validate the AI-ranked failure mode',
      summary: 'Test the leading hypothesis against the bounded evidence window.',
      next_step: 'Compare deployment configuration with pool saturation.',
      evidence_refs: ['evidence:bounded-pool-metric'],
    },
  ],
  candidate_runbook_step_ids: ['orders-db-pool/verify-ceiling'],
};

describe('buildAiIncidentBrief', () => {
  it('gates an unacknowledged incident at L1 without inventing missing activity', () => {
    const brief = buildAiIncidentBrief({ state: 'OPEN', rca: {} });

    expect(brief.phase).toBe('Unknown');
    expect(brief.activeTier).toBeNull();
    expect(brief.decisionGate).toBe('Blocked · current response plan required');
    expect(brief.missingInputs).toEqual([
      'current response plan',
      'acknowledgement',
      'owner',
      'non-empty provider results',
      'RCA claim',
      'runbook reference',
    ]);
  });

  it('escalates degraded evidence to L3 even when an RCA claim exists', () => {
    const brief = buildAiIncidentBrief({
      ...BASE_INCIDENT,
      evidence: [{ provider: 'tempo', status: 'timeout' }],
    });

    expect(brief.phase).toBe('Unknown');
    expect(brief.activeTier).toBeNull();
    expect(brief.evidenceDegraded).toBe(1);
    expect(brief.decisionGate).toBe('Blocked · current response plan required');
  });

  it('does not treat legacy RCA citation strings as executed provider evidence', () => {
    const brief = buildAiIncidentBrief({
      ...BASE_INCIDENT,
      evidence: [],
      rca: { ...BASE_INCIDENT.rca, evidence: ['CPU rose after deploy'] },
    });

    expect(brief.phase).toBe('Unknown');
    expect(brief.decisionGate).toBe('Blocked · current response plan required');
    expect(brief.missingInputs).toContain('non-empty provider results');
  });

  it('does not treat successfully executed empty provider queries as supporting evidence', () => {
    const brief = buildAiIncidentBrief({
      ...BASE_INCIDENT,
      evidence: [
        {
          provider: 'prometheus',
          status: 'ok',
          result: JSON.stringify({ metadata: { results_count: 0 }, series: [] }),
        },
      ],
    });

    expect(brief.phase).toBe('Unknown');
    expect(brief.evidenceComplete).toBe(1);
    expect(brief.evidenceSupporting).toBe(0);
    expect(brief.evidenceEmpty).toBe(1);
    expect(brief.decisionGate).toBe('Blocked · current response plan required');
  });

  it('keeps a high-confidence owned runbook blocked without a current response plan', () => {
    const brief = buildAiIncidentBrief(BASE_INCIDENT);

    expect(brief.phase).toBe('Unknown');
    expect(brief.activeTier).toBeNull();
    expect(brief.decisionGate).toBe('Blocked · current response plan required');
    expect(brief.missingInputs).toEqual(['current response plan']);
    expect(brief.headline).toContain('action and resolution readiness are unknown');
    expect(brief.nextAction).not.toContain('may execute');
    expect(brief.tierGuidance.map((tier) => tier.copy).join(' ')).not.toMatch(
      /execute|approve|follow the approved runbook/i
    );
  });

  it('does not infer recovery readiness from a resolved incident snapshot', () => {
    const brief = buildAiIncidentBrief({ ...BASE_INCIDENT, state: 'RESOLVED' });

    expect(brief.phase).toBe('Unknown');
    expect(brief.activeTier).toBeNull();
    expect(brief.decisionGate).toBe('Blocked · current response plan required');
    expect(brief.headline).toContain('Incident state is RESOLVED');
    expect(brief.headline).toContain('resolution readiness are unknown');
  });

  it('flags a manual resolution that has no supporting recovery evidence', () => {
    const brief = buildAiIncidentBrief({
      ...BASE_INCIDENT,
      state: 'RESOLVED',
      evidence: [
        {
          provider: 'tempo',
          status: 'ok',
          result: { metadata: { results_count: 0 }, traces: [] },
        },
      ],
    });

    expect(brief.phase).toBe('Unknown');
    expect(brief.activeTier).toBeNull();
    expect(brief.decisionGate).toBe('Blocked · current response plan required');
    expect(brief.missingInputs).toContain('non-empty provider results');
  });

  it('accepts a structured remediation object without throwing', () => {
    const brief = buildAiIncidentBrief({
      ...BASE_INCIDENT,
      runbook_url: '',
      rca: {
        ...BASE_INCIDENT.rca,
        remediation: { runbook_url: 'https://runbooks.example/structured', steps: ['Verify'] },
      },
    });

    expect(brief.phase).toBe('Unknown');
    expect(brief.decisionGate).toBe('Blocked · current response plan required');
  });
});

describe('AiIncidentCommand', () => {
  it('renders a blocked fact-only fallback without action or resolution readiness', () => {
    render(<AiIncidentCommand incident={BASE_INCIDENT} />);

    const command = screen.getByRole('region', { name: 'Incident decision support' });
    expect(
      within(command).getByRole('heading', { name: 'Incident decision support' })
    ).toBeInTheDocument();
    expect(
      within(command).getByText('Blocked · current response plan required')
    ).toBeInTheDocument();
    expect(within(command).getByText('2 non-empty · 0 empty · 0 degraded')).toBeInTheDocument();
    expect(within(command).getByText('L1')).toBeInTheDocument();
    expect(within(command).getByText('L2')).toBeInTheDocument();
    expect(within(command).getByText('L3')).toBeInTheDocument();
    expect(
      within(command).getByText(
        'Fallback: stored facts only · action and resolution readiness unknown'
      )
    ).toBeInTheDocument();
    expect(
      within(command).getByText('Current backend response plan required for operator decisions')
    ).toBeInTheDocument();
    expect(
      within(command).queryByText('Human gate · guided execution ready')
    ).not.toBeInTheDocument();
    expect(within(command).queryByText(/L1 may execute/i)).not.toBeInTheDocument();
    expect(within(command).queryByText(/^next$/i)).not.toBeInTheDocument();
  });

  it('prefers the backend response plan and renders evidence-backed decisions', () => {
    render(
      <AiIncidentCommand
        incident={EVIDENCE_BOUND_INCIDENT}
        responsePlan={RESPONSE_PLAN}
        responsePlanHistory={[{ id: 'INC-1-R001' }]}
      />
    );

    const command = screen.getByRole('region', { name: 'Incident decision support' });
    expect(within(command).getByText(/response plan INC-1-R002/i)).toBeInTheDocument();
    expect(
      within(command).getByText('2 corroborating · 0 attribution-unbound · 1 empty')
    ).toBeInTheDocument();
    expect(within(command).getByText('Verify current impact')).toBeInTheDocument();
    expect(
      within(command).getByText('The database pool regressed after deployment.')
    ).toBeInTheDocument();
    expect(within(command).getByText('Evidence-linked hypotheses')).toBeInTheDocument();
    expect(within(command).getByText('unverified')).toBeInTheDocument();
    expect(
      within(command).getByRole('link', { name: 'evidence citation evidence:pool-saturation' })
    ).toHaveAttribute('href', '#signal-evidence-pool-saturation');
    expect(
      within(command).getByRole('link', { name: 'event citation event:deploy-42' })
    ).toHaveAttribute('href', '#signal-event-deploy-42');
    expect(
      within(command).getByText('A post-deploy database connection sample.')
    ).toBeInTheDocument();
    expect(
      within(command).queryByText('Human gate · guided execution ready')
    ).not.toBeInTheDocument();
  });

  it('uses the decision pack as the authoritative AI reasoning projection and exposes history', () => {
    const onRefreshDecisionPack = vi.fn();
    render(
      <AiIncidentCommand
        incident={EVIDENCE_BOUND_INCIDENT}
        responsePlan={RESPONSE_PLAN}
        decisionPack={DECISION_PACK}
        decisionPackHistory={[
          { id: 'INC-1-DP001', revision: 1, generated_at: '2026-07-15T09:59:00Z' },
        ]}
        canRespond
        onRefreshDecisionPack={onRefreshDecisionPack}
      />
    );

    const command = screen.getByRole('region', { name: 'Incident decision support' });
    expect(within(command).getByText(/AI decision pack INC-1-DP002/i)).toBeInTheDocument();
    expect(
      within(command).getByRole('heading', { name: 'AI incident command' })
    ).toBeInTheDocument();
    const pack = within(command).getByRole('region', {
      name: 'Incident reasoning decision pack',
    });
    expect(pack).toHaveTextContent('aziron-ai / incident-reasoner / 2026-07-15');
    expect(pack).toHaveTextContent('Recorded R2');
    expect(within(pack).getByLabelText('Decision pack history')).toHaveTextContent('R1');
    expect(
      within(command).getByText(
        'The AI pack attributes saturation to the deployment configuration.'
      )
    ).toBeInTheDocument();
    expect(
      within(command).queryByText('The database pool regressed after deployment.')
    ).not.toBeInTheDocument();
    expect(within(command).getByText('Validate the AI-ranked failure mode')).toBeInTheDocument();
    expect(within(command).getByText('orders-db-pool/verify-ceiling')).toBeInTheDocument();
    expect(within(command).getByText(/Candidates only/i)).toBeInTheDocument();

    fireEvent.click(within(pack).getByRole('button', { name: 'Record new AI revision' }));
    expect(onRefreshDecisionPack).toHaveBeenCalledOnce();
  });

  it('labels deterministic decision-pack fallback and retains the deterministic response plan', () => {
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={RESPONSE_PLAN}
        decisionPack={{ ...DECISION_PACK, fallback: true, provider: 'signal' }}
      />
    );

    const pack = screen.getByRole('region', { name: 'Incident reasoning decision pack' });
    expect(pack).toHaveTextContent('Server-issued deterministic decision pack');
    expect(pack).toHaveTextContent('deterministic fallback · no model-generated reasoning');
    expect(screen.getByText('Verify current impact')).toBeInTheDocument();
    expect(screen.getByText(/AI pack attributes saturation/i)).toBeInTheDocument();
  });

  it('shows decision-pack reasoning but fails closed when the response plan is unavailable', () => {
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        decisionPack={DECISION_PACK}
        responsePlanError={new Error('plan unavailable')}
      />
    );

    expect(screen.getByText(/AI reasoning is available/i)).toHaveTextContent(
      'action and resolution readiness remain unknown'
    );
    expect(screen.getByText(/AI pack attributes saturation/i)).toBeInTheDocument();
    expect(
      screen.getByText('Fallback: stored facts only · action and resolution readiness unknown')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
  });

  it('keeps deterministic plan reasoning visible when the decision-pack endpoint is unavailable', () => {
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={RESPONSE_PLAN}
        decisionPackError={new Error('not deployed')}
      />
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Reasoning decision pack unavailable; deterministic response-plan reasoning remains visible.'
    );
    expect(screen.getByText('The database pool regressed after deployment.')).toBeInTheDocument();
  });

  it('labels a hypothesis without supporting citations as unverified', () => {
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          hypotheses: [
            {
              id: 'INC-1-H02',
              statement: 'A dependency may be slow.',
              confidence: 91,
              supporting_evidence_refs: [],
              context_refs: ['event:latency-alert'],
              missing_evidence: ['A bounded dependency trace.'],
              verification_steps: [],
            },
          ],
        }}
      />
    );

    expect(screen.getByText('Unverified hypotheses')).toBeInTheDocument();
    const proof = screen.getByRole('region', { name: 'Proof for INC-1-H02' });
    expect(proof).toHaveTextContent('unverified');
    expect(proof).toHaveTextContent('No supporting evidence cited');
    expect(proof).toHaveTextContent('event:latency-alert');
    expect(proof).toHaveTextContent('A bounded dependency trace.');
    expect(screen.getByText('score 91 / 100')).toBeInTheDocument();
  });

  it('shows contradicting evidence without presenting the claim as supported', () => {
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          hypotheses: [
            {
              id: 'INC-1-H03',
              statement: 'The database is unavailable.',
              confidence: 75,
              contradicting_evidence_refs: ['evidence:db-health-ok'],
              missing_evidence: [],
              verification_steps: [],
            },
          ],
        }}
      />
    );

    expect(screen.getByText('Evidence-linked hypotheses')).toBeInTheDocument();
    const proof = screen.getByRole('region', { name: 'Proof for INC-1-H03' });
    expect(proof).toHaveTextContent('contradicted');
    expect(proof).toHaveTextContent('No supporting evidence cited');
    expect(proof).toHaveTextContent('evidence:db-health-ok');
  });

  it('labels a GET derivation as an ephemeral preview and prevents decision review', () => {
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          id: '',
          revision: 0,
          preview: true,
          based_on_revision: 4,
          decisions: [
            {
              ...RESPONSE_PLAN.decisions[0],
              id: 'preview-D01',
            },
          ],
        }}
        canRespond
        onRefresh={vi.fn()}
        onReview={vi.fn()}
      />
    );

    const command = screen.getByRole('region', { name: 'Incident decision support' });
    expect(
      within(command).getByText('Ephemeral backend response-plan preview · not audited')
    ).toBeInTheDocument();
    expect(
      within(command).getByLabelText('Ephemeral preview; based on durable revision 4')
    ).toHaveTextContent('Preview · based on R4');
    expect(within(command).getByText(/Ephemeral preview · based on R4/i)).toBeInTheDocument();
    expect(within(command).queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    expect(within(command).getByRole('button', { name: 'Refresh plan' })).toBeInTheDocument();
    expect(within(command).getByText(/not an audited response-plan revision/i)).toBeInTheDocument();
  });

  it('shows attribution-unbound queries independently and prefers the primary count', () => {
    const { rerender } = render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          evidence_assessment: {
            ...RESPONSE_PLAN.evidence_assessment,
            corroborating: 1,
            empty: 2,
            attribution_unbound_queries: 2,
            unbound: 99,
          },
        }}
      />
    );

    expect(
      screen.getByText('1 corroborating · 2 attribution-unbound · 2 empty')
    ).toBeInTheDocument();

    rerender(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          evidence_assessment: {
            corroborating: 0,
            empty: 1,
            unbound: 3,
          },
        }}
      />
    );

    expect(
      screen.getByText('0 corroborating · 3 attribution-unbound · 1 empty')
    ).toBeInTheDocument();
  });

  it('fails closed when preview and attribution-binding fields are absent', () => {
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          preview: undefined,
          based_on_revision: undefined,
          evidence_assessment: {
            ...RESPONSE_PLAN.evidence_assessment,
            attribution_unbound_queries: undefined,
            unbound: undefined,
          },
        }}
        canRespond
        onRefresh={vi.fn()}
        onReview={vi.fn()}
      />
    );

    expect(screen.getByLabelText('Ephemeral preview; durable baseline unknown')).toHaveTextContent(
      'Preview · baseline unknown'
    );
    expect(
      screen.getByText('2 corroborating · unknown attribution-unbound · 1 empty')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
  });

  it('shows versioned runbook selection and typed decision safety provenance', () => {
    render(
      <AiIncidentCommand
        incident={EVIDENCE_BOUND_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          decisions: [
            { ...RESPONSE_PLAN.decisions[0], evidence_refs: ['event:evt-orders-1'] },
            {
              ...RESPONSE_PLAN.decisions[0],
              id: 'INC-1-R002-D02',
              title: 'Inspect dependency health',
              source: 'service_checklist',
              selected: false,
              operator_level: 'L2',
              policy: 'advisory',
            },
          ],
        }}
      />
    );

    const provenance = screen.getByRole('region', { name: 'Runbook selection provenance' });
    expect(within(provenance).getByText('matched')).toBeInTheDocument();
    expect(within(provenance).getByText('2026.07.15')).toBeInTheDocument();
    expect(within(provenance).getByText('orders-service-response@3.2.0')).toBeInTheDocument();
    expect(within(provenance).getByText('db-pool-exhaustion@2.1.0')).toBeInTheDocument();
    expect(
      within(provenance).getByRole('link', { name: 'event citation event:evt-orders-1' })
    ).toHaveAttribute('href', '#signal-event-evt-orders-1');
    expect(
      within(provenance).getByRole('link', { name: 'event citation event:evt-orders-2' })
    ).toHaveAttribute('href', '#signal-event-evt-orders-2');

    const selectedDecision = screen.getByRole('article', {
      name: 'Response decision Verify current impact',
    });
    expect(within(selectedDecision).getByText('selected failure mode')).toBeInTheDocument();
    expect(within(selectedDecision).getByText('L1')).toBeInTheDocument();
    expect(within(selectedDecision).getByText('advisory')).toBeInTheDocument();
    expect(within(selectedDecision).getByText('deployment/orders-api')).toBeInTheDocument();
    expect(within(selectedDecision).getByText('low')).toBeInTheDocument();
    expect(
      within(selectedDecision).getByText('read-only inspection of one deployment')
    ).toBeInTheDocument();
    expect(within(selectedDecision).getByText('5m')).toBeInTheDocument();
    expect(within(selectedDecision).getByText('safe to repeat')).toBeInTheDocument();
    expect(
      within(selectedDecision).getByText('Confirm the incident resource matches the target.')
    ).toBeInTheDocument();
    expect(
      within(selectedDecision).getByRole('link', { name: 'Open decision target' })
    ).toHaveAttribute('href', 'https://grafana.example/d/orders-service');
    expect(
      within(selectedDecision).getByRole('link', {
        name: 'event citation event:evt-orders-1',
      })
    ).toHaveAttribute('href', '#signal-event-evt-orders-1');

    const checklistDecision = screen.getByRole('article', {
      name: 'Response decision Inspect dependency health',
    });
    expect(within(checklistDecision).getByText('service checklist')).toBeInTheDocument();
    expect(within(checklistDecision).getByText('L2')).toBeInTheDocument();
  });

  it('renders supported catalog claim proof with bounded incident and baseline evidence', () => {
    render(
      <AiIncidentCommand
        incident={EVIDENCE_BOUND_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          diagnostic_assessment: SUPPORTED_DIAGNOSTIC_ASSESSMENT,
        }}
      />
    );

    const proof = screen.getByRole('region', { name: 'Claim proof' });
    expect(within(proof).getByLabelText('Claim status supported')).toHaveClass('text-emerald-700');
    expect(proof).toHaveTextContent('Pool saturation is materially above the healthy baseline.');
    expect(within(proof).getByText('Required').parentElement).toHaveTextContent('1');
    expect(within(proof).getByText('Supporting').parentElement).toHaveTextContent('1');
    expect(proof).toHaveTextContent('db-pool-exhaustion@2.1.0');

    const check = within(proof).getByRole('article', {
      name: 'Diagnostic check pool-saturation',
    });
    expect(within(check).getByLabelText('Check classification supporting')).toHaveClass(
      'text-emerald-700'
    );
    expect(within(check).getByLabelText('Check status evaluated')).toHaveClass('text-emerald-700');
    expect(within(check).getByLabelText('Incident value')).toHaveTextContent('0.42');
    expect(within(check).getByLabelText('Healthy baseline value')).toHaveTextContent('0.08');
    expect(within(check).getByLabelText('Diagnostic delta')).toHaveTextContent('+0.34');
    expect(within(check).getByLabelText('Diagnostic comparator')).toHaveTextContent('gte · 0.2');
    expect(check).toHaveTextContent('12 samples');
    expect(check).toHaveTextContent('10 samples');
    expect(within(check).getByLabelText('Diagnostic template')).toHaveTextContent(
      'orders.db.pool-utilization@2.1.0'
    );
    expect(within(check).getByLabelText('Supporting evidence')).toHaveTextContent(
      'evidence:pool-incident'
    );
    expect(within(check).getByLabelText('Query evidence pair')).toHaveTextContent(
      'evidence:pool-baseline'
    );
    expect(within(check).getByLabelText('Context evidence')).toHaveTextContent('event:deploy-42');
  });

  it('keeps partial support amber when the overall claim is candidate or evidence is missing', () => {
    const candidate = {
      ...SUPPORTED_DIAGNOSTIC_ASSESSMENT,
      status: 'candidate',
      summary: 'One observation supports the claim, but the proof set is incomplete.',
      supporting_evidence_refs: ['evidence:pool-incident'],
      missing_evidence: ['the second required diagnostic check'],
    };
    const { rerender } = render(
      <AiIncidentCommand
        incident={EVIDENCE_BOUND_INCIDENT}
        responsePlan={{ ...RESPONSE_PLAN, diagnostic_assessment: candidate }}
      />
    );

    let proof = screen.getByRole('region', { name: 'Claim proof' });
    expect(within(proof).getByLabelText('Claim status candidate')).toHaveClass('text-amber-700');
    expect(proof.querySelector('[class*="emerald"]')).toBeNull();
    let check = within(proof).getByRole('article', {
      name: 'Diagnostic check pool-saturation',
    });
    expect(within(check).getByLabelText('Check classification supporting')).toHaveClass(
      'text-amber-700'
    );
    expect(within(check).getByLabelText('Check status evaluated')).toHaveClass('text-amber-700');
    expect(
      within(check)
        .getByLabelText('Supporting evidence')
        .querySelector('[data-signal-reference-resolved="true"]')
    ).toHaveClass('text-amber-700');

    rerender(
      <AiIncidentCommand
        incident={EVIDENCE_BOUND_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          diagnostic_assessment: {
            ...SUPPORTED_DIAGNOSTIC_ASSESSMENT,
            missing_evidence: ['a fresh healthy-baseline sample'],
          },
        }}
      />
    );

    proof = screen.getByRole('region', { name: 'Claim proof' });
    expect(within(proof).getByLabelText('Claim status candidate')).toHaveClass('text-amber-700');
    expect(within(proof).queryByLabelText('Claim status supported')).not.toBeInTheDocument();
    expect(proof.querySelector('[class*="emerald"]')).toBeNull();
    check = within(proof).getByRole('article', { name: 'Diagnostic check pool-saturation' });
    expect(within(check).getByLabelText('Check classification supporting')).toHaveClass(
      'text-amber-700'
    );
  });

  it('renders contradicted claim proof in red with the opposing observation', () => {
    const contradicted = {
      ...SUPPORTED_DIAGNOSTIC_ASSESSMENT,
      status: 'contradicted',
      summary: 'The observed pool utilization is below the claimed failure threshold.',
      required_checks: 2,
      supporting_checks: 1,
      contradicting_checks: 1,
      supporting_evidence_refs: ['evidence:partial-support'],
      contradicting_evidence_refs: ['evidence:pool-healthy'],
      checks: [
        {
          ...SUPPORTED_DIAGNOSTIC_ASSESSMENT.checks[0],
          classification: 'contradicting',
          value: 0.05,
          baseline_value: 0.08,
          delta: -0.03,
          supporting_evidence_refs: [],
          contradicting_evidence_refs: ['evidence:pool-healthy'],
        },
        {
          ...SUPPORTED_DIAGNOSTIC_ASSESSMENT.checks[0],
          id: 'pool-partial-support',
          supporting_evidence_refs: ['evidence:partial-support'],
        },
      ],
    };
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{ ...RESPONSE_PLAN, diagnostic_assessment: contradicted }}
      />
    );

    const proof = screen.getByRole('region', { name: 'Claim proof' });
    expect(within(proof).getByLabelText('Claim status contradicted')).toHaveClass('text-red-700');
    const check = within(proof).getByRole('article', {
      name: 'Diagnostic check pool-saturation',
    });
    expect(within(check).getByLabelText('Check classification contradicting')).toHaveClass(
      'text-red-700'
    );
    expect(within(check).getByLabelText('Diagnostic delta')).toHaveTextContent('-0.03');
    expect(within(check).getByLabelText('Contradicting evidence')).toHaveTextContent(
      'evidence:pool-healthy'
    );
    const supportingCheck = within(proof).getByRole('article', {
      name: 'Diagnostic check pool-partial-support',
    });
    expect(within(supportingCheck).getByLabelText('Check classification supporting')).toHaveClass(
      'text-amber-700'
    );
    expect(within(supportingCheck).getByLabelText('Check status evaluated')).toHaveClass(
      'text-amber-700'
    );
    expect(proof.querySelector('[class*="emerald"]')).toBeNull();
  });

  it('keeps inconclusive, empty, stale, unavailable, and unbound checks out of green states', () => {
    const checks = ['empty', 'stale', 'unavailable', 'unbound'].map((status, index) => ({
      ...SUPPORTED_DIAGNOSTIC_ASSESSMENT.checks[0],
      id: `pool-${status}`,
      classification: index === 0 ? 'inconclusive' : 'supporting',
      status,
      value: undefined,
      baseline_value: undefined,
      delta: undefined,
      incident_sample_count: undefined,
      baseline_sample_count: undefined,
      supporting_evidence_refs: ['evidence:unusable-result'],
      missing_evidence: [`${status} diagnostic evidence`],
    }));
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          diagnostic_assessment: {
            ...SUPPORTED_DIAGNOSTIC_ASSESSMENT,
            status: 'candidate',
            summary: 'The failure-mode claim still needs a usable incident/baseline pair.',
            required_checks: checks.length,
            supporting_checks: 0,
            inconclusive_checks: checks.length,
            checks,
            supporting_evidence_refs: [],
            missing_evidence: ['a fresh, bound diagnostic pair'],
          },
        }}
      />
    );

    const proof = screen.getByRole('region', { name: 'Claim proof' });
    expect(within(proof).getByLabelText('Claim status candidate')).toHaveClass('text-amber-700');
    expect(proof).not.toHaveClass('text-emerald-700');
    for (const [index, status] of ['empty', 'stale', 'unavailable', 'unbound'].entries()) {
      const check = within(proof).getByRole('article', { name: `Diagnostic check pool-${status}` });
      expect(within(check).getByLabelText(`Check status ${status}`)).toHaveClass('text-amber-700');
      expect(within(check).getByLabelText(`Check status ${status}`)).not.toHaveClass(
        'text-emerald-700'
      );
      expect(
        within(check).getByLabelText(
          `Check classification ${index === 0 ? 'inconclusive' : 'supporting'}`
        )
      ).not.toHaveClass('text-emerald-700');
    }
    const emptyCheck = within(proof).getByRole('article', {
      name: 'Diagnostic check pool-empty',
    });
    expect(within(emptyCheck).getByLabelText('Incident value')).toHaveTextContent('not observed');
    expect(emptyCheck).toHaveTextContent('samples unknown');
    expect(within(emptyCheck).getByLabelText('Missing evidence')).toHaveTextContent(
      'empty diagnostic evidence'
    );
  });

  it('handles legacy absence and not-required assessments without inventing proof', () => {
    const { rerender } = render(
      <AiIncidentCommand incident={BASE_INCIDENT} responsePlan={RESPONSE_PLAN} />
    );
    expect(screen.queryByRole('region', { name: 'Claim proof' })).not.toBeInTheDocument();

    rerender(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{ ...RESPONSE_PLAN, diagnostic_assessment: {} }}
      />
    );
    expect(screen.queryByRole('region', { name: 'Claim proof' })).not.toBeInTheDocument();

    rerender(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          diagnostic_assessment: {
            status: 'not_required',
            summary: 'No catalog failure mode requires a diagnostic claim for this incident.',
            required_checks: 0,
            supporting_checks: 0,
            contradicting_checks: 0,
            context_checks: 0,
            inconclusive_checks: 0,
          },
        }}
      />
    );
    const proof = screen.getByRole('region', { name: 'Claim proof' });
    expect(within(proof).getByLabelText('Claim status not_required')).toHaveClass(
      'text-muted-foreground'
    );
    expect(proof).not.toHaveTextContent('No diagnostic checks were recorded');
  });

  it('renders recovery assurance, source health, attribution ambiguity, and L1/L2/L3 briefs', () => {
    render(
      <AiIncidentCommand
        incident={{ ...BASE_INCIDENT, state: 'RESOLVED' }}
        responsePlan={{
          ...RESPONSE_PLAN,
          resolution_assessment: {
            status: 'contradicted',
            recommendation: 'recommend_reopen',
            basis: 'fresh post-closure observations contradict the recovery claim',
            summary: 'The error ratio rose again after manual closure.',
            generated_at: '2026-07-15T10:10:00Z',
            valid_until: '2099-07-15T10:30:00Z',
            supporting_evidence_refs: ['event:resolved-cycle'],
            contradicting_evidence_refs: ['evidence:prometheus-error-ratio'],
            missing_evidence: ['a healthy trace sample'],
            planner: 'signal-resolution-assurance',
            planner_version: '1.0.0',
          },
          source_health: {
            status: 'blocked',
            blocking: true,
            summary: 'Alert delivery is stale, so source silence is not recovery proof.',
            sources: [{ source: 'grafana', registry_key: 'prometheus', state: 'stale' }],
          },
          attribution: {
            status: 'ambiguous',
            canonical_service: '',
            summary: 'cadvisor is the exporter; the affected workload is not canonical yet.',
            candidates: [
              { value: 'cadvisor', source: 'service label', trusted: false },
              { value: 'aziron-mcp-go-server', source: 'annotation', trusted: false },
            ],
          },
          operator_briefs: [
            {
              level: 'L1',
              objective: 'Validate current customer impact',
              summary: 'Confirm the symptom is still present.',
              next_step: 'Inspect the current RED metrics.',
              escalate_to: 'L2',
              blockers: ['source delivery is stale'],
              evidence_refs: ['evidence:prometheus-error-ratio'],
            },
            {
              level: 'L2',
              objective: 'Resolve workload attribution',
              summary: 'Separate exporter identity from the workload.',
              next_step: 'Map the container annotation to the service catalog.',
              escalate_to: 'L3',
              blockers: [],
              evidence_refs: ['event:resolved-cycle'],
            },
            {
              level: 'L3',
              objective: 'Review the recovery policy',
              summary: 'Determine whether the incident must be reopened.',
              next_step: 'Approve or reject the reopen recommendation.',
              blockers: [],
              evidence_refs: [],
            },
          ],
        }}
      />
    );

    const assurance = screen.getByLabelText('Resolution assurance');
    expect(assurance).toHaveTextContent('Recovery contradicted');
    expect(assurance).toHaveTextContent('recommend_reopen');
    expect(assurance).toHaveTextContent('event:resolved-cycle');
    expect(assurance).toHaveTextContent('evidence:prometheus-error-ratio');
    expect(assurance).toHaveTextContent('a healthy trace sample');
    expect(assurance).toHaveAttribute('role', 'alert');

    const sourceHealth = screen.getByLabelText('Incident source health');
    expect(sourceHealth).toHaveTextContent('blocks recovery claim');
    expect(sourceHealth).toHaveTextContent('grafana');
    expect(sourceHealth).toHaveTextContent('prometheus');
    expect(sourceHealth).toHaveTextContent('stale');

    const attribution = screen.getByLabelText('Service attribution');
    expect(attribution).toHaveTextContent('ambiguous');
    expect(attribution).toHaveTextContent('Canonical service: not established');
    expect(attribution).toHaveTextContent('aziron-mcp-go-server');

    expect(screen.getByRole('article', { name: 'L1 operator brief' })).toHaveTextContent(
      'Validate current customer impact'
    );
    expect(screen.getByRole('article', { name: 'L2 operator brief' })).toHaveTextContent(
      'Resolve workload attribution'
    );
    expect(screen.getByRole('article', { name: 'L3 operator brief' })).toHaveTextContent(
      'Review the recovery policy'
    );
  });

  it('fails closed when a resolution gate status is unknown', () => {
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={{
          ...RESPONSE_PLAN,
          resolution_gate: {
            status: 'future_gate_status',
            reason: 'A newer backend returned an unsupported state.',
          },
        }}
      />
    );

    const warning = screen.getByText('Recovery verification unknown').closest('[role="alert"]');
    expect(warning).toBeInTheDocument();
    expect(warning).toHaveTextContent('unknown');
  });

  it('fails closed when an assessment status is unknown or verified without evidence', () => {
    const { rerender } = render(
      <AiIncidentCommand
        incident={{ ...BASE_INCIDENT, state: 'RESOLVED' }}
        responsePlan={{
          ...RESPONSE_PLAN,
          resolution_assessment: {
            status: 'future_assessment_status',
            summary: 'Unsupported assurance status.',
            supporting_evidence_refs: ['event:1'],
          },
        }}
      />
    );

    expect(screen.getByLabelText('Resolution assurance')).toHaveTextContent(
      'Recovery verification unknown'
    );

    rerender(
      <AiIncidentCommand
        incident={{ ...BASE_INCIDENT, state: 'RESOLVED' }}
        responsePlan={{
          ...RESPONSE_PLAN,
          resolution_assessment: {
            status: 'verified',
            summary: 'The backend omitted proof references.',
            valid_until: '2099-07-15T10:30:00Z',
            supporting_evidence_refs: [],
          },
        }}
      />
    );

    expect(screen.getByLabelText('Resolution assurance')).toHaveTextContent(
      'Recovery inconclusive'
    );
  });

  it('records a decision review without presenting it as execution', () => {
    const onReview = vi.fn().mockResolvedValue(true);
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={RESPONSE_PLAN}
        canRespond
        onReview={onReview}
      />
    );

    fireEvent.change(screen.getByLabelText('Review note (optional)'), {
      target: { value: 'impact confirmed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(onReview).toHaveBeenCalledWith('INC-1-R002-D01', 'accepted', 'impact confirmed');
    expect(
      screen.getByText(/reviews record judgment; they never execute an action/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/infrastructure execution: disabled/i)).toBeInTheDocument();
  });

  it('keeps response-plan review and refresh controls hidden from viewers', () => {
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlan={RESPONSE_PLAN}
        decisionPack={DECISION_PACK}
        canRespond={false}
        onRefresh={vi.fn()}
        onRefreshDecisionPack={vi.fn()}
        onReview={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /refresh plan/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /AI revision/i })).not.toBeInTheDocument();
  });

  it('renders legacy closure without recovery proof as an explicit warning', () => {
    render(
      <AiIncidentCommand
        incident={{ ...BASE_INCIDENT, state: 'RESOLVED' }}
        responsePlan={{
          ...RESPONSE_PLAN,
          incident_state: 'RESOLVED',
          resolution_gate: {
            status: 'closed_without_recovery_proof',
            can_resolve: false,
            override_allowed: false,
            reason: 'legacy incident was manually resolved without a structured recovery decision',
            closure: {
              at: '2026-07-15T10:01:00Z',
              by: 'unknown (legacy snapshot)',
              mode: 'legacy_unverified',
              reason: 'No recovery evidence was stored.',
              override: true,
            },
          },
        }}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Closed without recovery proof');
    expect(screen.getByRole('alert')).toHaveTextContent('legacy_unverified');
  });

  it('shows the derived fallback when the response-plan request fails', () => {
    render(
      <AiIncidentCommand
        incident={BASE_INCIDENT}
        responsePlanError={new Error('plan unavailable')}
      />
    );

    expect(screen.getByText(/Live response plan unavailable/i)).toBeInTheDocument();
    expect(screen.getByText('Blocked · current response plan required')).toBeInTheDocument();
    expect(
      screen.getByText('Fallback: stored facts only · action and resolution readiness unknown')
    ).toBeInTheDocument();
    expect(screen.queryByText('Human gate · guided execution ready')).not.toBeInTheDocument();
    expect(screen.queryByText(/L1 may execute/i)).not.toBeInTheDocument();
  });
});
