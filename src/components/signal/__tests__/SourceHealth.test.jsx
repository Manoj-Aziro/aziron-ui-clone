import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import SourceHealth from '../SourceHealth';

describe('SourceHealth', () => {
  afterEach(() => vi.useRealTimers());

  it('shows an operational empty state when no sources are registered', () => {
    render(<SourceHealth />);
    expect(
      screen.getByText('No telemetry sources are registered for this environment.')
    ).toBeInTheDocument();
  });

  it('honors explicit backend status and accepted/rejected counts', () => {
    render(
      <SourceHealth
        sources={[
          {
            key: 'prometheus',
            state: 'rejecting',
            accepted: 42,
            rejected: 3,
            last_accepted: '2026-07-14T12:00:00Z',
          },
        ]}
      />
    );
    expect(screen.getByText('Prometheus')).toBeInTheDocument();
    expect(screen.getByText(/42 accepted · 3 rejected/)).toBeInTheDocument();
    expect(screen.getByText('rejecting')).toBeInTheDocument();
  });

  it('derives receiving, idle, and stale truthfully for legacy snapshots', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-14T12:10:00Z'));
    render(
      <SourceHealth
        sources={{
          cloudwatch: {
            count: 5,
            last_seen: '2026-07-14T12:09:00Z',
            expected_cadence_seconds: 120,
          },
          jira: { count: 2, last_seen: '2026-07-14T12:06:00Z', expected_cadence_seconds: 120 },
          jenkins: { count: 1, last_seen: '2026-07-14T11:00:00Z', expected_cadence_seconds: 120 },
        }}
      />
    );
    expect(screen.getByText('receiving')).toBeInTheDocument();
    expect(screen.getByText('idle')).toBeInTheDocument();
    expect(screen.getByText('stale')).toBeInTheDocument();
  });

  it('distinguishes disabled, unconfigured, and never-seen sources', () => {
    render(
      <SourceHealth
        sources={{
          cloudwatch: { enabled: false },
          grafana: { configured: false },
          jenkins: { enabled: true, configured: true },
        }}
      />
    );
    expect(screen.getByText('disabled')).toBeInTheDocument();
    expect(screen.getByText('unconfigured')).toBeInTheDocument();
    expect(screen.getByText('never seen')).toBeInTheDocument();
  });
});
