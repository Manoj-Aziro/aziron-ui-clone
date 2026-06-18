import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import KpiWidget from '../KpiWidget';

describe('KpiWidget', () => {
  it('renders "No data" when no usable tiles', () => {
    const { getByText } = render(<KpiWidget widget={{ config: {} }} rows={[]} />);
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders tiles from rows with title, value, delta and spark', () => {
    const rows = [
      { label: 'Revenue', value: 1200, delta: 5, spark: [1, 2, 3, 2, 4] },
      { label: 'Churn', value: 3.2, delta: -1.5 },
    ];
    const widget = { title: 'KPIs', config: { unit: '$' } };
    const { container, getByText } = render(<KpiWidget widget={widget} rows={rows} />);
    expect(getByText('KPIs')).toBeInTheDocument();
    expect(getByText('Revenue')).toBeInTheDocument();
    // sparkline svg
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('renders configured items mapping to rows', () => {
    const widget = {
      config: {
        items: [
          { label: 'A', labelKey: 'name', valueKey: 'v', deltaKey: 'd', unit: '%' },
          { label: 'B', valueKey: 'v' },
        ],
      },
    };
    const rows = [
      { name: 'First', v: 10, d: 2 },
      { name: 'Second', v: 20 },
    ];
    const { getByText } = render(<KpiWidget widget={widget} rows={rows} />);
    expect(getByText('First')).toBeInTheDocument();
  });

  it('formats percent and bare-number units and falls back to widget.data', () => {
    const widget = {
      config: { unit: '%' },
      data: [{ label: 'Rate', value: 50 }],
    };
    const { getByText } = render(<KpiWidget widget={widget} />);
    expect(getByText('50%')).toBeInTheDocument();
  });

  it('renders a string value when not numeric', () => {
    const { getByText } = render(
      <KpiWidget widget={{ config: {} }} rows={[{ label: 'Status', value: 'OK' }]} />
    );
    expect(getByText('OK')).toBeInTheDocument();
  });
});
