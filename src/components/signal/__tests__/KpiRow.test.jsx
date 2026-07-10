import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import KpiRow from '../KpiRow';

describe('KpiRow', () => {
  it('renders all five KPI cards with — placeholders when overview is null', () => {
    render(<KpiRow overview={null} />);
    expect(screen.getByText('Alerts ingested')).toBeInTheDocument();
    expect(screen.getByText('Noise reduction')).toBeInTheDocument();
    expect(screen.getByText('Incidents')).toBeInTheDocument();
    expect(screen.getByText('MTTR')).toBeInTheDocument();
    expect(screen.getByText('RCA confidence')).toBeInTheDocument();
    // MTTR and RCA confidence render — when the engine hasn't produced a value yet.
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.getByText('0.0%')).toBeInTheDocument(); // noise reduction defaults to 0
  });

  it('formats computed engine values', () => {
    render(
      <KpiRow
        overview={{
          ingested: 12345,
          suppressed: 11000,
          noise_reduction_pct: 96.3,
          incidents: 3,
          open_incidents: 1,
          parse_errors: 2,
          mttr_seconds: 720,
          avg_confidence: 92,
        }}
      />
    );
    expect(screen.getByText('12,345')).toBeInTheDocument();
    expect(screen.getByText('96.3%')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('12m')).toBeInTheDocument();
    expect(screen.getByText('92%')).toBeInTheDocument();
    expect(screen.getByText(/11,000 suppressed as duplicates/)).toBeInTheDocument();
    expect(screen.getByText(/2 parse errors/)).toBeInTheDocument();
    expect(screen.getByText(/1 open/)).toBeInTheDocument();
  });
});
