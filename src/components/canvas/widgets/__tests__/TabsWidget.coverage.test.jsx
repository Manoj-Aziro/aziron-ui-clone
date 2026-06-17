import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TabsWidget from '../TabsWidget';

// Mock recharts so chart children render in jsdom (ResponsiveContainer has 0
// size in jsdom and would otherwise not render its chart). The stubs expose
// data-testid markers and render their children so we can assert on which
// chart type + how many series are rendered.
vi.mock('recharts', () => {
  const Passthrough =
    (testid) =>
    ({ children, ...props }) => (
      <div data-testid={testid} data-props={JSON.stringify(props ?? {})}>
        {children}
      </div>
    );
  const Leaf =
    (testid) =>
    ({ dataKey, fill }) => (
      <div data-testid={testid} data-key={dataKey} data-fill={fill} />
    );
  return {
    ResponsiveContainer: Passthrough('responsive-container'),
    LineChart: Passthrough('line-chart'),
    AreaChart: Passthrough('area-chart'),
    BarChart: Passthrough('bar-chart'),
    CartesianGrid: Passthrough('cartesian-grid'),
    XAxis: ({ dataKey }) => <div data-testid="x-axis" data-key={dataKey} />,
    YAxis: Passthrough('y-axis'),
    Tooltip: Passthrough('tooltip'),
    Legend: Passthrough('legend'),
    Line: Leaf('line-series'),
    Area: Leaf('area-series'),
    Bar: Leaf('bar-series'),
  };
});

describe('TabsWidget', () => {
  it('renders Empty when there are no tabs', () => {
    render(<TabsWidget widget={{ config: {} }} rows={[]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders Empty when cfg.tabs is not an array', () => {
    render(<TabsWidget widget={{ config: { tabs: 'nope' } }} rows={[]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('filters out falsy tabs and renders Empty when all are falsy', () => {
    render(<TabsWidget widget={{ config: { tabs: [null, undefined, false, 0] } }} rows={[]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders tab labels and falls back to "Tab N" when no label given', () => {
    const widget = {
      config: {
        tabs: [
          { label: 'Sales', type: 'table', data: [{ a: 1 }] },
          { type: 'table', data: [{ a: 2 }] },
        ],
      },
    };
    render(<TabsWidget widget={widget} rows={[]} />);
    expect(screen.getByRole('tab', { name: 'Sales' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tab 2' })).toBeInTheDocument();
  });

  it('renders a bar chart by default for chart type "bar" with single series (no legend)', () => {
    const widget = {
      config: {
        tabs: [{ label: 'Bars', type: 'bar', xKey: 'name', yKeys: ['value'] }],
      },
    };
    render(
      <TabsWidget
        widget={widget}
        rows={[
          { name: 'A', value: 10 },
          { name: 'B', value: 20 },
        ]}
      />
    );
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
    expect(screen.getAllByTestId('bar-series')).toHaveLength(1);
    // Single yKey -> no legend.
    expect(screen.queryByTestId('legend')).not.toBeInTheDocument();
  });

  it('renders a line chart with multiple series and a legend', () => {
    const widget = {
      config: {
        tabs: [{ label: 'Lines', type: 'line', xKey: 'name', yKeys: ['a', 'b'] }],
      },
    };
    render(
      <TabsWidget
        widget={widget}
        rows={[
          { name: 'X', a: 1, b: 2 },
          { name: 'Y', a: 3, b: 4 },
        ]}
      />
    );
    expect(screen.getByTestId('line-chart')).toBeInTheDocument();
    expect(screen.getAllByTestId('line-series')).toHaveLength(2);
    expect(screen.getByTestId('legend')).toBeInTheDocument();
  });

  it('renders an area chart with gradient defs', () => {
    const widget = {
      config: {
        tabs: [{ label: 'Area', type: 'area', xKey: 'name', yKeys: ['a'] }],
      },
    };
    render(
      <TabsWidget
        widget={widget}
        rows={[
          { name: 'X', a: 1 },
          { name: 'Y', a: 3 },
        ]}
      />
    );
    expect(screen.getByTestId('area-chart')).toBeInTheDocument();
    expect(screen.getAllByTestId('area-series')).toHaveLength(1);
  });

  it('resolves keys automatically when xKey/yKeys are not provided', () => {
    // first key becomes xKey; numeric remaining keys become yKeys.
    const widget = {
      config: { tabs: [{ label: 'Auto', type: 'bar' }] },
    };
    render(
      <TabsWidget
        widget={widget}
        rows={[
          { region: 'East', sales: 100, profit: 50 },
          { region: 'West', sales: 200, profit: 80 },
        ]}
      />
    );
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
    // sales + profit are numeric -> 2 series + legend.
    expect(screen.getAllByTestId('bar-series')).toHaveLength(2);
    expect(screen.getByTestId('legend')).toBeInTheDocument();
    // xKey resolved to first key "region".
    expect(screen.getByTestId('x-axis')).toHaveAttribute('data-key', 'region');
  });

  it('falls back to keys.slice(1) when no numeric remaining keys exist', () => {
    // No numeric values after xKey -> yKeys filter is empty -> keys.slice(1).
    const widget = {
      config: { tabs: [{ label: 'NonNumeric', type: 'bar' }] },
    };
    render(
      <TabsWidget
        widget={widget}
        rows={[{ name: 'A', label2: 'foo', label3: 'bar' }]}
      />
    );
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
    // keys.slice(1) -> label2, label3.
    expect(screen.getAllByTestId('bar-series')).toHaveLength(2);
  });

  it('uses fallback xKey "name" when rows are empty objects', () => {
    // rows[0] is {} -> keys empty -> xKey defaults to 'name', yKeys -> keys.slice(1) = [].
    const widget = {
      config: { tabs: [{ label: 'EmptyObj', type: 'bar' }] },
    };
    render(<TabsWidget widget={widget} rows={[{}]} />);
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
    expect(screen.getByTestId('x-axis')).toHaveAttribute('data-key', 'name');
    expect(screen.queryByTestId('bar-series')).not.toBeInTheDocument();
  });

  it('renders Empty inside a tab when there are no rows', () => {
    const widget = {
      config: { tabs: [{ label: 'NoRows', type: 'bar' }] },
    };
    render(<TabsWidget widget={widget} rows={[]} />);
    // The tab list renders, but the active content shows Empty.
    expect(screen.getByRole('tab', { name: 'NoRows' })).toBeInTheDocument();
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders a table for non-chart type with derived columns and formats numbers/null', () => {
    const widget = {
      config: { tabs: [{ label: 'Table', type: 'table' }] },
    };
    render(
      <TabsWidget
        widget={widget}
        rows={[
          { name: 'Alpha', count: 1234567, note: null },
          { name: 'Beta', count: 42, note: 'ok' },
        ]}
      />
    );
    // Headers derived from first row's keys.
    expect(screen.getByRole('columnheader', { name: 'name' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'count' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'note' })).toBeInTheDocument();
    // Numbers formatted via toLocaleString.
    expect(screen.getByText((1234567).toLocaleString())).toBeInTheDocument();
    // null becomes empty string (cell exists but empty).
    const rows = screen.getAllByRole('row');
    // header row + 2 data rows.
    expect(rows).toHaveLength(3);
  });

  it('renders a table with explicit columns from config', () => {
    const widget = {
      config: { tabs: [{ label: 'Cols', type: 'table', columns: ['name'] }] },
    };
    render(
      <TabsWidget
        widget={widget}
        rows={[
          { name: 'Alpha', extra: 'hidden' },
          { name: 'Beta', extra: 'hidden2' },
        ]}
      />
    );
    expect(screen.getByRole('columnheader', { name: 'name' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'extra' })).not.toBeInTheDocument();
  });

  it('renders Empty when table has no resolvable columns', () => {
    const widget = {
      config: { tabs: [{ label: 'NoCols', type: 'table' }] },
    };
    // Non-empty rows so the inner-tab "no rows" branch is skipped, but
    // rows[0] is {} so columns resolves to [] -> TableView returns Empty.
    render(<TabsWidget widget={widget} rows={[{}]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('prefers tab.data over widget rows/data', () => {
    const widget = {
      config: {
        tabs: [
          {
            label: 'Local',
            type: 'table',
            columns: ['k'],
            data: [{ k: 'fromTab' }],
          },
        ],
      },
    };
    render(<TabsWidget widget={widget} rows={[{ k: 'fromRows' }]} />);
    expect(screen.getByText('fromTab')).toBeInTheDocument();
    expect(screen.queryByText('fromRows')).not.toBeInTheDocument();
  });

  it('falls back to widget.data when rows prop is not an array', () => {
    const widget = {
      config: { tabs: [{ label: 'Fallback', type: 'table', columns: ['k'] }] },
      data: [{ k: 'fromWidgetData' }],
    };
    render(<TabsWidget widget={widget} rows={undefined} />);
    expect(screen.getByText('fromWidgetData')).toBeInTheDocument();
  });

  it('defaults config to empty object when widget.config is missing', () => {
    render(<TabsWidget widget={{}} rows={[]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('switches the active tab on trigger click', async () => {
    const user = userEvent.setup();
    const widget = {
      config: {
        tabs: [
          { label: 'First', type: 'table', columns: ['k'], data: [{ k: 'one' }] },
          { label: 'Second', type: 'table', columns: ['k'], data: [{ k: 'two' }] },
        ],
      },
    };
    render(<TabsWidget widget={widget} rows={[]} />);
    // Initially first tab active.
    expect(screen.getByText('one')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Second' }));
    expect(await screen.findByText('two')).toBeInTheDocument();
  });

  it('renders multiple tabs with different content types', async () => {
    const user = userEvent.setup();
    const widget = {
      config: {
        tabs: [
          { label: 'Chart', type: 'bar', xKey: 'name', yKeys: ['v'], data: [{ name: 'a', v: 1 }] },
          { label: 'Grid', type: 'table', columns: ['name'], data: [{ name: 'row' }] },
        ],
      },
    };
    render(<TabsWidget widget={widget} rows={[]} />);
    // First (chart) is active.
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Grid' }));
    const table = await screen.findByRole('table');
    expect(within(table).getByText('row')).toBeInTheDocument();
  });
});
