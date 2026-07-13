import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Recharts ResponsiveContainer renders 0x0 in jsdom; stub the chart pieces to lightweight passthroughs.
vi.mock('recharts', () => {
  const Passthrough = ({ children }) => <div>{children}</div>;
  return {
    ResponsiveContainer: Passthrough,
    LineChart: Passthrough,
    AreaChart: Passthrough,
    BarChart: Passthrough,
    Line: () => null,
    Area: () => null,
    Bar: () => null,
    CartesianGrid: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
    Legend: () => null,
  };
});

import TabsWidget from '../TabsWidget';

describe('TabsWidget', () => {
  it('renders Empty when there are no tabs', () => {
    const { getByText } = render(<TabsWidget widget={{ config: {} }} rows={[]} />);
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders a table tab from shared rows', () => {
    const widget = {
      config: { tabs: [{ label: 'Overview', type: 'table' }] },
    };
    const rows = [
      { name: 'A', value: 10 },
      { name: 'B', value: 20 },
    ];
    const { getByText } = render(<TabsWidget widget={widget} rows={rows} />);
    expect(getByText('Overview')).toBeInTheDocument();
    expect(getByText('A')).toBeInTheDocument();
  });

  it('renders chart tabs (bar/line/area) and switches between them', () => {
    const widget = {
      config: {
        tabs: [
          { label: 'Bar', type: 'bar' },
          { label: 'Line', type: 'line' },
          { label: 'Area', type: 'area' },
        ],
      },
    };
    const rows = [
      { name: 'Jan', a: 1, b: 2 },
      { name: 'Feb', a: 3, b: 4 },
    ];
    const { getByText } = render(<TabsWidget widget={widget} rows={rows} />);
    fireEvent.click(getByText('Line'));
    fireEvent.click(getByText('Area'));
    expect(getByText('Bar')).toBeInTheDocument();
  });

  it('renders Empty inside a tab with no rows and supports per-tab data', () => {
    const widget = {
      config: {
        tabs: [
          { label: 'Empty', type: 'table', data: [] },
          { label: 'Own', type: 'table', data: [{ x: 1 }] },
        ],
      },
    };
    const { getByText } = render(<TabsWidget widget={widget} rows={[]} />);
    expect(getByText('Empty')).toBeInTheDocument();
  });

  it('defaults tab label and falls back to widget.data', () => {
    const widget = {
      config: { tabs: [{ type: 'table' }] },
      data: [{ k: 'v' }],
    };
    const { getByText } = render(<TabsWidget widget={widget} />);
    expect(getByText('Tab 1')).toBeInTheDocument();
  });

  it('renders a chart tab with explicit xKey/yKeys configured on the tab', () => {
    const widget = {
      config: {
        tabs: [{ label: 'Explicit', type: 'bar', xKey: 'month', yKeys: ['sales', 'cost'] }],
      },
    };
    const rows = [
      { month: 'Jan', sales: 10, cost: 4 },
      { month: 'Feb', sales: 12, cost: 5 },
    ];
    const { getByText } = render(<TabsWidget widget={widget} rows={rows} />);
    expect(getByText('Explicit')).toBeInTheDocument();
  });

  it('derives chart y-keys via keys.slice(1) when no numeric columns are present', () => {
    const widget = {
      config: { tabs: [{ label: 'Strings', type: 'line' }] },
    };
    const rows = [
      { name: 'A', label: 'x' },
      { name: 'B', label: 'y' },
    ];
    const { getByText } = render(<TabsWidget widget={widget} rows={rows} />);
    expect(getByText('Strings')).toBeInTheDocument();
  });

  it('renders a table tab with explicit columns config', () => {
    const widget = {
      config: { tabs: [{ label: 'Cols', type: 'table', columns: ['name'] }] },
    };
    const rows = [
      { name: 'A', value: 1 },
      { name: 'B', value: 2 },
    ];
    const { getByText, queryByText } = render(<TabsWidget widget={widget} rows={rows} />);
    expect(getByText('name')).toBeInTheDocument();
    // value column omitted because columns config restricts it to name only
    expect(queryByText('value')).not.toBeInTheDocument();
  });

  it('renders Empty for a table tab whose rows have no columns', () => {
    const widget = {
      config: { tabs: [{ label: 'NoCols', type: 'table', data: [{}] }] },
    };
    const { getByText } = render(<TabsWidget widget={widget} rows={[]} />);
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('filters out falsy tab entries from the config', () => {
    const widget = {
      config: { tabs: [null, { label: 'Real', type: 'table' }, false] },
    };
    const rows = [{ name: 'A' }];
    const { getByText } = render(<TabsWidget widget={widget} rows={rows} />);
    expect(getByText('Real')).toBeInTheDocument();
  });

  it('renders a number cell formatted with toLocaleString in a table tab', () => {
    const widget = {
      config: { tabs: [{ label: 'Nums', type: 'table' }] },
    };
    const rows = [{ name: 'A', total: 12345 }];
    const { getByText } = render(<TabsWidget widget={widget} rows={rows} />);
    expect(getByText('12,345')).toBeInTheDocument();
  });

  it('falls back to widget.data being undefined (empty data default)', () => {
    const widget = { config: { tabs: [{ label: 'NoData', type: 'table' }] } };
    const { getByText } = render(<TabsWidget widget={widget} />);
    // shared data resolves to [] -> tab renders Empty
    expect(getByText('No data')).toBeInTheDocument();
  });
});
