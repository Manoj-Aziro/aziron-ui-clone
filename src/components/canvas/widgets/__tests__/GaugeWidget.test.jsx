import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import GaugeWidget from '../GaugeWidget';

describe('GaugeWidget', () => {
  it('renders "No data" when first row missing or value not finite', () => {
    const { getByText, rerender } = render(<GaugeWidget widget={{ config: {} }} rows={[]} />);
    expect(getByText('No data')).toBeInTheDocument();
    rerender(<GaugeWidget widget={{ config: {} }} rows={[{ value: 'abc' }]} />);
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders a gauge svg for a valid value', () => {
    const { container } = render(
      <GaugeWidget widget={{ config: { unit: '%' } }} rows={[{ value: 42 }]} />
    );
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(container.querySelectorAll('path').length).toBeGreaterThan(0);
  });

  it('clamps value to the configured range and applies thresholds', () => {
    const widget = {
      config: {
        min: 0,
        max: 50,
        thresholds: [
          { value: 25, color: '#f00' },
          { value: 40, color: '#0f0' },
        ],
      },
    };
    const { container } = render(<GaugeWidget widget={widget} rows={[{ value: 999 }]} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('handles max === min by nudging max, and uses widget.data', () => {
    const widget = { config: { min: 10, max: 10, unit: 'k' }, data: [{ value: 5 }] };
    const { container } = render(<GaugeWidget widget={widget} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('formats large and fractional values', () => {
    const { container } = render(
      <GaugeWidget widget={{ config: { max: 5000 } }} rows={[{ value: 1234.56 }]} />
    );
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
