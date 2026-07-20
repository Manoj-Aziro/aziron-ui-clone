import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import KpiRow from '../KpiRow';

describe('KpiRow', () => {
  it('renders the operator-first KPI set with safe empty values', () => {
    render(<KpiRow overview={null} />);
    expect(screen.getByText('Active P1 / P2')).toBeInTheDocument();
    expect(screen.getByText('Unacknowledged')).toBeInTheDocument();
    expect(screen.getByText('Unowned')).toBeInTheDocument();
    expect(screen.getByText('MTTA')).toBeInTheDocument();
    expect(screen.getByText('MTTR')).toBeInTheDocument();
    expect(screen.getByText('Alert rate')).toBeInTheDocument();
    expect(screen.getByText('Incident conversion')).toBeInTheDocument();
    expect(screen.getByText('Noise reduction')).toBeInTheDocument();
    expect(screen.getByText('RCA coverage')).toBeInTheDocument();
    expect(screen.getByText('SLO burn')).toBeInTheDocument();
    expect(screen.getAllByText('No preceding-window baseline')).toHaveLength(10);
  });

  it('formats windowed values, denominators, and preceding-window comparisons', () => {
    render(
      <KpiRow
        overview={{
          ingested: 120,
          suppressed: 90,
          open_incidents: 4,
          active_p1_p2: 2,
          unacknowledged: 3,
          unowned: 1,
          mtta_seconds: 300,
          mttr_seconds: 720,
          event_rate_per_hour: 5,
          incident_rate_per_hour: 0.5,
          incident_conversion_pct: 10,
          noise_reduction_pct: 75,
          rca_coverage_pct: 80,
          reporting_sources: 4,
          slo_burning_incidents: 1,
          previous_window: {
            active_p1_p2: 1,
            unacknowledged: 3,
            unowned: 2,
            mtta_seconds: 240,
            mttr_seconds: 900,
            event_rate_per_hour: 4,
            incident_conversion_pct: 8,
            noise_reduction_pct: 70,
            rca_coverage_pct: 60,
            slo_burning_incidents: 0,
          },
        }}
      />
    );

    expect(screen.getByText('5m')).toBeInTheDocument();
    expect(screen.getByText('12m')).toBeInTheDocument();
    expect(screen.getByText('120 accepted in this window')).toBeInTheDocument();
    expect(screen.getByText('90 of 120 alerts suppressed')).toBeInTheDocument();
    expect(screen.getAllByText('+1 vs preceding window')).toHaveLength(2);
    expect(screen.getByText('−1 vs preceding window')).toBeInTheDocument();
    expect(screen.getByText('+5.0 points vs preceding window')).toBeInTheDocument();
    expect(screen.getByText('+20.0 points vs preceding window')).toBeInTheDocument();
    expect(screen.getAllByText('No change vs preceding window')).toHaveLength(1);
  });
});
