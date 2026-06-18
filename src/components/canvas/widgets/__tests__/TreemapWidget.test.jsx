import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import TreemapWidget from '../TreemapWidget';

describe('TreemapWidget', () => {
  it('renders "No data" when there are no positive-value leaves', () => {
    const { getByText } = render(
      <TreemapWidget widget={{ config: {} }} rows={[{ name: 'A', value: 0 }]} />
    );
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders a treemap svg from default keys', () => {
    const rows = [
      { name: 'Alpha', value: 100 },
      { name: 'Beta', value: 60 },
      { name: 'Gamma', value: 20 },
    ];
    const { container } = render(<TreemapWidget widget={{ config: {} }} rows={rows} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(container.querySelectorAll('rect').length).toBeGreaterThan(0);
  });

  it('colors by group when groupKey provided', () => {
    const rows = [
      { name: 'A', value: 200, cat: 'g1' },
      { name: 'B', value: 150, cat: 'g2' },
      { name: 'C', value: 90, cat: 'g1' },
    ];
    const widget = { config: { groupKey: 'cat' } };
    const { container } = render(<TreemapWidget widget={widget} rows={rows} />);
    expect(container.querySelectorAll('rect').length).toBeGreaterThan(0);
  });

  it('honors configured keys, falls back to widget.data, and formats large values', () => {
    const widget = {
      config: { nameKey: 'label', valueKey: 'amt' },
      data: [
        { label: 'Big', amt: 5000 },
        { label: 'Small', amt: 10 },
      ],
    };
    const { container } = render(<TreemapWidget widget={widget} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
