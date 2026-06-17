import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock recharts so the chart renderers (BarOrLineOrArea, PieWidget) render lightweight,
// deterministic DOM instead of pulling in SVG/ResizeObserver machinery. Each stub records
// the props that DashboardRenderer wires up so we can assert dataKeys/region behavior.
vi.mock('recharts', () => {
  const Stub =
    (name) =>
    ({ children, dataKey, data }) => (
      <div data-testid={name} data-datakey={dataKey ?? ''} data-rows={Array.isArray(data) ? data.length : ''}>
        {children}
      </div>
    );
  return {
    ResponsiveContainer: Stub('ResponsiveContainer'),
    LineChart: Stub('LineChart'),
    AreaChart: Stub('AreaChart'),
    BarChart: Stub('BarChart'),
    PieChart: Stub('PieChart'),
    Line: Stub('Line'),
    Area: Stub('Area'),
    Bar: Stub('Bar'),
    Pie: Stub('Pie'),
    Cell: Stub('Cell'),
    CartesianGrid: Stub('CartesianGrid'),
    XAxis: Stub('XAxis'),
    YAxis: Stub('YAxis'),
    Tooltip: Stub('Tooltip'),
    Legend: Stub('Legend'),
  };
});

// Mock all child widgets with tiny stubs. MapWidget / SegmentedWidget expose a clickable
// element so we can drive the cross-filter selection flow that lives in DashboardRenderer.
vi.mock('../MapWidget', () => ({
  default: ({ widget, selected, onSelectRegion }) => (
    <div data-testid="map-widget" data-selected={selected ?? ''}>
      <button type="button" onClick={() => onSelectRegion('East')}>
        map-region-East
      </button>
      <span>{widget.title}</span>
    </div>
  ),
}));
vi.mock('../widgets/SegmentedWidget', () => ({
  default: ({ widget, rows, selected, onSelectRegion, filterKey }) => (
    <div
      data-testid="segmented-widget"
      data-selected={selected ?? ''}
      data-filterkey={filterKey ?? ''}
      data-rows={rows.length}
    >
      <button type="button" onClick={() => onSelectRegion('West')}>
        seg-region-West
      </button>
      <span>{widget.title}</span>
    </div>
  ),
}));
vi.mock('../widgets/KpiWidget', () => ({
  default: ({ widget, rows }) => (
    <div data-testid="kpi-widget" data-rows={rows.length}>
      {widget.title}
    </div>
  ),
}));
vi.mock('../widgets/DataTableWidget', () => ({
  default: ({ widget, rows }) => (
    <div data-testid="datatable-widget" data-rows={rows.length}>
      {widget.title}
    </div>
  ),
}));
vi.mock('../widgets/TabsWidget', () => ({
  default: ({ widget, rows }) => (
    <div data-testid="tabs-widget" data-rows={rows.length}>
      {widget.title}
    </div>
  ),
}));
vi.mock('../widgets/HeatmapWidget', () => ({
  default: ({ widget, rows }) => (
    <div data-testid="heatmap-widget" data-rows={rows.length}>
      {widget.title}
    </div>
  ),
}));
vi.mock('../widgets/TreemapWidget', () => ({
  default: ({ widget, rows }) => (
    <div data-testid="treemap-widget" data-rows={rows.length}>
      {widget.title}
    </div>
  ),
}));
vi.mock('../widgets/RadarWidget', () => ({
  default: ({ widget, rows }) => (
    <div data-testid="radar-widget" data-rows={rows.length}>
      {widget.title}
    </div>
  ),
}));
vi.mock('../widgets/ScatterWidget', () => ({
  default: ({ widget, rows }) => (
    <div data-testid="scatter-widget" data-rows={rows.length}>
      {widget.title}
    </div>
  ),
}));
vi.mock('../widgets/GaugeWidget', () => ({
  default: ({ widget, rows }) => (
    <div data-testid="gauge-widget" data-rows={rows.length}>
      {widget.title}
    </div>
  ),
}));
vi.mock('../widgets/SankeyWidget', () => ({
  default: ({ widget, rows }) => (
    <div data-testid="sankey-widget" data-rows={rows.length}>
      {widget.title}
    </div>
  ),
}));

import DashboardRenderer from '../DashboardRenderer';

describe('DashboardRenderer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the empty-state message when spec has no widgets', () => {
    render(<DashboardRenderer spec={{ widgets: [] }} />);
    expect(
      screen.getByText(/No dashboard yet — describe one in the chat to generate it/i),
    ).toBeInTheDocument();
  });

  it('renders the empty-state when spec is undefined / widgets not an array', () => {
    const { rerender } = render(<DashboardRenderer spec={undefined} />);
    expect(screen.getByText(/No dashboard yet/i)).toBeInTheDocument();
    rerender(<DashboardRenderer spec={{ widgets: 'not-array' }} />);
    expect(screen.getByText(/No dashboard yet/i)).toBeInTheDocument();
  });

  it('renders header title, description and falls back to "Dashboard" when no title', () => {
    const { rerender } = render(
      <DashboardRenderer
        spec={{
          title: 'My Dash',
          description: 'A nice description',
          widgets: [{ id: 'w1', type: 'stat', title: 'Revenue', data: [{ value: 100 }] }],
        }}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'My Dash' })).toBeInTheDocument();
    expect(screen.getByText('A nice description')).toBeInTheDocument();

    rerender(
      <DashboardRenderer
        spec={{ widgets: [{ id: 'w1', type: 'stat', title: 'Revenue', data: [{ value: 100 }] }] }}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    // description omitted -> not rendered
    expect(screen.queryByText('A nice description')).not.toBeInTheDocument();
  });

  describe('StatWidget formatting', () => {
    it('formats plain numeric value with locale separators', () => {
      render(
        <DashboardRenderer
          spec={{ widgets: [{ id: 's', type: 'stat', title: 'Users', data: [{ value: 1234567 }] }] }}
        />,
      );
      expect(screen.getByText('Users')).toBeInTheDocument();
      expect(screen.getByText((1234567).toLocaleString())).toBeInTheDocument();
    });

    it('formats currency with $ unit', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 's',
                type: 'stat',
                title: 'Sales',
                config: { unit: '$' },
                data: [{ value: 5000 }],
              },
            ],
          }}
        />,
      );
      expect(screen.getByText(`$${(5000).toLocaleString()}`)).toBeInTheDocument();
    });

    it('formats a non-$ unit appended after the value', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 's',
                type: 'stat',
                title: 'Temp',
                config: { unit: '°C' },
                data: [{ value: 42 }],
              },
            ],
          }}
        />,
      );
      expect(screen.getByText(`${(42).toLocaleString()} °C`)).toBeInTheDocument();
    });

    it('renders raw string for NaN numeric values', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [{ id: 's', type: 'stat', title: 'Code', data: [{ value: 'N/A' }] }],
          }}
        />,
      );
      expect(screen.getByText('N/A')).toBeInTheDocument();
    });

    it('renders em-dash placeholder when value is null/undefined', () => {
      const { rerender } = render(
        <DashboardRenderer
          spec={{ widgets: [{ id: 's', type: 'stat', title: 'Empty', data: [{ value: null }] }] }}
        />,
      );
      expect(screen.getByText('—')).toBeInTheDocument();
      // no data row at all -> row defaults to {} -> value undefined -> em-dash
      rerender(
        <DashboardRenderer
          spec={{ widgets: [{ id: 's', type: 'stat', title: 'Empty', data: [] }] }}
        />,
      );
      expect(screen.getByText('—')).toBeInTheDocument();
    });

    it('uses custom valueKey from config', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 's',
                type: 'stat',
                title: 'Custom',
                config: { valueKey: 'total' },
                data: [{ total: 999 }],
              },
            ],
          }}
        />,
      );
      expect(screen.getByText((999).toLocaleString())).toBeInTheDocument();
    });

    it('shows an upward delta badge for non-negative deltas', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 's',
                type: 'stat',
                title: 'Up',
                config: { deltaKey: 'change' },
                data: [{ value: 10, change: 5 }],
              },
            ],
          }}
        />,
      );
      const badge = screen.getByText(/▲/);
      expect(badge).toHaveTextContent('▲ 5%');
      expect(badge).toHaveClass('text-emerald-600');
    });

    it('shows a downward delta badge for negative deltas', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 's',
                type: 'stat',
                title: 'Down',
                config: { deltaKey: 'change' },
                data: [{ value: 10, change: -8 }],
              },
            ],
          }}
        />,
      );
      const badge = screen.getByText(/▼/);
      expect(badge).toHaveTextContent('▼ 8%');
      expect(badge).toHaveClass('text-red-500');
    });

    it('does not render a delta badge when deltaKey is absent', () => {
      render(
        <DashboardRenderer
          spec={{ widgets: [{ id: 's', type: 'stat', title: 'NoDelta', data: [{ value: 10 }] }] }}
        />,
      );
      expect(screen.queryByText(/▲|▼/)).not.toBeInTheDocument();
    });

    it('does not render a delta badge when delta value is null', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 's',
                type: 'stat',
                title: 'NullDelta',
                config: { deltaKey: 'change' },
                data: [{ value: 10, change: null }],
              },
            ],
          }}
        />,
      );
      expect(screen.queryByText(/▲|▼/)).not.toBeInTheDocument();
    });
  });

  describe('chart widgets via BarOrLineOrArea', () => {
    const chartData = [
      { month: 'Jan', sales: 10, profit: 5 },
      { month: 'Feb', sales: 20, profit: 8 },
    ];

    it('renders a bar chart (default) wrapped in a titled card', () => {
      render(
        <DashboardRenderer
          spec={{ widgets: [{ id: 'b', type: 'bar', title: 'Bars', data: chartData }] }}
        />,
      );
      expect(screen.getByRole('heading', { level: 3, name: 'Bars' })).toBeInTheDocument();
      expect(screen.getByTestId('BarChart')).toBeInTheDocument();
      // two yKeys inferred? No — config absent => yKeys = [keysOf(rows)[1]] = ['sales']
      expect(screen.getAllByTestId('Bar')).toHaveLength(1);
    });

    it('renders a line chart and honors multiple yKeys (Legend appears)', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 'l',
                type: 'line',
                title: 'Lines',
                config: { xKey: 'month', yKeys: ['sales', 'profit'] },
                data: chartData,
              },
            ],
          }}
        />,
      );
      expect(screen.getByTestId('LineChart')).toBeInTheDocument();
      expect(screen.getAllByTestId('Line')).toHaveLength(2);
      // Legend renders because yKeys.length > 1
      expect(screen.getByTestId('Legend')).toBeInTheDocument();
    });

    it('renders an area chart with gradient defs', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 'a',
                type: 'area',
                title: 'Areas',
                config: { xKey: 'month', yKeys: ['sales'] },
                data: chartData,
              },
            ],
          }}
        />,
      );
      expect(screen.getByTestId('AreaChart')).toBeInTheDocument();
      expect(screen.getAllByTestId('Area')).toHaveLength(1);
    });

    it('handles chart widget with no data / no keys gracefully', () => {
      render(
        <DashboardRenderer
          spec={{ widgets: [{ id: 'b', type: 'bar', title: 'EmptyBar', data: [] }] }}
        />,
      );
      expect(screen.getByRole('heading', { level: 3, name: 'EmptyBar' })).toBeInTheDocument();
      // yKeys ends up empty -> no Bar elements
      expect(screen.queryByTestId('Bar')).not.toBeInTheDocument();
    });
  });

  describe('PieWidget', () => {
    it('renders a pie chart with a Cell per row', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 'p',
                type: 'pie',
                title: 'Pie',
                data: [
                  { name: 'A', value: 1 },
                  { name: 'B', value: 2 },
                  { name: 'C', value: 3 },
                ],
              },
            ],
          }}
        />,
      );
      expect(screen.getByRole('heading', { level: 3, name: 'Pie' })).toBeInTheDocument();
      expect(screen.getByTestId('PieChart')).toBeInTheDocument();
      expect(screen.getAllByTestId('Cell')).toHaveLength(3);
    });
  });

  describe('TableWidget', () => {
    it('renders a table with inferred columns and locale-formatted numbers', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 't',
                type: 'table',
                title: 'My Table',
                data: [
                  { name: 'Alice', score: 1234 },
                  { name: 'Bob', score: 56 },
                ],
              },
            ],
          }}
        />,
      );
      const table = screen.getByRole('table');
      expect(within(table).getByText('name')).toBeInTheDocument();
      expect(within(table).getByText('score')).toBeInTheDocument();
      expect(within(table).getByText('Alice')).toBeInTheDocument();
      expect(within(table).getByText((1234).toLocaleString())).toBeInTheDocument();
    });

    it('uses explicit columns config and stringifies nullish cells as empty', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 't',
                type: 'table',
                title: 'Cols',
                config: { columns: ['name'] },
                data: [{ name: 'Only', extra: 'hidden' }, { name: null }],
              },
            ],
          }}
        />,
      );
      const table = screen.getByRole('table');
      expect(within(table).getByText('name')).toBeInTheDocument();
      // extra column not shown because columns config only lists name
      expect(within(table).queryByText('extra')).not.toBeInTheDocument();
      expect(within(table).getByText('Only')).toBeInTheDocument();
    });

    it('renders the "No data" empty state for an empty table', () => {
      render(
        <DashboardRenderer
          spec={{ widgets: [{ id: 't', type: 'table', title: 'Empty Table', data: [] }] }}
        />,
      );
      expect(screen.getByText('No data')).toBeInTheDocument();
      expect(screen.getByText('Empty Table')).toBeInTheDocument();
    });
  });

  describe('KpiWidget and the NEW_CHART registry widgets', () => {
    it('renders the kpi widget directly (no card wrapper)', () => {
      render(
        <DashboardRenderer
          spec={{ widgets: [{ id: 'k', type: 'kpi', title: 'KPI', data: [{ x: 1 }] }] }}
        />,
      );
      const kpi = screen.getByTestId('kpi-widget');
      expect(kpi).toHaveTextContent('KPI');
      expect(kpi).toHaveAttribute('data-rows', '1');
    });

    const registry = [
      ['datatable', 'datatable-widget'],
      ['tabs', 'tabs-widget'],
      ['heatmap', 'heatmap-widget'],
      ['treemap', 'treemap-widget'],
      ['radar', 'radar-widget'],
      ['scatter', 'scatter-widget'],
      ['gauge', 'gauge-widget'],
      ['sankey', 'sankey-widget'],
    ];

    it.each(registry)('renders %s inside a titled card via NEW_CHART', (type, testid) => {
      render(
        <DashboardRenderer
          spec={{ widgets: [{ id: type, type, title: `T-${type}`, data: [{ a: 1 }] }] }}
        />,
      );
      expect(screen.getByRole('heading', { level: 3, name: `T-${type}` })).toBeInTheDocument();
      const el = screen.getByTestId(testid);
      expect(el).toHaveAttribute('data-rows', '1');
    });

    it('falls back to BarOrLineOrArea for an unknown widget type', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              { id: 'u', type: 'mystery', title: 'Unknown', data: [{ x: 'a', y: 1 }] },
            ],
          }}
        />,
      );
      // unknown -> default chart path -> BarChart
      expect(screen.getByTestId('BarChart')).toBeInTheDocument();
    });
  });

  describe('cross-filter via map widget', () => {
    const spec = {
      title: 'Cross Filter',
      widgets: [
        {
          id: 'm',
          type: 'map',
          title: 'Map',
          config: { regionKey: 'region' },
          data: [{ region: 'East' }, { region: 'West' }],
        },
        {
          id: 't',
          type: 'table',
          title: 'Regional Table',
          data: [
            { region: 'East', sales: 5 },
            { region: 'West', sales: 7 },
          ],
        },
        {
          id: 'g',
          type: 'stat',
          title: 'Global',
          data: [{ value: 42 }],
        },
      ],
    };

    it('passes filterKey to the map widget and filters other widgets on select', () => {
      render(<DashboardRenderer spec={spec} />);

      // Initially both rows shown
      const table = screen.getByRole('table');
      expect(within(table).getByText('East')).toBeInTheDocument();
      expect(within(table).getByText('West')).toBeInTheDocument();

      // No active region chip yet
      expect(screen.queryByText(/Region:/)).not.toBeInTheDocument();

      // Select region East via the mocked map button
      fireEvent.click(screen.getByText('map-region-East'));

      // Chip appears
      expect(screen.getByText(/Region:/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Region: East/i })).toBeInTheDocument();

      // Table now filtered to East only
      const filtered = screen.getByRole('table');
      expect(within(filtered).getByText('East')).toBeInTheDocument();
      expect(within(filtered).queryByText('West')).not.toBeInTheDocument();

      // Global stat (no region field) stays visible / unfiltered
      expect(screen.getByText('Global')).toBeInTheDocument();
    });

    it('clears the selection with the header chip button', () => {
      render(<DashboardRenderer spec={spec} />);
      fireEvent.click(screen.getByText('map-region-East'));
      const chip = screen.getByRole('button', { name: /Region: East/i });
      fireEvent.click(chip);
      expect(screen.queryByText(/Region:/)).not.toBeInTheDocument();
      // Both regions visible again after clearing
      const table = screen.getByRole('table');
      expect(within(table).getByText('East')).toBeInTheDocument();
      expect(within(table).getByText('West')).toBeInTheDocument();
    });

    it('toggles the selection off when the same region is re-selected', () => {
      render(<DashboardRenderer spec={spec} />);
      fireEvent.click(screen.getByText('map-region-East'));
      expect(screen.getByText(/Region:/)).toBeInTheDocument();
      // Click same region again -> toggleRegion returns null
      fireEvent.click(screen.getByText('map-region-East'));
      expect(screen.queryByText(/Region:/)).not.toBeInTheDocument();
    });

    it('resets the selection when a new dashboard (different widget ids) arrives', () => {
      const { rerender } = render(<DashboardRenderer spec={spec} />);
      fireEvent.click(screen.getByText('map-region-East'));
      expect(screen.getByText(/Region:/)).toBeInTheDocument();

      // New spec with a different widget id set -> specSig changes -> selection resets
      rerender(
        <DashboardRenderer
          spec={{
            title: 'New Dash',
            widgets: [
              {
                id: 'm2',
                type: 'map',
                title: 'Map2',
                config: { regionKey: 'region' },
                data: [{ region: 'East' }],
              },
            ],
          }}
        />,
      );
      expect(screen.queryByText(/Region:/)).not.toBeInTheDocument();
    });

    it('keeps the selection when a fresh spec object has the same widget ids', () => {
      const { rerender } = render(<DashboardRenderer spec={spec} />);
      fireEvent.click(screen.getByText('map-region-East'));
      expect(screen.getByText(/Region:/)).toBeInTheDocument();

      // Brand-new object, same widget ids (simulates a poll handing a new spec ref)
      rerender(<DashboardRenderer spec={{ ...spec, title: 'Same Ids' }} />);
      expect(screen.getByText(/Region:/)).toBeInTheDocument();
    });
  });

  describe('cross-filter via segmented widget', () => {
    it('renders the segmented widget directly and wires the filterKey from nameKey fallback', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              {
                id: 'seg',
                type: 'segmented',
                title: 'Seg',
                config: { nameKey: 'category' },
                data: [{ category: 'A' }, { category: 'B' }],
              },
            ],
          }}
        />,
      );
      const seg = screen.getByTestId('segmented-widget');
      expect(seg).toHaveAttribute('data-filterkey', 'category');
      expect(seg).toHaveAttribute('data-rows', '2');
    });

    it('defaults filterKey to "region" when the filter widget has no key config', () => {
      render(
        <DashboardRenderer
          spec={{
            widgets: [
              { id: 'seg', type: 'segmented', title: 'Seg', data: [{ region: 'N' }] },
            ],
          }}
        />,
      );
      expect(screen.getByTestId('segmented-widget')).toHaveAttribute('data-filterkey', 'region');
    });
  });

  describe('device size layout', () => {
    const widget = { id: 'w', type: 'stat', title: 'D', data: [{ value: 1 }] };

    it.each([
      ['mobile', 'grid-cols-1'],
      ['tablet', 'grid-cols-2'],
      ['desktop', 'lg:grid-cols-3'],
    ])('applies the %s grid columns', (deviceSize, expectedClass) => {
      const { container } = render(
        <DashboardRenderer spec={{ widgets: [widget] }} deviceSize={deviceSize} />,
      );
      const grid = container.querySelector('div.grid');
      expect(grid.className).toContain(expectedClass);
    });

    it('falls back to desktop grid for an unknown device size', () => {
      const { container } = render(
        <DashboardRenderer spec={{ widgets: [widget] }} deviceSize="watch" />,
      );
      const grid = container.querySelector('div.grid');
      expect(grid.className).toContain('lg:grid-cols-3');
    });

    it('applies span classes per device for spanned widgets', () => {
      const { container } = render(
        <DashboardRenderer
          spec={{ widgets: [{ ...widget, span: 2 }] }}
          deviceSize="tablet"
        />,
      );
      // tablet DEVICE_SPAN[2] === 'col-span-2'
      expect(container.querySelector('.col-span-2')).toBeInTheDocument();
    });

    it('applies lg span classes per device on desktop', () => {
      const { container } = render(
        <DashboardRenderer
          spec={{ widgets: [{ ...widget, span: 3 }] }}
          deviceSize="desktop"
        />,
      );
      // desktop DEVICE_SPAN === SPAN_CLASS, span 3 -> lg:col-span-3
      expect(container.querySelector('.lg\\:col-span-3')).toBeInTheDocument();
    });
  });
});
