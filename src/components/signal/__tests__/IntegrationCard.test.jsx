import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    updateIntegration: vi.fn(),
    testIntegration: vi.fn(),
    integrationSetup: vi.fn(),
    catalog: vi.fn(),
  },
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import IntegrationCard from '../IntegrationCard';

function renderCard({ state, enabled = true, stats, health = {} }) {
  return render(
    <IntegrationCard
      source={{
        key: 'prometheus',
        name: 'Prometheus',
        enabled,
        description: 'Alertmanager source',
        health: state ? { key: 'prometheus', state, enabled, ...health } : null,
      }}
      stats={stats}
      readOnly
    />
  );
}

describe('IntegrationCard', () => {
  it('shows health and catalog while hiding admin mutations', () => {
    render(
      <IntegrationCard
        source={{
          key: 'prometheus',
          name: 'Prometheus',
          enabled: true,
          description: 'Alertmanager source',
          has_token: true,
        }}
        readOnly
      />
    );

    expect(screen.getByRole('switch')).toBeDisabled();
    expect(screen.getByText('read only')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /incident types/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /setup & connect/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /send test event/i })).not.toBeInTheDocument();
  });

  it.each([
    ['receiving', 'receiving'],
    ['idle', 'idle'],
    ['stale', 'stale'],
    ['disabled', 'disabled'],
    ['unconfigured', 'unconfigured'],
    ['never_seen', 'never seen'],
    ['rejecting', 'rejecting'],
    ['degraded', 'degraded'],
  ])('renders the canonical %s source-health state', (state, label) => {
    renderCard({ state, enabled: state !== 'disabled' });
    expect(screen.getByText(new RegExp(`● ${label}`))).toBeInTheDocument();
  });

  it.each(['idle', 'stale', 'disabled'])(
    '%s never becomes receiving because counts exist',
    (state) => {
      renderCard({
        state,
        enabled: state !== 'disabled',
        stats: { count: 250, last_seen: '2026-07-15T09:00:00Z' },
        health: { accepted: 900, last_accepted: '2026-07-15T08:00:00Z' },
      });

      const status = screen.getByText(new RegExp(`● ${state}`));
      expect(status).toHaveTextContent('250 events');
      expect(status).not.toHaveTextContent('receiving');
    }
  );

  it('fails closed as degraded when source health is unavailable despite historical activity', () => {
    renderCard({
      stats: { count: 42, last_seen: '2026-07-15T09:00:00Z' },
    });

    const status = screen.getByText(/● degraded/);
    expect(status).toHaveTextContent('42 events');
    expect(screen.queryByText(/● receiving/)).not.toBeInTheDocument();
  });
});
