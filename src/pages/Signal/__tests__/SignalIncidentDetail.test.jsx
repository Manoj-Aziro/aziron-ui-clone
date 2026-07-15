import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useSignalIncidentDetail: vi.fn(),
  role: 'responder',
  meta: { instance_id: 'signal-local-stg01' },
  stateStepperProps: null,
  correlationTimelineProps: null,
  rcaPanelProps: null,
  agentLoopProps: null,
  aiIncidentCommandProps: null,
  resolutionLearningCardProps: null,
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useParams: () => ({ id: 'INC-1' }) };
});

vi.mock('@/pages/Signal/hooks/useSignalIncidentDetail', () => ({
  useSignalIncidentDetail: (id) => mocks.useSignalIncidentDetail(id),
}));

vi.mock('@/pages/Signal/SignalRuntimeContext', () => ({
  useSignalRuntime: () => ({ role: mocks.role, meta: mocks.meta }),
}));

// Stub the heavier sub-panels — each has (or will have) its own dedicated test
// file; here we only need to prove SignalIncidentDetail wires the right data
// into them. SeverityBadge/StateBadge (atoms) are simple/stable and rendered
// for real.
vi.mock('@/components/signal/StateStepper', () => ({
  default: (props) => {
    mocks.stateStepperProps = props;
    return <div data-testid="state-stepper" />;
  },
}));

vi.mock('@/components/signal/CorrelationTimeline', () => ({
  default: (props) => {
    mocks.correlationTimelineProps = props;
    return <div data-testid="correlation-timeline" />;
  },
}));

vi.mock('@/components/signal/RcaPanel', () => ({
  default: (props) => {
    mocks.rcaPanelProps = props;
    return <div data-testid="rca-panel" />;
  },
}));

vi.mock('@/components/signal/AgentLoop', () => ({
  default: (props) => {
    mocks.agentLoopProps = props;
    return <div data-testid="agent-loop" />;
  },
}));

vi.mock('@/components/signal/AiIncidentCommand', () => ({
  default: (props) => {
    mocks.aiIncidentCommandProps = props;
    return <div data-testid="ai-incident-command" />;
  },
}));

vi.mock('@/components/signal/ResolutionLearningCard', () => ({
  default: (props) => {
    mocks.resolutionLearningCardProps = props;
    return <div data-testid="resolution-learning-card" />;
  },
}));

import SignalIncidentDetail from '../SignalIncidentDetail';

const BASE_INCIDENT = {
  id: 'INC-1',
  title: 'orders-db saturation',
  state: 'OPEN',
  severity: 'P1',
  opened_at: '2026-07-03T09:15:30Z',
  last_event_at: '2026-07-03T09:20:00Z',
  event_count: 42,
  suppressed_count: 12,
  reopen_count: 5,
  sources: ['cloudwatch', 'prometheus', 'eks'],
  rca: { confidence: 60, pending: true },
  actions: [],
  agent_loop: [],
  events: [],
  similar: [],
  lifecycle: [],
};

function setHook(overrides = {}) {
  mocks.useSignalIncidentDetail.mockReturnValue({
    incident: null,
    loading: false,
    error: null,
    actionError: '',
    pendingAction: null,
    lastUpdated: null,
    postmortem: '',
    postmortemLoading: false,
    postmortemError: null,
    responsePlan: null,
    responsePlanHistory: [],
    responsePlanLoading: false,
    responsePlanError: null,
    decisionPack: null,
    decisionPackHistory: [],
    decisionPackLoading: false,
    decisionPackError: null,
    resolutionGate: null,
    resolutionLearning: null,
    resolutionLearningLoading: false,
    resolutionLearningError: null,
    resolutionLearningLastUpdated: null,
    ack: vi.fn(),
    assign: vi.fn(),
    addNote: vi.fn(),
    addFeedback: vi.fn(),
    refreshEvidence: vi.fn(),
    refreshResponsePlan: vi.fn(),
    refreshDecisionPack: vi.fn(),
    reviewResponseDecision: vi.fn(),
    recordResolutionOutcome: vi.fn(),
    reloadResolutionLearning: vi.fn(),
    loadPostmortem: vi.fn(),
    resolve: vi.fn().mockResolvedValue({ ok: true }),
    overrideResolve: vi.fn().mockResolvedValue({ ok: true }),
    reopen: vi.fn().mockResolvedValue({ ok: true }),
    reload: vi.fn(),
    ...overrides,
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <SignalIncidentDetail />
    </MemoryRouter>
  );
}

describe('SignalIncidentDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role = 'responder';
    mocks.meta = { instance_id: 'signal-local-stg01' };
    mocks.stateStepperProps = null;
    mocks.correlationTimelineProps = null;
    mocks.rcaPanelProps = null;
    mocks.agentLoopProps = null;
    mocks.aiIncidentCommandProps = null;
    mocks.resolutionLearningCardProps = null;
  });

  it('reads the incident id from the route param and forwards it to the hook', () => {
    setHook({ incident: null });
    renderPage();
    expect(mocks.useSignalIncidentDetail).toHaveBeenCalledWith('INC-1');
  });

  it('shows the skeleton while loading with no incident yet', () => {
    setHook({ loading: true, incident: null });
    const { container } = renderPage();
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
    expect(screen.queryByText('Incident not found')).not.toBeInTheDocument();
  });

  it('shows an incident-not-found empty state with the error message and a working retry', () => {
    const reload = vi.fn();
    setHook({ incident: null, loading: false, error: new Error('incident purged'), reload });
    renderPage();
    expect(screen.getByText('Incident not found')).toBeInTheDocument();
    expect(screen.getByText('incident purged')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('falls back to a generic not-found message including the route id when there is no error', () => {
    setHook({ incident: null, loading: false, error: null });
    renderPage();
    expect(screen.getByText('No incident with id INC-1.')).toBeInTheDocument();
  });

  it('links back to the incidents list from the not-found state', () => {
    setHook({ incident: null });
    renderPage();
    expect(screen.getByRole('link', { name: /back to incidents/i })).toHaveAttribute(
      'href',
      '/signal/incidents'
    );
  });

  it('renders the incident header once data arrives: title, id, badges, and opened time', () => {
    setHook({ incident: { ...BASE_INCIDENT } });
    renderPage();
    expect(screen.getByRole('heading', { name: 'orders-db saturation' })).toBeInTheDocument();
    expect(screen.getByText('INC-1')).toBeInTheDocument();
    expect(screen.getByText('P1')).toBeInTheDocument();
    expect(screen.getByText('OPEN')).toBeInTheDocument();
    expect(screen.getByText(/09:15:30Z/)).toBeInTheDocument();
  });

  it('shows the jira ticket badge with the simulated tag when present', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        jira: { key: 'OPS-42', simulated: true, body: 'root cause summary' },
      },
    });
    renderPage();
    // Appears twice: the header chip and the Jira-ticket panel's corner label.
    const badges = screen.getAllByText(/OPS-42/);
    expect(badges.length).toBe(2);
    badges.forEach((badge) => expect(badge.textContent).toContain('simulated'));
  });

  it('shows the declared-via origin badge when present', () => {
    setHook({
      incident: { ...BASE_INCIDENT, origin: { channel: 'slack', reporter: 'nina@aziro.com' } },
    });
    renderPage();
    expect(screen.getByText(/declared via slack/)).toBeInTheDocument();
  });

  it('records audited incident-quality feedback and renders its history', async () => {
    const addFeedback = vi.fn().mockResolvedValue(true);
    setHook({
      addFeedback,
      incident: {
        ...BASE_INCIDENT,
        feedback: [
          {
            kind: 'useful',
            by: 'prior-responder@example.com',
            at: '2026-07-03T09:25:00Z',
            note: 'Correctly grouped the alarm storm.',
          },
        ],
      },
    });
    renderPage();

    const region = screen.getByText('Incident quality feedback').closest('section');
    fireEvent.click(within(region).getByRole('radio', { name: 'False merge' }));
    fireEvent.change(within(region).getByLabelText('Feedback note (optional)'), {
      target: { value: 'Database and worker were unrelated.' },
    });
    fireEvent.click(within(region).getByRole('button', { name: 'Record feedback' }));

    await waitFor(() =>
      expect(addFeedback).toHaveBeenCalledWith('false_merge', 'Database and worker were unrelated.')
    );
    expect(within(region).getByText('Correctly grouped the alarm storm.')).toBeInTheDocument();
    expect(within(region).getByText(/prior-responder@example.com/)).toBeInTheDocument();
  });

  it('keeps feedback append controls hidden from viewers while preserving history', () => {
    mocks.role = 'viewer';
    setHook({
      incident: {
        ...BASE_INCIDENT,
        feedback: [
          {
            kind: 'false_split',
            by: 'oncall@example.com',
            at: '2026-07-03T09:25:00Z',
            note: 'Both incidents had one deployment cause.',
          },
        ],
      },
    });
    renderPage();

    const region = screen.getByText('Incident quality feedback').closest('section');
    expect(
      within(region).queryByRole('button', { name: 'Record feedback' })
    ).not.toBeInTheDocument();
    expect(
      within(region).getByText('Both incidents had one deployment cause.')
    ).toBeInTheDocument();
  });

  it('identifies a telemetry-detected incident and the Signal instance that owns its id', () => {
    setHook({ incident: { ...BASE_INCIDENT, environment: 'stg01' } });
    renderPage();

    const provenance = screen.getByRole('region', { name: 'Incident provenance' });
    expect(within(provenance).getByText('Telemetry-detected incident')).toBeInTheDocument();
    expect(within(provenance).getByText('instance: signal-local-stg01')).toBeInTheDocument();
    expect(within(provenance).getByText('environment: stg01')).toBeInTheDocument();
    expect(
      within(provenance).getByText('sources: cloudwatch, prometheus, eks')
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Advisory response plan · no telemetry corroboration')
    ).not.toBeInTheDocument();
  });

  it('warns that a UI UserReport is manual workflow content rather than outage proof', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        event_count: 1,
        sources: ['ui'],
        origin: { channel: 'ui', reporter: 'admin@aziron.com' },
        events: [{ event_type: 'UserReport', source: 'ui' }],
        evidence: [
          {
            provider: 'prometheus',
            status: 'success',
            result: { metadata: { results_count: 0 }, series: [] },
          },
        ],
      },
    });
    renderPage();

    const provenance = screen.getByRole('region', { name: 'Incident provenance' });
    expect(
      within(provenance).getByText('Manually declared · not telemetry-detected')
    ).toBeInTheDocument();
    expect(
      within(provenance).getByText(/does not prove that an outage occurred/i)
    ).toBeInTheDocument();
    expect(
      within(provenance).getByText('evidence: 0 corroborating of 1 provider records')
    ).toBeInTheDocument();
    const disclosure = screen
      .getByText('Advisory response plan · no telemetry corroboration')
      .closest('details');
    expect(disclosure).not.toHaveAttribute('open');
    fireEvent.click(disclosure.querySelector('summary'));
    expect(disclosure).toHaveAttribute('open');
  });

  it('distinguishes a manual declaration that later gained telemetry', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        sources: ['ui', 'grafana'],
        origin: { channel: 'ui', reporter: 'admin@aziron.com' },
      },
    });
    renderPage();

    const provenance = screen.getByRole('region', { name: 'Incident provenance' });
    expect(
      within(provenance).getByText('Manually declared · telemetry attached')
    ).toBeInTheDocument();
    expect(within(provenance).getByText(/system events from grafana/i)).toBeInTheDocument();
  });

  it('labels synthetic incidents as excluded from live KPIs', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        data_origin: 'synthetic',
        jira: { key: 'OPS-4800', simulated: true },
        events: [{ id: 'legacy-shaped-event' }],
      },
    });
    renderPage();
    expect(screen.getByText('Synthetic · excluded from live KPIs')).toBeInTheDocument();
    expect(
      screen.getByText('Synthetic lab incident · not live operational data')
    ).toBeInTheDocument();
  });

  it('marks a simulated-delivery legacy record without durable event identity as unverified', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        jira: { key: 'OPS-4801', simulated: true },
        events: [{ id: 'legacy-1', resource: 'Signal-Demo' }],
      },
    });
    renderPage();

    const provenance = screen.getByRole('region', { name: 'Incident provenance' });
    expect(
      within(provenance).getByText('Legacy record · provenance unverified')
    ).toBeInTheDocument();
    expect(within(provenance).getByText(/source labels alone cannot prove/i)).toBeInTheDocument();
    expect(screen.getAllByText('Legacy record · provenance unverified')).toHaveLength(2);
    expect(screen.queryByText('Synthetic · excluded from live KPIs')).not.toBeInTheDocument();
  });

  it('does not let a simulated Jira delivery override durable telemetry provenance', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        jira: { key: 'OPS-4802', simulated: true },
        events: [
          { id: 'evt-1', external_id: 'grafana-alert-1', fingerprint: 'alert-fingerprint-1' },
        ],
      },
    });
    renderPage();

    const provenance = screen.getByRole('region', { name: 'Incident provenance' });
    expect(within(provenance).getByText('Telemetry-detected incident')).toBeInTheDocument();
    expect(
      within(provenance).getByText(/received from cloudwatch, prometheus, eks/i)
    ).toBeInTheDocument();
    expect(screen.queryByText('Legacy record · provenance unverified')).not.toBeInTheDocument();
    expect(
      screen.getAllByText(/OPS-4802/).every((badge) => badge.textContent.includes('simulated'))
    ).toBe(true);
  });

  it('shows the suggested-owner hint when present', () => {
    setHook({ incident: { ...BASE_INCIDENT, suggested_owner: 'orders-team' } });
    renderPage();
    expect(screen.getByText(/orders-team/)).toBeInTheDocument();
  });

  it('retrieves the postmortem through the authenticated hook instead of a plain link', () => {
    const loadPostmortem = vi.fn();
    setHook({ incident: BASE_INCIDENT, loadPostmortem, postmortem: '# Incident INC-1' });
    renderPage();
    expect(screen.queryByRole('link', { name: /postmortem/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /postmortem/i }));

    expect(loadPostmortem).toHaveBeenCalledOnce();
    expect(screen.getByText('# Incident INC-1')).toBeInTheDocument();
    expect(screen.getByText(/authenticated Signal gateway/i)).toBeInTheDocument();
  });

  it('calls ack() when the Ack button is clicked', () => {
    const ack = vi.fn();
    setHook({ incident: BASE_INCIDENT, ack });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /^ack$/i }));
    expect(ack).toHaveBeenCalled();
  });

  it('shows the acked badge and hides the Ack button when acked_by is set', () => {
    setHook({ incident: { ...BASE_INCIDENT, acked_by: 'nina@aziro.com' } });
    renderPage();
    expect(screen.getByText(/acked ·/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^ack$/i })).not.toBeInTheDocument();
  });

  it('disables Ack while an ack is pending', () => {
    setHook({ incident: BASE_INCIDENT, pendingAction: 'ack' });
    renderPage();
    expect(screen.getByRole('button', { name: /^ack$/i })).toBeDisabled();
  });

  it('attempts evidence-gated resolution from an explicit confirmation dialog', async () => {
    const resolve = vi.fn().mockResolvedValue({ ok: true });
    setHook({ incident: BASE_INCIDENT, resolve });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /resolve/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Resolution evidence gate');
    expect(resolve).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /attempt evidence-gated resolve/i }));
    await waitFor(() => expect(resolve).toHaveBeenCalled());
  });

  it('reveals an auditable override only after normal resolution is blocked', async () => {
    const resolve = vi.fn().mockResolvedValue({ ok: false, blocked: true });
    const overrideResolve = vi.fn().mockResolvedValue({ ok: true });
    setHook({
      incident: BASE_INCIDENT,
      resolve,
      overrideResolve,
      resolutionGate: {
        status: 'blocked',
        can_resolve: false,
        override_allowed: true,
        reason: 'recovery is not corroborated',
        checks: [
          {
            id: 'service-up',
            title: 'Service availability',
            status: 'missing',
            detail: 'no recovery query result was recorded',
          },
        ],
      },
    });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /^resolve$/i }));
    expect(screen.queryByLabelText('Override reason')).not.toBeInTheDocument();
    expect(screen.getByText('Service availability')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /attempt evidence-gated resolve/i }));
    await waitFor(() => expect(screen.getByLabelText('Override reason')).toBeInTheDocument());

    const overrideButton = screen.getByRole('button', { name: /resolve with override/i });
    expect(overrideButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Override reason'), {
      target: { value: 'Recovery telemetry unavailable during customer-confirmed recovery' },
    });
    fireEvent.click(overrideButton);
    await waitFor(() =>
      expect(overrideResolve).toHaveBeenCalledWith(
        'Recovery telemetry unavailable during customer-confirmed recovery'
      )
    );
    expect(resolve).toHaveBeenCalled();
  });

  it('hides the Resolve button once the incident is RESOLVED', () => {
    setHook({ incident: { ...BASE_INCIDENT, state: 'RESOLVED' } });
    renderPage();
    expect(screen.queryByRole('button', { name: /resolve/i })).not.toBeInTheDocument();
  });

  it('separates resolved workflow state from an inconclusive recovery verdict and requires a reopen reason', async () => {
    const reopen = vi.fn().mockResolvedValue({ ok: true });
    setHook({
      incident: { ...BASE_INCIDENT, state: 'RESOLVED' },
      responsePlan: {
        id: 'INC-1-R003',
        revision: 3,
        resolution_assessment: {
          status: 'inconclusive',
          recommendation: 'recommend_reopen',
          summary: 'Recovery could not be corroborated.',
          generated_at: '2026-07-15T10:00:00Z',
          valid_until: '2099-07-15T10:30:00Z',
          supporting_evidence_refs: [],
          contradicting_evidence_refs: [],
          missing_evidence: ['current workload metrics'],
          planner: 'signal-resolution-assurance',
          planner_version: '1.0.0',
        },
      },
      reopen,
    });
    renderPage();

    expect(screen.getByLabelText('Workflow state: RESOLVED')).toBeInTheDocument();
    expect(screen.getByLabelText('Recovery assurance: Recovery inconclusive')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reopen for investigation/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Workflow state is resolved');

    const submit = screen.getByRole('button', { name: /^reopen incident$/i });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Reopen reason'), {
      target: { value: 'Current workload metrics contradict the manual closure' },
    });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(reopen).toHaveBeenCalledWith('Current workload metrics contradict the manual closure')
    );
  });

  it('does not offer reopen when a current assessment has cited recovery proof', () => {
    setHook({
      incident: { ...BASE_INCIDENT, state: 'RESOLVED' },
      responsePlan: {
        id: 'INC-1-R004',
        revision: 4,
        resolution_assessment: {
          status: 'verified',
          recommendation: 'remain_resolved',
          summary: 'Recovery is corroborated by the original alert lifecycle.',
          generated_at: '2026-07-15T10:00:00Z',
          valid_until: '2099-07-15T10:30:00Z',
          supporting_evidence_refs: ['event:resolved-1'],
          planner: 'signal-resolution-assurance',
          planner_version: '1.0.0',
        },
      },
    });
    renderPage();

    expect(screen.getByLabelText('Recovery assurance: Recovery verified')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /reopen for investigation/i })
    ).not.toBeInTheDocument();
  });

  it('fails closed for an unknown recovery-assessment status', () => {
    setHook({
      incident: { ...BASE_INCIDENT, state: 'RESOLVED' },
      responsePlan: {
        id: 'INC-1-R005',
        revision: 5,
        resolution_assessment: {
          status: 'future_magic_status',
          summary: 'A future backend returned an unsupported status.',
          supporting_evidence_refs: ['event:1'],
        },
      },
    });
    renderPage();

    expect(
      screen.getByLabelText('Recovery assurance: Recovery verification unknown')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reopen for investigation/i })).toBeInTheDocument();
  });

  it('does not expose reopen controls to a viewer', () => {
    mocks.role = 'viewer';
    setHook({
      incident: { ...BASE_INCIDENT, state: 'RESOLVED' },
      responsePlan: {
        id: 'INC-1-R003',
        revision: 3,
        resolution_assessment: { status: 'contradicted', summary: 'Recovery failed.' },
      },
    });
    renderPage();

    expect(
      screen.queryByRole('button', { name: /reopen for investigation/i })
    ).not.toBeInTheDocument();
  });

  it('shows a change-aware recommendation without an infrastructure mutation control', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        change_anchor: {
          ref: 'v123',
          kind: 'deploy',
          service: 'orders-api',
          at: '2026-07-03T09:00:00Z',
        },
        rca: { confidence: 92 },
      },
    });
    renderPage();
    expect(screen.getByText(/Review change v123 on orders-api/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /rollback/i })).not.toBeInTheDocument();
  });

  it('never shows restart or scale controls', () => {
    setHook({
      incident: { ...BASE_INCIDENT, state: 'OPEN' },
    });
    renderPage();
    expect(screen.queryByRole('button', { name: /restart pods/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /scale/i })).not.toBeInTheDocument();
  });

  it('links to an owned runbook when present', () => {
    setHook({ incident: { ...BASE_INCIDENT, runbook_url: 'https://runbooks.example/inc-1' } });
    renderPage();
    expect(screen.getByRole('link', { name: /open runbook/i })).toHaveAttribute(
      'href',
      'https://runbooks.example/inc-1'
    );
  });

  it('keeps viewer access read-only', () => {
    mocks.role = 'viewer';
    setHook({ incident: BASE_INCIDENT });
    renderPage();
    expect(screen.getByText('Read-only access')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^ack$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /resolve/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^assign$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add note/i })).not.toBeInTheDocument();
  });

  it('lets responders assign the incident owner', () => {
    const assign = vi.fn().mockResolvedValue(true);
    setHook({ incident: BASE_INCIDENT, assign });
    renderPage();
    fireEvent.change(screen.getByLabelText('Assign owner'), {
      target: { value: 'orders-oncall' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^assign$/i }));
    expect(assign).toHaveBeenCalledWith('orders-oncall');
  });

  it('lets responders add an operator note and renders existing notes', async () => {
    const addNote = vi.fn().mockResolvedValue(true);
    setHook({
      incident: {
        ...BASE_INCIDENT,
        notes: [{ by: 'nina@aziro.com', at: '2026-07-03T09:21:00Z', text: 'Rollback ready' }],
      },
      addNote,
    });
    renderPage();
    expect(screen.getByText('Rollback ready')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Add operator note'), {
      target: { value: 'Deploy owner notified' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add note/i }));
    expect(addNote).toHaveBeenCalledWith('Deploy owner notified');
  });

  it('wires evidence refresh to responders and structured evidence into the RCA panel', () => {
    const refreshEvidence = vi.fn();
    const evidence = [{ id: 'evd-1', provider: 'prometheus', status: 'ok' }];
    setHook({ incident: { ...BASE_INCIDENT, evidence }, refreshEvidence });
    renderPage();
    expect(mocks.rcaPanelProps).toMatchObject({
      incident: expect.objectContaining({ evidence }),
      canRefresh: true,
      refreshing: false,
    });
    mocks.rcaPanelProps.onRefresh();
    expect(refreshEvidence).toHaveBeenCalled();
  });

  it('shows an inline action-error banner when the hook reports one', () => {
    setHook({ incident: BASE_INCIDENT, actionError: 'rollback refused' });
    renderPage();
    expect(screen.getByText('rollback refused')).toBeInTheDocument();
  });

  it('renders recorded action status entries', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        actions: [{ name: 'rollback', status: 'verifying', verify_by: '2026-07-03T09:05:00Z' }],
      },
    });
    renderPage();
    expect(screen.getByText(/rollback: verifying/)).toBeInTheDocument();
  });

  it('renders the stat strip from incident fields', () => {
    setHook({ incident: BASE_INCIDENT });
    renderPage();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('RCA claim')).toBeInTheDocument();
    expect(screen.getByText('unverified')).toHaveClass('text-amber-600');
    expect(screen.getByText(/60%/)).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('uses one evidence-resolved RCA verdict for the stat strip and both RCA panels', () => {
    const incident = {
      ...BASE_INCIDENT,
      evidence: [{ id: 'metric-1', provider: 'prometheus', status: 'ok' }],
    };
    const responsePlan = {
      diagnostic_assessment: {
        status: 'supported',
        required_checks: 1,
        supporting_checks: 1,
        contradicting_checks: 0,
        supporting_evidence_refs: ['evidence:metric-1'],
        contradicting_evidence_refs: [],
        missing_evidence: [],
        checks: [
          {
            id: 'error-ratio',
            status: 'evaluated',
            classification: 'supporting',
            supporting_evidence_refs: ['evidence:metric-1'],
            missing_evidence: [],
          },
        ],
      },
    };
    setHook({ incident, responsePlan });
    renderPage();

    expect(mocks.aiIncidentCommandProps.claimVerdict).toBe('supported');
    expect(mocks.rcaPanelProps.claimVerdict).toBe('supported');
    expect(screen.getByText('supported')).toHaveClass('text-emerald-600');
    expect(screen.getByText('model score 60%')).toBeInTheDocument();
  });

  it('downgrades an asserted supported RCA to candidate everywhere when a citation is unresolved', () => {
    const responsePlan = {
      diagnostic_assessment: {
        status: 'supported',
        required_checks: 1,
        supporting_checks: 1,
        contradicting_checks: 0,
        supporting_evidence_refs: ['evidence:not-loaded'],
        contradicting_evidence_refs: [],
        missing_evidence: [],
        checks: [
          {
            id: 'error-ratio',
            status: 'evaluated',
            classification: 'supporting',
            supporting_evidence_refs: ['evidence:not-loaded'],
            missing_evidence: [],
          },
        ],
      },
    };
    setHook({ incident: BASE_INCIDENT, responsePlan });
    renderPage();

    expect(mocks.aiIncidentCommandProps.claimVerdict).toBe('candidate');
    expect(mocks.rcaPanelProps.claimVerdict).toBe('candidate');
    expect(screen.getByText('candidate')).toHaveClass('text-amber-600');
    expect(screen.getByText('candidate')).not.toHaveClass('text-emerald-600');
  });

  it('lists similar past incidents with a working link to each one', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        similar: [
          { id: 'INC-9', title: 'checkout errors', score: 0.87, outcome: 'rolled back deploy' },
        ],
      },
    });
    renderPage();
    const link = screen.getByText(/checkout errors/).closest('a');
    expect(link).toHaveAttribute('href', '/signal/incidents/INC-9');
    expect(screen.getByText('rolled back deploy')).toBeInTheDocument();
  });

  it('omits the similar-incidents panel when there are none', () => {
    setHook({ incident: { ...BASE_INCIDENT, similar: [] } });
    renderPage();
    expect(screen.queryByText('Similar past incidents')).not.toBeInTheDocument();
  });

  it('renders lifecycle transitions when present', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        lifecycle: [
          { from: 'OPEN', to: 'QUIET', why: 'no new events for 5m', at: '2026-07-03T09:10:00Z' },
        ],
      },
    });
    renderPage();
    expect(screen.getByText(/OPEN → QUIET/)).toBeInTheDocument();
    expect(screen.getByText(/no new events for 5m/)).toBeInTheDocument();
  });

  it('renders the jira ticket body and comments when present', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        jira: { key: 'OPS-1', body: 'root cause summary', comments: ['comment one'] },
      },
    });
    renderPage();
    expect(screen.getByText(/root cause summary/)).toBeInTheDocument();
    expect(screen.getByText(/comment one/)).toBeInTheDocument();
  });

  it('shows "No ticket." when the incident has no jira ticket', () => {
    setHook({ incident: { ...BASE_INCIDENT, jira: null } });
    renderPage();
    expect(screen.getByText('No ticket.')).toBeInTheDocument();
  });

  it('passes the incident and its sub-fields down to the stubbed StateStepper, CorrelationTimeline, RcaPanel and AgentLoop', () => {
    const incident = {
      ...BASE_INCIDENT,
      events: [{ id: 'e1', event_type: 'HighCPU' }],
      agent_loop: [{ title: 'step one' }],
    };
    setHook({ incident });
    renderPage();
    expect(mocks.stateStepperProps.incident).toEqual(incident);
    expect(mocks.correlationTimelineProps.events).toEqual(incident.events);
    expect(mocks.rcaPanelProps.incident).toEqual(incident);
    expect(mocks.rcaPanelProps.claimVerdict).toBe('unverified');
    expect(mocks.rcaPanelProps.canRefresh).toBe(true);
    expect(mocks.agentLoopProps.steps).toEqual(incident.agent_loop);
    expect(mocks.aiIncidentCommandProps.incident).toEqual(incident);
    expect(mocks.aiIncidentCommandProps.claimVerdict).toBe('unverified');
  });

  it('passes the authoritative response plan and review controls into AI incident command', () => {
    const refreshResponsePlan = vi.fn();
    const reviewResponseDecision = vi.fn();
    const responsePlan = { id: 'INC-1-R001', revision: 1 };
    const history = [{ id: 'INC-1-R000' }];
    setHook({
      incident: BASE_INCIDENT,
      responsePlan,
      responsePlanHistory: history,
      refreshResponsePlan,
      reviewResponseDecision,
    });
    renderPage();

    expect(mocks.aiIncidentCommandProps).toMatchObject({
      incident: BASE_INCIDENT,
      responsePlan,
      responsePlanHistory: history,
      canRespond: true,
      onRefresh: refreshResponsePlan,
      onReview: reviewResponseDecision,
    });
  });

  it('passes the independent decision-pack state and responder refresh into AI incident command', () => {
    const refreshDecisionPack = vi.fn();
    const decisionPack = { id: 'INC-1-DP002', revision: 2, preview: false, shadow: true };
    const history = [{ id: 'INC-1-DP001', revision: 1 }];
    const decisionPackError = new Error('latest refresh failed');
    setHook({
      incident: BASE_INCIDENT,
      decisionPack,
      decisionPackHistory: history,
      decisionPackError,
      refreshDecisionPack,
      pendingAction: 'decision-pack',
    });
    renderPage();

    expect(mocks.aiIncidentCommandProps).toMatchObject({
      decisionPack,
      decisionPackHistory: history,
      decisionPackError,
      canRespond: true,
      onRefreshDecisionPack: refreshDecisionPack,
      pendingAction: 'decision-pack',
    });
  });

  it('wires the independent learning state and responder-only recording action', () => {
    const learning = { status: 'missing', knowledgeGap: true, priorCases: [], questions: [] };
    const learningError = new Error('learning degraded');
    const recordResolutionOutcome = vi.fn();
    const reloadResolutionLearning = vi.fn();
    setHook({
      incident: BASE_INCIDENT,
      resolutionLearning: learning,
      resolutionLearningError: learningError,
      recordResolutionOutcome,
      reloadResolutionLearning,
      pendingAction: 'resolution-learning',
    });
    renderPage();

    expect(mocks.resolutionLearningCardProps).toMatchObject({
      incident: BASE_INCIDENT,
      learning,
      error: learningError,
      canRecord: true,
      onRetry: reloadResolutionLearning,
      onRecord: recordResolutionOutcome,
      pending: true,
    });

    mocks.role = 'viewer';
    renderPage();
    expect(mocks.resolutionLearningCardProps.canRecord).toBe(false);
  });
});
