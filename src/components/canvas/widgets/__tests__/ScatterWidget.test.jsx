import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ScatterWidget from '../ScatterWidget';

describe('ScatterWidget', () => {
  it('renders "No data" when no finite points exist', () => {
    const { getByText } = render(
      <ScatterWidget widget={{ config: {} }} rows={[{ x: 'a', y: 'b' }]} />
    );
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders a scatter svg with default x/y keys', () => {
    const rows = [
      { x: 1, y: 2 },
      { x: 3, y: 4 },
      { x: 5, y: 1 },
    ];
    const { container } = render(<ScatterWidget widget={{ config: {} }} rows={rows} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(container.querySelectorAll('circle').length).toBeGreaterThanOrEqual(3);
  });

  it('sizes bubbles by sizeKey and colors/legends by groupKey', () => {
    const rows = [
      { x: 1, y: 2, s: 10, g: 'red' },
      { x: 3, y: 4, s: 30, g: 'blue' },
      { x: 5, y: 6, s: 20, g: 'red' },
    ];
    const widget = { config: { sizeKey: 's', groupKey: 'g' } };
    const { container } = render(<ScatterWidget widget={widget} rows={rows} />);
    expect(container.querySelectorAll('circle').length).toBeGreaterThan(3);
    expect(container.textContent).toContain('red');
    expect(container.textContent).toContain('blue');
  });

  it('honors configured keys and falls back to widget.data', () => {
    const widget = {
      config: { xKey: 'a', yKey: 'b' },
      data: [
        { a: 0, b: 0 },
        { a: 10, b: 10 },
      ],
    };
    const { container } = render(<ScatterWidget widget={widget} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
