import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import SankeyWidget from '../SankeyWidget';

describe('SankeyWidget', () => {
  it('renders "No data" with empty rows', () => {
    const { getByText } = render(<SankeyWidget widget={{ config: {} }} rows={[]} />);
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when no valid links exist', () => {
    const rows = [
      { source: 'A', target: 'A', value: 5 }, // self-link dropped
      { source: 'X', target: 'Y', value: -1 }, // non-positive dropped
      { source: null, target: 'Z', value: 3 }, // null source dropped
    ];
    const { getByText } = render(<SankeyWidget widget={{ config: {} }} rows={rows} />);
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders a sankey svg from valid flows', () => {
    const rows = [
      { source: 'A', target: 'B', value: 10 },
      { source: 'B', target: 'C', value: 5 },
      { source: 'A', target: 'C', value: 3 },
    ];
    const { container } = render(<SankeyWidget widget={{ config: {} }} rows={rows} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(container.querySelectorAll('rect').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('path').length).toBeGreaterThan(0);
  });

  it('honors configured keys and falls back to widget.data', () => {
    const widget = {
      config: { sourceKey: 'from', targetKey: 'to', valueKey: 'weight' },
      data: [
        { from: 'P', to: 'Q', weight: 7 },
        { from: 'Q', to: 'R', weight: 2 },
      ],
    };
    const { container } = render(<SankeyWidget widget={widget} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
