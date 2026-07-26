import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HygieneReport from '../HygieneReport';

describe('HygieneReport', () => {
  it('renders every empty-state message when hygiene is undefined', () => {
    render(<HygieneReport />);
    expect(
      screen.getByText('No findings yet — run a scenario from Overview or the simulator CLI first.')
    ).toBeInTheDocument();
    expect(screen.getByText(/0 distinct signatures over 0 ingested events/)).toBeInTheDocument();
    expect(screen.getByText('No alert signatures yet.')).toBeInTheDocument();
    expect(
      screen.getByText('None — every ≥5-occurrence signature opened or escalated at least once.')
    ).toBeInTheDocument();
    expect(screen.getByText('No flap suppressions recorded.')).toBeInTheDocument();
    expect(
      screen.getByText('Every source has contributed to at least one incident.')
    ).toBeInTheDocument();
    expect(screen.getByText(/0 alerts nobody would have acted on/)).toBeInTheDocument();
    expect(screen.getByText('Nothing expired in the buffer.')).toBeInTheDocument();
  });

  it('renders recommendations, numbered', () => {
    render(
      <HygieneReport
        hygiene={{ recommendations: ['Downgrade noisy alert X', 'Delete dead alert Y'] }}
      />
    );
    expect(screen.getByText('Downgrade noisy alert X')).toBeInTheDocument();
    expect(screen.getByText('Delete dead alert Y')).toBeInTheDocument();
  });

  it('renders the signature/ingested summary with formatted counts', () => {
    render(<HygieneReport hygiene={{ signatures: 42, ingested: 12345 }} />);
    expect(
      screen.getByText(/42 distinct signatures over 12,345 ingested events/)
    ).toBeInTheDocument();
  });

  it('renders the noisiest-signatures table with source chips and meter percentages', () => {
    const hygiene = {
      noisiest: [
        {
          signature: 'abc123',
          source: 'cloudwatch',
          event_type: 'HighCPU',
          service: 'orders-api',
          count: 480,
          pct_of_total: 42.567,
          last_seen: new Date(Date.now() - 60_000).toISOString(),
        },
        {
          signature: 'def456',
          source: 'customtool',
          event_type: 'LowDisk',
          service: 'orders-db',
          count: 1,
          pct_of_total: 0,
          last_seen: new Date(Date.now() - 60_000).toISOString(),
        },
      ],
    };
    render(<HygieneReport hygiene={hygiene} />);
    expect(screen.getByText('abc123…')).toBeInTheDocument();
    expect(screen.getByText('CloudWatch')).toBeInTheDocument();
    expect(screen.getByText('customtool')).toBeInTheDocument();
    expect(screen.getByText('HighCPU')).toBeInTheDocument();
    expect(screen.getByText('480')).toBeInTheDocument();
    expect(screen.getByText('42.6%')).toBeInTheDocument();
    expect(screen.getByText('0.0%')).toBeInTheDocument();
  });

  it('renders always-suppressed and flapping signatures', () => {
    const hygiene = {
      always_suppressed: [{ event_type: 'DiskWarn', service: 'orders-db', count: 12 }],
      flapping: [
        { event_type: 'FlapAlert', service: 'orders-api', flap_suppressions: 9, count: 30 },
      ],
    };
    render(<HygieneReport hygiene={hygiene} />);
    expect(screen.getByText('DiskWarn')).toBeInTheDocument();
    expect(screen.getByText('100% suppressed')).toBeInTheDocument();
    expect(screen.getByText('FlapAlert')).toBeInTheDocument();
    expect(screen.getByText('9')).toBeInTheDocument();
  });

  it('renders sources that never contributed to an incident', () => {
    const hygiene = {
      never_incident: [
        { source: 'grafana', count: 55, last_seen: new Date(Date.now() - 60_000).toISOString() },
      ],
    };
    render(<HygieneReport hygiene={hygiene} />);
    expect(screen.getByText('Grafana')).toBeInTheDocument();
    expect(screen.getByText(/55 events/)).toBeInTheDocument();
    // "review alert value" appears twice: once as the panel's static hint, and
    // once per row — assert both render rather than picking one arbitrarily.
    expect(screen.getAllByText('review alert value')).toHaveLength(2);
  });

  it('renders observed-only examples with the count hint', () => {
    const hygiene = {
      observed_only: {
        count: 3,
        examples: [{ event_type: 'InfoPing', service: 'orders-api', observed: 2, count: 5 }],
      },
    };
    render(<HygieneReport hygiene={hygiene} />);
    expect(screen.getByText(/3 alerts nobody would have acted on/)).toBeInTheDocument();
    expect(screen.getByText('InfoPing')).toBeInTheDocument();
  });
});
