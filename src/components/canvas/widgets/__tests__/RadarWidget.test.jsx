import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import RadarWidget from '../RadarWidget';

describe('RadarWidget', () => {
  it('renders "No data" with fewer than 3 axes', () => {
    const { getByText } = render(
      <RadarWidget widget={{ config: {} }} rows={[{ axis: 'A', value: 1 }]} />
    );
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders a radar svg with default keys', () => {
    const rows = [
      { axis: 'Speed', value: 8 },
      { axis: 'Power', value: 4 },
      { axis: 'Range', value: 6 },
      { axis: 'Cost', value: 2 },
    ];
    const { container } = render(<RadarWidget widget={{ config: {} }} rows={rows} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(container.querySelectorAll('polygon').length).toBeGreaterThan(0);
  });

  it('renders multiple series and a legend from configured seriesKeys', () => {
    const rows = [
      { axis: 'Speed', a: 8, b: 3 },
      { axis: 'Power', a: 4, b: 6 },
      { axis: 'Range', a: 6, b: 2 },
    ];
    const widget = { config: { seriesKeys: ['a', 'b'] } };
    const { container } = render(<RadarWidget widget={widget} rows={rows} />);
    expect(container.querySelectorAll('circle').length).toBeGreaterThan(0);
    // legend present when >1 series
    expect(container.textContent).toContain('a');
    expect(container.textContent).toContain('b');
  });

  it('infers a numeric series key when none configured and value key absent', () => {
    const rows = [
      { axis: 'A', score: 5 },
      { axis: 'B', score: 7 },
      { axis: 'C', score: 9 },
    ];
    const { container } = render(<RadarWidget widget={{ config: {} }} rows={rows} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('uses widget.data when rows not passed and clamps non-finite max', () => {
    const widget = {
      config: {},
      data: [
        { axis: 'A', value: 0 },
        { axis: 'B', value: 0 },
        { axis: 'C', value: 0 },
      ],
    };
    const { container } = render(<RadarWidget widget={widget} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
