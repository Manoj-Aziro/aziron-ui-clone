import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import IncidentCard from '../IncidentCard';

const baseIncident = {
  id: 'INC-2026-1001',
  severity: 'critical',
  state: 'OPEN',
  title: 'Database connection pool exhaustion — orders-db',
  service: 'orders-db',
  event_count: 106,
  suppressed_count: 104,
  opened_at: '2026-07-03T00:00:00Z',
};

function renderCard(incident) {
  return render(
    <MemoryRouter>
      <IncidentCard incident={incident} />
    </MemoryRouter>
  );
}

describe('IncidentCard', () => {
  it('links to the incident detail route', () => {
    renderCard(baseIncident);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/signal/incidents/INC-2026-1001');
  });

  it('renders severity, state, title, service, and event counts', () => {
    renderCard(baseIncident);
    expect(screen.getByText('P1')).toBeInTheDocument(); // critical -> P1
    expect(screen.getByText('OPEN')).toBeInTheDocument();
    expect(screen.getByText(baseIncident.title)).toBeInTheDocument();
    expect(screen.getByText('orders-db')).toBeInTheDocument();
    expect(screen.getByText('106')).toBeInTheDocument();
    expect(screen.getByText('104')).toBeInTheDocument();
  });

  it('renders a reopen count suffix when the incident has been reopened', () => {
    renderCard({ ...baseIncident, reopen_count: 1 });
    expect(screen.getByText(/×2/)).toBeInTheDocument();
  });

  it('renders source chips when sources are present', () => {
    renderCard({ ...baseIncident, sources: ['cloudwatch', 'fluentbit'] });
    expect(screen.getByText('CloudWatch')).toBeInTheDocument();
    expect(screen.getByText('FluentBit')).toBeInTheDocument();
  });

  it('renders no source chips when sources is empty/absent', () => {
    renderCard(baseIncident);
    expect(screen.queryByText('CloudWatch')).not.toBeInTheDocument();
  });

  it('marks synthetic incidents as test data regardless of their sources', () => {
    renderCard({
      ...baseIncident,
      data_origin: 'synthetic',
      origin: { channel: 'ui', reporter: 'admin@example.com' },
      jira: { key: 'OPS-4800', simulated: true },
      sources: ['ui', 'grafana'],
      events: [{ id: 'legacy-shaped-event' }],
    });
    expect(screen.getByLabelText('Incident provenance: Synthetic test')).toHaveTextContent(
      'not live incident data'
    );
  });

  it('marks legacy simulated-delivery records without durable event identity as unverified', () => {
    renderCard({
      ...baseIncident,
      jira: { key: 'OPS-4801', simulated: true },
      sources: ['grafana', 'fluentbit'],
      events: [{ id: 'legacy-1', resource: 'Signal-Demo' }],
    });
    expect(screen.getByLabelText('Incident provenance: Legacy record')).toHaveTextContent(
      'provenance unverified'
    );
    expect(screen.queryByLabelText('Incident provenance: Synthetic test')).not.toBeInTheDocument();
  });

  it('does not let a simulated Jira delivery override durable telemetry provenance', () => {
    renderCard({
      ...baseIncident,
      jira: { key: 'OPS-4802', simulated: true },
      sources: ['grafana', 'fluentbit'],
      events: [{ id: 'evt-1', external_id: 'grafana-alert-1', fingerprint: 'alert-fingerprint-1' }],
    });
    expect(screen.getByLabelText('Incident provenance: Telemetry / system')).toBeInTheDocument();
    expect(screen.queryByLabelText('Incident provenance: Legacy record')).not.toBeInTheDocument();
  });

  it('marks a declared incident as manual when telemetry is not verified', () => {
    renderCard({
      ...baseIncident,
      origin: { channel: 'ui', reporter: 'admin@example.com' },
      sources: ['ui'],
    });
    expect(screen.getByLabelText('Incident provenance: Manual declaration')).toHaveTextContent(
      'telemetry not verified'
    );
  });

  it('treats an incident with only human intake sources as manual', () => {
    renderCard({ ...baseIncident, sources: ['slack', 'jira'] });
    expect(screen.getByLabelText('Incident provenance: Manual declaration')).toBeInTheDocument();
  });

  it('marks an incident from known operational sources as telemetry/system sourced', () => {
    renderCard({ ...baseIncident, sources: ['grafana', 'fluentbit'] });
    expect(screen.getByLabelText('Incident provenance: Telemetry / system')).toHaveTextContent(
      'detected from an operational source'
    );
  });

  it('uses the same telemetry vocabulary as the incident detail view', () => {
    renderCard({ ...baseIncident, sources: ['pulse', 'tempo', 'go-mcp'] });
    expect(screen.getByLabelText('Incident provenance: Telemetry / system')).toBeInTheDocument();
  });

  it('marks a declared incident with operational sources as mixed', () => {
    renderCard({
      ...baseIncident,
      origin: { channel: 'ui', reporter: 'admin@example.com' },
      sources: ['ui', 'grafana'],
    });
    expect(screen.getByLabelText('Incident provenance: Manual + telemetry')).toHaveTextContent(
      'human declaration with system signals'
    );
  });

  it('does not guess when an incident has no recognized source or declaration', () => {
    const { rerender } = renderCard({ ...baseIncident, sources: ['custom-source'] });
    expect(screen.getByLabelText('Incident provenance: Provenance unknown')).toHaveTextContent(
      'origin could not be verified'
    );

    rerender(
      <MemoryRouter>
        <IncidentCard incident={baseIncident} />
      </MemoryRouter>
    );
    expect(screen.getByLabelText('Incident provenance: Provenance unknown')).toBeInTheDocument();
  });

  it('renders the Jira ticket key with a simulated marker', () => {
    renderCard({ ...baseIncident, jira: { key: 'OPS-4801', simulated: true } });
    expect(screen.getByText(/OPS-4801/)).toBeInTheDocument();
    expect(screen.getByText(/· sim/)).toBeInTheDocument();
  });

  it('renders the Jira ticket key without the simulated marker when not simulated', () => {
    renderCard({ ...baseIncident, jira: { key: 'OPS-4801', simulated: false } });
    expect(screen.getByText('OPS-4801')).toBeInTheDocument();
  });

  it('renders RCA confidence, pending in amber and complete in emerald tone classes', () => {
    const { rerender } = render(
      <MemoryRouter>
        <IncidentCard incident={{ ...baseIncident, rca: { confidence: 92, pending: false } }} />
      </MemoryRouter>
    );
    expect(screen.getByText('RCA 92%')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <IncidentCard incident={{ ...baseIncident, rca: { confidence: 40, pending: true } }} />
      </MemoryRouter>
    );
    expect(screen.getByText(/RCA 40%.*pending/)).toBeInTheDocument();
  });

  it('renders neither the Jira nor RCA footer row when both are absent', () => {
    renderCard(baseIncident);
    expect(screen.queryByText(/RCA/)).not.toBeInTheDocument();
  });

  it('defaults missing event/suppressed counts to 0', () => {
    renderCard({ id: 'INC-2', severity: 'P2', state: 'FORMING', title: 't', service: 's' });
    expect(screen.getAllByText('0')).toHaveLength(2);
  });
  it('renders the compact Atlas code-verdict badge when the list payload carries it', () => {
    renderCard({
      ...baseIncident,
      rca: { confidence: 66, pending: false, code_verdict: 'change_no_intersection' },
    });
    expect(screen.getByText('CODE ✗')).toBeInTheDocument();

    renderCard({
      ...baseIncident,
      id: 'INC-3',
      rca: { confidence: 91, pending: false, code_verdict: 'change_intersects' },
    });
    expect(screen.getByText('CODE ✓')).toBeInTheDocument();
  });

  it('renders no verdict badge when the payload has no code_verdict', () => {
    renderCard({ ...baseIncident, rca: { confidence: 92, pending: false } });
    expect(screen.queryByText(/CODE [✓✗]/)).not.toBeInTheDocument();
  });
});
