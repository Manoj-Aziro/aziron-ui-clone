import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import NoiseFunnel from '../NoiseFunnel';

describe('NoiseFunnel', () => {
  it('renders all five zeroed stages when overview is null', () => {
    render(<NoiseFunnel overview={null} />);
    expect(screen.getByText('Ingested')).toBeInTheDocument();
    expect(screen.getByText('Normalized')).toBeInTheDocument();
    expect(screen.getByText('Correlated')).toBeInTheDocument();
    expect(screen.getByText('Suppressed')).toBeInTheDocument();
    expect(screen.getByText('Incidents')).toBeInTheDocument();
    expect(screen.getByText('raw alerts from 0 sources')).toBeInTheDocument();
    expect(screen.getByText('0.0% noise reduction')).toBeInTheDocument();
  });

  it('computes stage values and the sources count from a full overview', () => {
    render(
      <NoiseFunnel
        overview={{
          ingested: 108,
          normalized: 108,
          correlated_groups: 3,
          suppressed: 104,
          incidents: 1,
          noise_reduction_pct: 96.3,
          sources: { cloudwatch: {}, cloudtrail: {} },
        }}
      />
    );
    expect(screen.getByText('raw alerts from 2 sources')).toBeInTheDocument();
    expect(screen.getByText('96.3% noise reduction')).toBeInTheDocument();
    expect(screen.getAllByText('108')).toHaveLength(2); // ingested + normalized
    expect(screen.getByText('104')).toBeInTheDocument();
  });

  it('formats large values with locale thousands separators', () => {
    render(<NoiseFunnel overview={{ ingested: 12345 }} />);
    expect(screen.getByText('12,345')).toBeInTheDocument();
  });
});
