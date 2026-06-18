import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HeatmapWidget from '../HeatmapWidget';

describe('HeatmapWidget', () => {
  it('renders "No data" when there are no rows', () => {
    const { getByText } = render(<HeatmapWidget widget={{ config: {} }} rows={[]} />);
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when rows lack required keys', () => {
    const { getByText } = render(
      <HeatmapWidget widget={{ config: {} }} rows={[{ foo: 1 }]} />
    );
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders an svg heatmap from rows with default keys', () => {
    const rows = [
      { x: 'Mon', y: 'A', value: 1 },
      { x: 'Tue', y: 'B', value: 5 },
      { x: 'Mon', y: 'B', value: 3 },
    ];
    const { container } = render(<HeatmapWidget widget={{ config: {} }} rows={rows} />);
    expect(container.querySelector('svg[aria-label="Heatmap"]')).toBeInTheDocument();
    expect(container.querySelectorAll('rect').length).toBeGreaterThan(0);
  });

  it('honors configured keys and falls back to widget.data', () => {
    const widget = {
      config: { xKey: 'col', yKey: 'row', valueKey: 'n' },
      data: [
        { col: 'C1', row: 'R1', n: 2 },
        { col: 'C2', row: 'R2', n: 8 },
      ],
    };
    const { container } = render(<HeatmapWidget widget={widget} rows={undefined} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('rotates x labels and thins y labels with many categories', () => {
    const rows = [];
    for (let i = 0; i < 12; i += 1) {
      for (let j = 0; j < 20; j += 1) {
        rows.push({ x: `X${i}`, y: `Y${j}`, value: i * j });
      }
    }
    const { container } = render(<HeatmapWidget widget={{ config: {} }} rows={rows} />);
    expect(container.querySelectorAll('text').length).toBeGreaterThan(0);
  });

  it('handles a single value (span === 0 branch)', () => {
    const rows = [
      { x: 'A', y: 'P', value: 4 },
      { x: 'B', y: 'Q', value: 4 },
    ];
    const { container } = render(<HeatmapWidget widget={{ config: {} }} rows={rows} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
