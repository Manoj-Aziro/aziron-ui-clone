import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useSignalIncidentDetail: vi.fn(),
  stateStepperProps: null,
  correlationTimelineProps: null,
  rcaPanelProps: null,
  agentLoopProps: null,
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useParams: () => ({ id: 'INC-1' }) };
});

vi.mock('@/pages/Signal/hooks/useSignalIncidentDetail', () => ({
  useSignalIncidentDetail: (id) => mocks.useSignalIncidentDetail(id),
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
    postmortemUrl: '/api/v1/signal/incidents/INC-1/postmortem',
    runAction: vi.fn(),
    ack: vi.fn(),
    resolve: vi.fn(),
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
    mocks.stateStepperProps = null;
    mocks.correlationTimelineProps = null;
    mocks.rcaPanelProps = null;
    mocks.agentLoopProps = null;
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

  it('shows the suggested-owner hint when present', () => {
    setHook({ incident: { ...BASE_INCIDENT, suggested_owner: 'orders-team' } });
    renderPage();
    expect(screen.getByText(/orders-team/)).toBeInTheDocument();
  });

  it('links the Postmortem button to the backend-resolved URL', () => {
    setHook({ incident: BASE_INCIDENT });
    renderPage();
    const link = screen.getByRole('link', { name: /postmortem/i });
    expect(link.getAttribute('href')).toContain('/api/v1/signal/incidents/INC-1/postmortem');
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

  it('calls resolve() from the Resolve button', () => {
    const resolve = vi.fn();
    setHook({ incident: BASE_INCIDENT, resolve });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /resolve/i }));
    expect(resolve).toHaveBeenCalled();
  });

  it('hides the Resolve button once the incident is RESOLVED', () => {
    setHook({ incident: { ...BASE_INCIDENT, state: 'RESOLVED' } });
    renderPage();
    expect(screen.queryByRole('button', { name: /resolve/i })).not.toBeInTheDocument();
  });

  it('shows the rollback action for a high-confidence RCA with a change anchor, wired to runAction', () => {
    const runAction = vi.fn();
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
      runAction,
    });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /rollback v123/i }));
    expect(runAction).toHaveBeenCalledWith('rollback');
  });

  it('does not show the rollback action when the RCA confidence is below 90', () => {
    setHook({
      incident: {
        ...BASE_INCIDENT,
        change_anchor: {
          ref: 'v123',
          kind: 'deploy',
          service: 'orders-api',
          at: '2026-07-03T09:00:00Z',
        },
        rca: { confidence: 60 },
      },
    });
    renderPage();
    expect(screen.queryByRole('button', { name: /rollback/i })).not.toBeInTheDocument();
  });

  it('shows restart/scale actions for a non-resolved, non-forming incident, wired to runAction', () => {
    const runAction = vi.fn();
    setHook({ incident: { ...BASE_INCIDENT, state: 'OPEN' }, runAction });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /restart pods/i }));
    fireEvent.click(screen.getByRole('button', { name: /scale \+2/i }));
    expect(runAction).toHaveBeenCalledWith('restart');
    expect(runAction).toHaveBeenCalledWith('scale');
  });

  it('hides restart/scale actions for a FORMING incident', () => {
    setHook({ incident: { ...BASE_INCIDENT, state: 'FORMING' } });
    renderPage();
    expect(screen.queryByRole('button', { name: /restart pods/i })).not.toBeInTheDocument();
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
    expect(screen.getByText(/60%/)).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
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
    expect(mocks.agentLoopProps.steps).toEqual(incident.agent_loop);
  });
});
