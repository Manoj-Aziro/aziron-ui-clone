import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import GaugeWidget from '../GaugeWidget';

describe('GaugeWidget', () => {
  it('renders "No data" when rows and widget.data are empty', () => {
    render(<GaugeWidget widget={{ config: {} }} rows={[]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when the first row value is not finite', () => {
    render(<GaugeWidget widget={{ config: {} }} rows={[{ value: 'not-a-number' }]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when first row exists but valueKey is missing', () => {
    render(<GaugeWidget widget={{ config: { valueKey: 'amount' } }} rows={[{ other: 5 }]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders a gauge svg with an integer value and default min/max', () => {
    render(<GaugeWidget widget={{ config: {} }} rows={[{ value: 42 }]} />);
    const svg = screen.getByRole('img');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-label', 'Gauge 42');
    // value text rendered (integer -> String path of formatValue)
    expect(within(svg).getAllByText('42').length).toBeGreaterThan(0);
    // min and max labels
    expect(within(svg).getByText('0')).toBeInTheDocument();
    expect(within(svg).getByText('100')).toBeInTheDocument();
    // value arc rendered (fraction > 0) -> a <title> tooltip exists
    expect(svg.querySelector('title')).toBeTruthy();
  });

  it('does not render the value arc when value equals min (fraction === 0)', () => {
    render(<GaugeWidget widget={{ config: { min: 0, max: 100 } }} rows={[{ value: 0 }]} />);
    const svg = screen.getByRole('img');
    // No value arc means no <title> element
    expect(svg.querySelector('title')).toBeFalsy();
    // Track arc path still present
    expect(svg.querySelectorAll('path').length).toBe(1);
  });

  it('renders the value arc with a title when fraction > 0', () => {
    render(
      <GaugeWidget widget={{ config: { min: 0, max: 100, unit: '%' } }} rows={[{ value: 50 }]} />
    );
    const svg = screen.getByRole('img');
    expect(svg.querySelectorAll('path').length).toBe(2);
    const title = svg.querySelector('title');
    expect(title).toBeTruthy();
    expect(title.textContent).toBe('50%');
  });

  it('renders a unit tspan and includes the unit in aria-label', () => {
    render(<GaugeWidget widget={{ config: { unit: 'ms' } }} rows={[{ value: 12 }]} />);
    const svg = screen.getByRole('img');
    expect(svg).toHaveAttribute('aria-label', 'Gauge 12ms');
    expect(within(svg).getByText('ms')).toBeInTheDocument();
  });

  it('clamps a value above max down to max', () => {
    render(<GaugeWidget widget={{ config: { min: 0, max: 100 } }} rows={[{ value: 500 }]} />);
    const svg = screen.getByRole('img');
    // clamped to 100
    expect(svg).toHaveAttribute('aria-label', 'Gauge 100');
  });

  it('clamps a value below min up to min', () => {
    render(<GaugeWidget widget={{ config: { min: 10, max: 100 } }} rows={[{ value: -50 }]} />);
    const svg = screen.getByRole('img');
    // clamped to 10, and fraction === 0 so no value arc
    expect(svg).toHaveAttribute('aria-label', 'Gauge 10');
    expect(svg.querySelector('title')).toBeFalsy();
  });

  it('handles max === min by bumping max to min + 1', () => {
    render(<GaugeWidget widget={{ config: { min: 5, max: 5 } }} rows={[{ value: 5 }]} />);
    const svg = screen.getByRole('img');
    // min label 5, max label becomes 6
    expect(within(svg).getByText('6')).toBeInTheDocument();
    expect(within(svg).getAllByText('5').length).toBeGreaterThan(0);
  });

  it('formats large values (>=1000) with locale grouping and no decimals', () => {
    render(<GaugeWidget widget={{ config: { min: 0, max: 5000 } }} rows={[{ value: 2500 }]} />);
    const svg = screen.getByRole('img');
    const expected = (2500).toLocaleString(undefined, { maximumFractionDigits: 0 });
    expect(within(svg).getAllByText(expected).length).toBeGreaterThan(0);
  });

  it('formats fractional values with a single decimal', () => {
    render(<GaugeWidget widget={{ config: { min: 0, max: 10 } }} rows={[{ value: 3.456 }]} />);
    const svg = screen.getByRole('img');
    const expected = (3.456).toLocaleString(undefined, { maximumFractionDigits: 1 });
    expect(within(svg).getAllByText(expected).length).toBeGreaterThan(0);
  });

  it('uses a custom valueKey to read the value', () => {
    render(
      <GaugeWidget
        widget={{ config: { valueKey: 'score', min: 0, max: 100 } }}
        rows={[{ score: 77 }]}
      />
    );
    const svg = screen.getByRole('img');
    expect(svg).toHaveAttribute('aria-label', 'Gauge 77');
  });

  it('falls back to widget.data when rows is not an array', () => {
    render(<GaugeWidget widget={{ config: {}, data: [{ value: 33 }] }} rows={undefined} />);
    const svg = screen.getByRole('img');
    expect(svg).toHaveAttribute('aria-label', 'Gauge 33');
  });

  it('handles a widget with no config object', () => {
    render(<GaugeWidget widget={{ data: [{ value: 8 }] }} rows={null} />);
    const svg = screen.getByRole('img');
    expect(svg).toHaveAttribute('aria-label', 'Gauge 8');
  });

  // pickColor branches via accent color on the value arc
  it('applies the fallback color when no thresholds are provided', () => {
    render(<GaugeWidget widget={{ config: { min: 0, max: 100 } }} rows={[{ value: 50 }]} />);
    const svg = screen.getByRole('img');
    const valueArc = svg.querySelectorAll('path')[1];
    expect(valueArc).toHaveAttribute('fill', '#6050DC');
  });

  it('applies the fallback color when thresholds is an empty array', () => {
    render(
      <GaugeWidget
        widget={{ config: { min: 0, max: 100, thresholds: [] } }}
        rows={[{ value: 50 }]}
      />
    );
    const svg = screen.getByRole('img');
    const valueArc = svg.querySelectorAll('path')[1];
    expect(valueArc).toHaveAttribute('fill', '#6050DC');
  });

  it('picks the highest matching threshold color, ignoring invalid threshold entries', () => {
    const thresholds = [
      { value: 80, color: '#ff0000' }, // not reached
      { value: 20, color: '#00ff00' }, // reached
      { value: 50, color: '#0000ff' }, // reached, highest of the reached
      null, // invalid - filtered
      { value: 'bad', color: '#abcabc' }, // non-finite - filtered
      { value: 30 }, // missing color - filtered
    ];
    render(
      <GaugeWidget widget={{ config: { min: 0, max: 100, thresholds } }} rows={[{ value: 60 }]} />
    );
    const svg = screen.getByRole('img');
    const valueArc = svg.querySelectorAll('path')[1];
    expect(valueArc).toHaveAttribute('fill', '#0000ff');
  });

  it('keeps the fallback color when value is below all thresholds', () => {
    const thresholds = [{ value: 90, color: '#ff0000' }];
    render(
      <GaugeWidget widget={{ config: { min: 0, max: 100, thresholds } }} rows={[{ value: 10 }]} />
    );
    const svg = screen.getByRole('img');
    const valueArc = svg.querySelectorAll('path')[1];
    expect(valueArc).toHaveAttribute('fill', '#6050DC');
  });
});
