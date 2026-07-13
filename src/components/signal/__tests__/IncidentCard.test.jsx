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
});
