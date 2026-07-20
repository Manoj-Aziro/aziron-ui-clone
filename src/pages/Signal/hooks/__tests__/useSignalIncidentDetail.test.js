import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  incident: vi.fn(),
  responsePlan: vi.fn(),
  decisionPack: vi.fn(),
  resolutionLearning: vi.fn(),
  recordResolutionOutcome: vi.fn(),
  refreshResponsePlan: vi.fn(),
  refreshDecisionPack: vi.fn(),
  reviewResponseDecision: vi.fn(),
  ackIncident: vi.fn(),
  assignIncident: vi.fn(),
  addIncidentNote: vi.fn(),
  addIncidentFeedback: vi.fn(),
  refreshIncidentEvidence: vi.fn(),
  resolveIncident: vi.fn(),
  overrideResolveIncident: vi.fn(),
  reopenIncident: vi.fn(),
  runAction: vi.fn(),
  postmortem: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    incident: (...a) => mocks.incident(...a),
    responsePlan: (...a) => mocks.responsePlan(...a),
    decisionPack: (...a) => mocks.decisionPack(...a),
    resolutionLearning: (...a) => mocks.resolutionLearning(...a),
    recordResolutionOutcome: (...a) => mocks.recordResolutionOutcome(...a),
    refreshResponsePlan: (...a) => mocks.refreshResponsePlan(...a),
    refreshDecisionPack: (...a) => mocks.refreshDecisionPack(...a),
    reviewResponseDecision: (...a) => mocks.reviewResponseDecision(...a),
    ackIncident: (...a) => mocks.ackIncident(...a),
    assignIncident: (...a) => mocks.assignIncident(...a),
    addIncidentNote: (...a) => mocks.addIncidentNote(...a),
    addIncidentFeedback: (...a) => mocks.addIncidentFeedback(...a),
    refreshIncidentEvidence: (...a) => mocks.refreshIncidentEvidence(...a),
    resolveIncident: (...a) => mocks.resolveIncident(...a),
    overrideResolveIncident: (...a) => mocks.overrideResolveIncident(...a),
    reopenIncident: (...a) => mocks.reopenIncident(...a),
    runAction: (...a) => mocks.runAction(...a),
    postmortem: (...a) => mocks.postmortem(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a), success: (...a) => mocks.toastSuccess(...a) },
}));

import { useSignalIncidentDetail } from '../useSignalIncidentDetail';

describe('useSignalIncidentDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.incident.mockResolvedValue({ id: 'INC-1', state: 'OPEN' });
    mocks.responsePlan.mockResolvedValue({
      plan: {
        id: 'INC-1-R001',
        revision: 1,
        preview: false,
        based_on_revision: 0,
        resolution_gate: { status: 'blocked', can_resolve: false, override_allowed: true },
      },
      history: [],
    });
    mocks.decisionPack.mockResolvedValue({
      pack: {
        id: '',
        schema_version: 'signal.incident-decision-pack/v1',
        revision: 0,
        preview: true,
        based_on_revision: 0,
        incident_id: 'INC-1',
        generated_at: '2026-07-15T10:00:00Z',
        provider: 'signal',
        model: 'deterministic-incident-reasoner',
        model_version: '1.0.0',
        prompt_version: 'decision-pack-deterministic-v1',
        shadow: true,
        fallback: true,
        hypotheses: [],
        operator_briefs: [],
      },
      history: null,
    });
    mocks.resolutionLearning.mockResolvedValue({
      learning: {
        incident_id: 'INC-1',
        status: 'missing',
        knowledge_gap: true,
        questions: [{ id: 'cause', prompt: 'What caused the incident?', required: true }],
      },
    });
    mocks.recordResolutionOutcome.mockResolvedValue({
      outcome: {
        id: 'OUT-1',
        cause_category: 'capacity',
        root_cause: 'Worker queue exhausted',
        mitigation: 'Raised worker count',
        effectiveness: 'effective',
        verification_status: 'operator_reported',
      },
      learning: { incident_id: 'INC-1', status: 'operator_reported' },
      response_plan: {
        id: 'INC-1-R002',
        incident_id: 'INC-1',
        revision: 2,
        preview: false,
        based_on_revision: 0,
      },
    });
    mocks.refreshResponsePlan.mockResolvedValue({
      plan: {
        id: 'INC-1-R002',
        revision: 2,
        preview: false,
        based_on_revision: 0,
        resolution_gate: { status: 'ready', can_resolve: true, override_allowed: true },
      },
      history: [{ id: 'INC-1-R001' }],
    });
    mocks.refreshDecisionPack.mockResolvedValue({
      pack: {
        id: 'INC-1-DP001',
        schema_version: 'signal.incident-decision-pack/v1',
        revision: 1,
        preview: false,
        based_on_revision: 0,
        incident_id: 'INC-1',
        generated_at: '2026-07-15T10:01:00Z',
        provider: 'signal',
        model: 'deterministic-incident-reasoner',
        model_version: '1.0.0',
        prompt_version: 'decision-pack-deterministic-v1',
        shadow: true,
        fallback: true,
        hypotheses: [],
        operator_briefs: [],
      },
      history: [{ id: 'INC-1-DP000', revision: 0 }],
    });
    mocks.reviewResponseDecision.mockResolvedValue({});
    mocks.resolveIncident.mockResolvedValue({});
    mocks.overrideResolveIncident.mockResolvedValue({});
    mocks.reopenIncident.mockResolvedValue({ status: 'reopened' });
    mocks.assignIncident.mockResolvedValue({});
    mocks.addIncidentNote.mockResolvedValue({});
    mocks.addIncidentFeedback.mockResolvedValue({ status: 'recorded' });
    mocks.refreshIncidentEvidence.mockResolvedValue({});
    mocks.postmortem.mockResolvedValue('# Incident INC-1');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready(id = 'INC-1') {
    const view = renderHook(() => useSignalIncidentDetail(id));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('loads the incident by id on mount', async () => {
    const { result } = await ready();
    expect(mocks.incident).toHaveBeenCalledWith('INC-1');
    expect(result.current.incident).toEqual({ id: 'INC-1', state: 'OPEN' });
    expect(result.current.loading).toBe(false);
    expect(mocks.responsePlan).toHaveBeenCalledWith('INC-1');
    expect(result.current.responsePlan.id).toBe('INC-1-R001');
    expect(result.current.resolutionGate.status).toBe('blocked');
    expect(mocks.decisionPack).toHaveBeenCalledWith('INC-1');
    expect(result.current.decisionPack.preview).toBe(true);
    expect(result.current.decisionPackHistory).toEqual([]);
    expect(mocks.resolutionLearning).toHaveBeenCalledWith('INC-1');
    expect(result.current.resolutionLearning.status).toBe('missing');
    expect(result.current.resolutionLearning.questions[0].prompt).toBe('What caused the incident?');
  });

  it('does nothing when id is falsy', async () => {
    const { result } = await ready('');
    expect(mocks.incident).not.toHaveBeenCalled();
    expect(mocks.responsePlan).not.toHaveBeenCalled();
    expect(mocks.decisionPack).not.toHaveBeenCalled();
    expect(mocks.resolutionLearning).not.toHaveBeenCalled();
    expect(result.current.incident).toBeNull();
  });

  it('isolates a resolution-learning failure without blanking incident or response plan', async () => {
    mocks.resolutionLearning.mockRejectedValue(new Error('learning unavailable'));
    const { result } = await ready();

    expect(result.current.incident).toEqual({ id: 'INC-1', state: 'OPEN' });
    expect(result.current.responsePlan.id).toBe('INC-1-R001');
    expect(result.current.resolutionLearning).toBeNull();
    expect(result.current.resolutionLearningError.message).toBe('learning unavailable');
    expect(mocks.toastError).not.toHaveBeenCalledWith('learning unavailable');
  });

  it('preserves the last successful learning snapshot after a quiet refresh failure', async () => {
    const { result } = await ready();
    expect(result.current.resolutionLearning.status).toBe('missing');

    mocks.resolutionLearning.mockRejectedValueOnce(new Error('temporary failure'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(result.current.resolutionLearning.status).toBe('missing');
    expect(result.current.resolutionLearningError.message).toBe('temporary failure');
    expect(mocks.toastError).not.toHaveBeenCalledWith('temporary failure');
  });

  it('isolates a decision-pack deployment gap without blanking the response plan', async () => {
    mocks.decisionPack.mockRejectedValue({ response: { status: 404 }, message: 'not found' });
    const { result } = await ready();

    expect(result.current.incident.id).toBe('INC-1');
    expect(result.current.responsePlan.id).toBe('INC-1-R001');
    expect(result.current.decisionPack).toBeNull();
    expect(result.current.decisionPackError.message).toBe('not found');
    expect(mocks.toastError).not.toHaveBeenCalledWith('not found');
  });

  it('settles decision-pack loading when a quiet poll supersedes a slow initial request', async () => {
    let resolveInitial;
    mocks.decisionPack
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveInitial = resolve;
          })
      )
      .mockRejectedValueOnce({ response: { status: 404 }, message: 'not deployed' });

    const { result } = renderHook(() => useSignalIncidentDetail('INC-1'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.decisionPackLoading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(result.current.decisionPackLoading).toBe(false);
    expect(result.current.decisionPackError.message).toBe('not deployed');
    expect(result.current.responsePlan.id).toBe('INC-1-R001');

    await act(async () => {
      resolveInitial({ pack: { incident_id: 'INC-1', preview: true }, history: [] });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.decisionPackLoading).toBe(false);
    expect(result.current.decisionPack).toBeNull();
  });

  it('retains the last-known-good decision pack after a quiet polling failure', async () => {
    const { result } = await ready();
    expect(result.current.decisionPack.preview).toBe(true);

    mocks.decisionPack.mockRejectedValueOnce(new Error('reasoner unavailable'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(result.current.decisionPack.preview).toBe(true);
    expect(result.current.decisionPackError.message).toBe('reasoner unavailable');
    expect(mocks.toastError).not.toHaveBeenCalledWith('reasoner unavailable');
  });

  it('records only the normalized resolution outcome and reloads authoritative learning', async () => {
    const { result } = await ready();
    mocks.resolutionLearning.mockClear();

    let recorded;
    await act(async () => {
      recorded = await result.current.recordResolutionOutcome({
        cause_category: 'capacity',
        root_cause: '  Worker queue exhausted  ',
        mitigation: '  Raised worker count  ',
        effectiveness: 'effective',
        evidence_refs: ['EVT-1', 'bad ref'],
        runbook_id: 'worker-recovery',
        runbook_version: 'v2',
        runbook_step_id: 'raise-limit',
        actor: 'forged',
        tenant_id: 'other',
        verification_status: 'verified',
      });
    });

    expect(mocks.recordResolutionOutcome).toHaveBeenCalledWith('INC-1', {
      cause_category: 'capacity',
      root_cause: 'Worker queue exhausted',
      mitigation: 'Raised worker count',
      effectiveness: 'effective',
      evidence_refs: ['EVT-1'],
      runbook_id: 'worker-recovery',
      runbook_version: 'v2',
      runbook_step_id: 'raise-limit',
    });
    expect(mocks.resolutionLearning).toHaveBeenCalledWith('INC-1');
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      'Resolution outcome recorded as operator-reported knowledge'
    );
    expect(result.current.responsePlan.id).toBe('INC-1-R002');
    expect(recorded.ok).toBe(true);
  });

  it('reports the server-derived verification status after recording an outcome', async () => {
    const { result } = await ready();
    mocks.recordResolutionOutcome.mockResolvedValueOnce({
      outcome: {
        id: 'OUT-verified',
        root_cause: 'Confirmed cause',
        mitigation: 'Confirmed mitigation',
        effectiveness: 'effective',
        verification_status: 'verified',
        eligible_for_recommendation: true,
      },
      learning: { incident_id: 'INC-1', status: 'verified', knowledge_gap: false },
      response_plan: {
        id: 'INC-1-R002',
        incident_id: 'INC-1',
        revision: 2,
        preview: false,
        based_on_revision: 0,
      },
    });

    await act(async () => {
      await result.current.recordResolutionOutcome({
        cause_category: 'application',
        root_cause: 'Confirmed cause',
        mitigation: 'Confirmed mitigation',
        effectiveness: 'effective',
        evidence_refs: ['EVT-1'],
      });
    });

    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      'Resolution outcome recorded and evidence-verified'
    );
  });

  it('unwraps a {incident: {...}} envelope as well as a bare incident', async () => {
    mocks.incident.mockResolvedValue({ incident: { id: 'INC-1', state: 'QUIET' } });
    const { result } = await ready();
    expect(result.current.incident).toEqual({ id: 'INC-1', state: 'QUIET' });
  });

  it('keeps a newer dedicated response plan when an older embedded plan resolves later', async () => {
    let resolveIncident;
    mocks.incident.mockReturnValue(
      new Promise((resolve) => {
        resolveIncident = resolve;
      })
    );
    mocks.responsePlan.mockResolvedValue({
      plan: {
        id: 'INC-1-R003',
        incident_id: 'INC-1',
        revision: 3,
        preview: false,
        based_on_revision: 0,
        generated_at: '2026-07-15T10:03:00Z',
        resolution_assessment: { status: 'verified' },
      },
      history: [{ id: 'INC-1-R002' }],
    });

    const view = renderHook(() => useSignalIncidentDetail('INC-1'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(view.result.current.responsePlan.id).toBe('INC-1-R003');

    await act(async () => {
      resolveIncident({
        id: 'INC-1',
        state: 'RESOLVED',
        response_plan: {
          id: 'INC-1-R002',
          incident_id: 'INC-1',
          revision: 2,
          preview: false,
          based_on_revision: 0,
          generated_at: '2026-07-15T10:02:00Z',
          resolution_assessment: { status: 'inconclusive' },
        },
      });
      await Promise.resolve();
    });

    expect(view.result.current.responsePlan.id).toBe('INC-1-R003');
    expect(view.result.current.responsePlan.resolution_assessment.status).toBe('verified');
    view.unmount();
  });

  it('applies a fresh GET preview over its durable baseline and a later refresh over the preview', async () => {
    let resolveIncident;
    mocks.incident.mockReturnValue(
      new Promise((resolve) => {
        resolveIncident = resolve;
      })
    );
    mocks.responsePlan.mockResolvedValue({
      plan: {
        id: '',
        incident_id: 'INC-1',
        revision: 0,
        preview: true,
        based_on_revision: 4,
        generated_at: '2026-07-15T10:05:00Z',
        decisions: [{ id: 'preview-D01' }],
      },
      history: [{ id: 'INC-1-R004', revision: 4 }],
    });
    mocks.refreshResponsePlan.mockResolvedValue({
      plan: {
        id: 'INC-1-R005',
        incident_id: 'INC-1',
        revision: 5,
        preview: false,
        based_on_revision: 0,
        generated_at: '2026-07-15T10:06:00Z',
      },
      history: [{ id: 'INC-1-R004', revision: 4 }],
    });

    const view = renderHook(() => useSignalIncidentDetail('INC-1'));
    await act(async () => {
      resolveIncident({
        id: 'INC-1',
        state: 'OPEN',
        response_plan: {
          id: 'INC-1-R004',
          incident_id: 'INC-1',
          revision: 4,
          preview: false,
          based_on_revision: 0,
          generated_at: '2026-07-15T10:04:00Z',
        },
      });
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(view.result.current.responsePlan.preview).toBe(true);
    expect(view.result.current.responsePlan.id).toBe('');
    expect(view.result.current.responsePlan.based_on_revision).toBe(4);

    let reviewed;
    await act(async () => {
      reviewed = await view.result.current.reviewResponseDecision(
        'preview-D01',
        'accepted',
        'looks current'
      );
    });
    expect(reviewed).toBe(false);
    expect(mocks.reviewResponseDecision).not.toHaveBeenCalled();

    await act(async () => {
      await view.result.current.refreshResponsePlan();
    });

    expect(view.result.current.responsePlan.preview).toBe(false);
    expect(view.result.current.responsePlan.id).toBe('INC-1-R005');
    expect(view.result.current.responsePlan.revision).toBe(5);
    view.unmount();
  });

  it('does not let a late decision-pack preview replace a newer durable revision', async () => {
    let resolveDecisionPack;
    mocks.decisionPack.mockReturnValue(
      new Promise((resolve) => {
        resolveDecisionPack = resolve;
      })
    );

    const view = renderHook(() => useSignalIncidentDetail('INC-1'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    await act(async () => {
      await view.result.current.refreshDecisionPack();
    });
    expect(view.result.current.decisionPack.id).toBe('INC-1-DP001');

    await act(async () => {
      resolveDecisionPack({
        pack: {
          id: '',
          revision: 0,
          preview: true,
          based_on_revision: 0,
          incident_id: 'INC-1',
          generated_at: '2026-07-15T10:05:00Z',
          shadow: true,
          hypotheses: [],
          operator_briefs: [],
        },
        history: [],
      });
      await Promise.resolve();
    });

    expect(view.result.current.decisionPack.id).toBe('INC-1-DP001');
    expect(view.result.current.decisionPack.preview).toBe(false);
    view.unmount();
  });

  it('retrieves the postmortem through the authenticated API method on demand', async () => {
    const { result } = await ready();
    expect(mocks.postmortem).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.loadPostmortem();
    });

    expect(mocks.postmortem).toHaveBeenCalledWith('INC-1');
    expect(result.current.postmortem).toBe('# Incident INC-1');
    expect(result.current.postmortemError).toBeNull();
    expect(result.current.postmortemLoading).toBe(false);
  });

  it('surfaces authenticated postmortem retrieval failures', async () => {
    mocks.postmortem.mockRejectedValue(new Error('postmortem unavailable'));
    const { result } = await ready();

    await act(async () => {
      await result.current.loadPostmortem();
    });

    expect(result.current.postmortemError.message).toBe('postmortem unavailable');
    expect(mocks.toastError).toHaveBeenCalledWith('postmortem unavailable');
  });

  it('sets error and toasts on a failed (non-quiet) load', async () => {
    mocks.incident.mockRejectedValue(new Error('not found'));
    const { result } = await ready();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(mocks.toastError).toHaveBeenCalledWith('not found');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = await ready();
    mocks.incident.mockResolvedValue({ id: 'INC-1', state: 'RESOLVED' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.incident).toHaveBeenCalledTimes(2);
    expect(result.current.incident.state).toBe('RESOLVED');
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.incident).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('stops polling after unmount', async () => {
    const { unmount } = await ready();
    unmount();
    mocks.incident.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mocks.incident).not.toHaveBeenCalled();
  });

  describe('ack', () => {
    it('acks without an actor payload, toasts success, and reloads quietly', async () => {
      mocks.ackIncident.mockResolvedValue({});
      const { result } = await ready();
      mocks.incident.mockClear();

      await act(async () => {
        await result.current.ack();
        await vi.advanceTimersByTimeAsync(0); // flush the fire-and-forget quiet reload
      });

      expect(mocks.ackIncident).toHaveBeenCalledWith('INC-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Incident acknowledged');
      expect(mocks.incident).toHaveBeenCalledTimes(1); // quiet reload after the write
      expect(result.current.pendingAction).toBeNull();
    });

    it('sets pendingAction to "ack" while the write is in flight', async () => {
      let resolveAck;
      mocks.ackIncident.mockReturnValue(
        new Promise((res) => {
          resolveAck = res;
        })
      );
      const { result } = await ready();
      let p;
      act(() => {
        p = result.current.ack();
      });
      expect(result.current.pendingAction).toBe('ack');
      await act(async () => {
        resolveAck({});
        await p;
      });
      expect(result.current.pendingAction).toBeNull();
    });

    it('flashes an inline action error and toasts on failure, then auto-clears it after 6s', async () => {
      mocks.ackIncident.mockRejectedValue(new Error('ack rejected'));
      const { result } = await ready();

      await act(async () => {
        await result.current.ack();
      });
      expect(result.current.actionError).toBe('ack rejected');
      expect(mocks.toastError).toHaveBeenCalledWith('ack rejected');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000);
      });
      expect(result.current.actionError).toBe('');
    });

    it('is a no-op when id is falsy', async () => {
      const { result } = await ready('');
      await act(async () => {
        await result.current.ack();
      });
      expect(mocks.ackIncident).not.toHaveBeenCalled();
    });
  });

  describe('resolve', () => {
    it('resolves the incident, toasts success, and reloads quietly', async () => {
      mocks.resolveIncident.mockResolvedValue({});
      const { result } = await ready();
      await act(async () => {
        await result.current.resolve();
      });
      expect(mocks.resolveIncident).toHaveBeenCalledWith('INC-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Incident resolved');
    });

    it('returns the authoritative recovery gate when normal resolve is blocked', async () => {
      const gate = {
        status: 'blocked',
        can_resolve: false,
        override_allowed: true,
        checks: [{ id: 'service-up', status: 'missing' }],
      };
      mocks.resolveIncident.mockRejectedValue({
        response: {
          status: 409,
          data: {
            error: 'resolution_evidence_required',
            message: 'recovery checks have not passed',
            resolution_gate: gate,
          },
        },
      });
      const { result } = await ready();
      let resolution;
      await act(async () => {
        resolution = await result.current.resolve();
      });

      expect(resolution).toEqual({ ok: false, blocked: true, resolutionGate: gate });
      expect(result.current.resolutionGate).toEqual(gate);
      expect(result.current.actionError).toBe('recovery checks have not passed');
      expect(mocks.toastSuccess).not.toHaveBeenCalledWith('Incident resolved');
    });

    it('requires and submits a trimmed audit reason for an override', async () => {
      mocks.overrideResolveIncident.mockResolvedValue({
        status: 'resolved',
        resolution_gate: { status: 'closed_override', can_resolve: false },
      });
      const { result } = await ready();

      await act(async () => {
        await result.current.overrideResolve('   ');
      });
      expect(mocks.overrideResolveIncident).not.toHaveBeenCalled();

      await act(async () => {
        await result.current.overrideResolve('  telemetry unavailable during customer recovery  ');
      });
      expect(mocks.overrideResolveIncident).toHaveBeenCalledWith(
        'INC-1',
        'telemetry unavailable during customer recovery'
      );
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Incident resolved with an audited override');
      expect(result.current.resolutionGate.status).toBe('closed_override');
    });

    it('requires a reason to reopen, omits actor identity, and refreshes incident plus plan', async () => {
      const { result } = await ready();

      await act(async () => {
        await result.current.reopen('   ');
      });
      expect(mocks.reopenIncident).not.toHaveBeenCalled();

      mocks.incident.mockClear();
      mocks.responsePlan.mockClear();
      let reopened;
      await act(async () => {
        reopened = await result.current.reopen('  recovery evidence contradicted the closure  ');
      });

      expect(mocks.reopenIncident).toHaveBeenCalledWith(
        'INC-1',
        'recovery evidence contradicted the closure'
      );
      expect(mocks.reopenIncident.mock.calls[0]).toHaveLength(2);
      expect(mocks.incident).toHaveBeenCalledWith('INC-1');
      expect(mocks.responsePlan).toHaveBeenCalledWith('INC-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Incident reopened for investigation');
      expect(reopened).toEqual({ ok: true, response: { status: 'reopened' } });
    });

    it('flashes an inline error on failure', async () => {
      mocks.resolveIncident.mockRejectedValue(new Error('resolve rejected'));
      const { result } = await ready();
      await act(async () => {
        await result.current.resolve();
      });
      expect(result.current.actionError).toBe('resolve rejected');
    });
  });

  describe('response coordination', () => {
    it('assigns a trimmed owner without sending actor identity', async () => {
      const { result } = await ready();
      await act(async () => {
        await result.current.assign('  orders-oncall  ');
      });
      expect(mocks.assignIncident).toHaveBeenCalledWith('INC-1', 'orders-oncall');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Incident assigned to orders-oncall');
    });

    it('adds a trimmed note and reloads the incident', async () => {
      const { result } = await ready();
      mocks.incident.mockClear();
      await act(async () => {
        await result.current.addNote('  rollback validated  ');
      });
      expect(mocks.addIncidentNote).toHaveBeenCalledWith('INC-1', 'rollback validated');
      expect(mocks.incident).toHaveBeenCalledTimes(1);
    });

    it('records normalized feedback and reloads the incident', async () => {
      const { result } = await ready();
      mocks.incident.mockClear();
      await act(async () => {
        await result.current.addFeedback(' FALSE_MERGE ', '  unrelated resources  ');
      });
      expect(mocks.addIncidentFeedback).toHaveBeenCalledWith(
        'INC-1',
        'false_merge',
        'unrelated resources'
      );
      expect(mocks.incident).toHaveBeenCalledTimes(1);
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Incident feedback recorded');
    });

    it('rejects unknown feedback kinds locally', async () => {
      const { result } = await ready();
      let recorded;
      await act(async () => {
        recorded = await result.current.addFeedback('make_it_true', 'forged');
      });
      expect(recorded).toBe(false);
      expect(mocks.addIncidentFeedback).not.toHaveBeenCalled();
    });

    it('rejects empty assignment and note values locally', async () => {
      const { result } = await ready();
      await act(async () => {
        await result.current.assign('  ');
        await result.current.addNote('');
      });
      expect(mocks.assignIncident).not.toHaveBeenCalled();
      expect(mocks.addIncidentNote).not.toHaveBeenCalled();
    });

    it('refreshes evidence through the explicit endpoint', async () => {
      const { result } = await ready();
      await act(async () => {
        await result.current.refreshEvidence();
      });
      expect(mocks.refreshIncidentEvidence).toHaveBeenCalledWith('INC-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Evidence refresh started');
    });

    it('refreshes the response plan and retains revision history', async () => {
      const { result } = await ready();
      await act(async () => {
        await result.current.refreshResponsePlan();
      });
      expect(mocks.refreshResponsePlan).toHaveBeenCalledWith('INC-1');
      expect(result.current.responsePlan.id).toBe('INC-1-R002');
      expect(result.current.responsePlanHistory).toEqual([{ id: 'INC-1-R001' }]);
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Response plan refreshed');
    });

    it('records a durable decision-pack revision and retains its history', async () => {
      const { result } = await ready();
      await act(async () => {
        await result.current.refreshDecisionPack();
      });

      expect(mocks.refreshDecisionPack).toHaveBeenCalledWith('INC-1');
      expect(result.current.decisionPack.id).toBe('INC-1-DP001');
      expect(result.current.decisionPack.preview).toBe(false);
      expect(result.current.decisionPackHistory).toEqual([{ id: 'INC-1-DP000', revision: 0 }]);
      expect(mocks.toastSuccess).toHaveBeenCalledWith('AI decision pack revision 1 recorded');
    });

    it('refreshes the durable response plan and retries the decision pack once on its 409 gate', async () => {
      mocks.refreshDecisionPack
        .mockRejectedValueOnce({
          response: {
            status: 409,
            data: {
              error: 'response_plan_refresh_required',
              message: 'record a current response plan first',
            },
          },
        })
        .mockResolvedValueOnce({
          pack: {
            id: 'INC-1-DP001',
            revision: 1,
            preview: false,
            based_on_revision: 0,
            incident_id: 'INC-1',
            generated_at: '2026-07-15T10:02:00Z',
            shadow: true,
            hypotheses: [],
            operator_briefs: [],
          },
          history: [],
        });
      const { result } = await ready();

      await act(async () => {
        await result.current.refreshDecisionPack();
      });

      expect(mocks.refreshDecisionPack).toHaveBeenCalledTimes(2);
      expect(mocks.refreshResponsePlan).toHaveBeenCalledTimes(1);
      expect(result.current.responsePlan.id).toBe('INC-1-R002');
      expect(result.current.decisionPack.id).toBe('INC-1-DP001');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('AI decision pack revision 1 recorded');
    });

    it('records a response-decision review and reloads the plan', async () => {
      const { result } = await ready();
      mocks.responsePlan.mockClear();
      await act(async () => {
        await result.current.reviewResponseDecision(
          'INC-1-R001-D01',
          'accepted',
          '  evidence validated  '
        );
      });
      expect(mocks.reviewResponseDecision).toHaveBeenCalledWith(
        'INC-1',
        'INC-1-R001-D01',
        'accepted',
        'evidence validated'
      );
      expect(mocks.responsePlan).toHaveBeenCalledWith('INC-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Decision accepted');
    });

    it('surfaces assignment failures and returns false', async () => {
      mocks.assignIncident.mockRejectedValue(new Error('assignment rejected'));
      const { result } = await ready();
      let succeeded;
      await act(async () => {
        succeeded = await result.current.assign('orders-oncall');
      });
      expect(succeeded).toBe(false);
      expect(result.current.actionError).toBe('assignment rejected');
    });
  });

  it('reload() re-fetches quietly without flipping loading back to true', async () => {
    const { result } = await ready();
    mocks.incident.mockClear();
    let p;
    act(() => {
      p = result.current.reload();
    });
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await p;
    });
    expect(mocks.incident).toHaveBeenCalledTimes(1);
  });
});
