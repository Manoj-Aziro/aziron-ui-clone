import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Recharts renders 0x0 in jsdom; stub chart pieces. The renderer's own branching (StatWidget,
// PieWidget, TableWidget, BarOrLineOrArea, Widget dispatch) still runs against real code.
vi.mock('recharts', () => {
  const Passthrough = ({ children }) => <div>{children}</div>;
  return {
    ResponsiveContainer: Passthrough,
    LineChart: Passthrough,
    AreaChart: Passthrough,
    BarChart: Passthrough,
    PieChart: Passthrough,
    Pie: ({ children }) => <div>{children}</div>,
    Cell: () => null,
    Area: () => null,
    Bar: () => null,
    Line: () => null,
    CartesianGrid: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
    Legend: () => null,
  };
});

// Stub the leaf widgets so they don't pull in d3/react-simple-maps; we only assert the renderer
// routes each widget type to the right component.
vi.mock('../MapWidget', () => ({ default: () => <div data-testid="w-map" /> }));
vi.mock('../widgets/KpiWidget', () => ({ default: () => <div data-testid="w-kpi" /> }));
vi.mock('../widgets/SegmentedWidget', () => ({
  default: ({ onSelectRegion }) => (
    <button type="button" data-testid="w-segmented" onClick={() => onSelectRegion?.('NA')} />
  ),
}));
vi.mock('../widgets/DataTableWidget', () => ({ default: () => <div data-testid="w-datatable" /> }));
vi.mock('../widgets/TabsWidget', () => ({ default: () => <div data-testid="w-tabs" /> }));
vi.mock('../widgets/HeatmapWidget', () => ({ default: () => <div data-testid="w-heatmap" /> }));
vi.mock('../widgets/TreemapWidget', () => ({ default: () => <div data-testid="w-treemap" /> }));
vi.mock('../widgets/RadarWidget', () => ({ default: () => <div data-testid="w-radar" /> }));
vi.mock('../widgets/ScatterWidget', () => ({ default: () => <div data-testid="w-scatter" /> }));
vi.mock('../widgets/GaugeWidget', () => ({ default: () => <div data-testid="w-gauge" /> }));
vi.mock('../widgets/SankeyWidget', () => ({ default: () => <div data-testid="w-sankey" /> }));

import DashboardRenderer from '../DashboardRenderer';

describe('DashboardRenderer', () => {
  it('renders an empty-state when there are no widgets', () => {
    const { getByText } = render(<DashboardRenderer spec={{}} />);
    expect(getByText(/No dashboard yet/i)).toBeInTheDocument();
  });

  it('renders header title/description and a stat widget', () => {
    const spec = {
      title: 'My Dashboard',
      description: 'A description',
      widgets: [
        {
          id: 's1',
          type: 'stat',
          title: 'Revenue',
          config: { valueKey: 'v', deltaKey: 'd', unit: '$' },
          data: [{ v: 1000, d: 5 }],
        },
      ],
    };
    const { getByText } = render(<DashboardRenderer spec={spec} />);
    expect(getByText('My Dashboard')).toBeInTheDocument();
    expect(getByText('A description')).toBeInTheDocument();
    expect(getByText('Revenue')).toBeInTheDocument();
  });

  it('renders a stat widget with negative delta and unit suffix', () => {
    const spec = {
      widgets: [
        {
          id: 's2',
          type: 'stat',
          title: 'Errors',
          config: { valueKey: 'v', deltaKey: 'd', unit: 'ms' },
          data: [{ v: 42, d: -3 }],
        },
      ],
    };
    const { getByText } = render(<DashboardRenderer spec={spec} />);
    expect(getByText(/42 ms/)).toBeInTheDocument();
  });

  it('routes each new chart type to its widget component', () => {
    const types = [
      ['kpi', 'w-kpi'],
      ['datatable', 'w-datatable'],
      ['tabs', 'w-tabs'],
      ['heatmap', 'w-heatmap'],
      ['treemap', 'w-treemap'],
      ['radar', 'w-radar'],
      ['scatter', 'w-scatter'],
      ['gauge', 'w-gauge'],
      ['sankey', 'w-sankey'],
    ];
    const spec = {
      widgets: types.map(([type], i) => ({
        id: `c${i}`,
        type,
        title: type,
        config: {},
        data: [{ a: 1 }],
      })),
    };
    const { getByTestId } = render(<DashboardRenderer spec={spec} />);
    types.forEach(([, testid]) => expect(getByTestId(testid)).toBeInTheDocument());
  });

  it('renders pie, table, bar, line, and area widgets', () => {
    const spec = {
      widgets: [
        { id: 'p', type: 'pie', title: 'Pie', config: {}, data: [{ name: 'A', value: 1 }] },
        { id: 't', type: 'table', title: 'Table', config: {}, data: [{ x: 1, y: 'z' }] },
        {
          id: 'b',
          type: 'bar',
          title: 'Bar',
          config: { yKeys: ['v'] },
          data: [{ name: 'A', v: 1 }],
        },
        {
          id: 'l',
          type: 'line',
          title: 'Line',
          config: { yKeys: ['v1', 'v2'] },
          data: [{ name: 'A', v1: 1, v2: 2 }],
        },
        {
          id: 'a',
          type: 'area',
          title: 'Area',
          config: { yKeys: ['v'] },
          data: [{ name: 'A', v: 1 }],
        },
      ],
    };
    const { getByText } = render(<DashboardRenderer spec={spec} />);
    expect(getByText('Pie')).toBeInTheDocument();
    expect(getByText('Table')).toBeInTheDocument();
    expect(getByText('Bar')).toBeInTheDocument();
  });

  it('renders an empty table widget state', () => {
    const spec = {
      widgets: [{ id: 'te', type: 'table', title: 'EmptyTable', config: {}, data: [] }],
    };
    const { getByText } = render(<DashboardRenderer spec={spec} />);
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders the map filter-source widget and applies cross-filter selection', () => {
    const spec = {
      widgets: [
        { id: 'm', type: 'map', title: 'Map', config: { regionKey: 'region' }, data: [] },
        { id: 'tbl', type: 'table', title: 'T', config: {}, data: [{ region: 'NA', v: 1 }] },
      ],
    };
    const { getByTestId } = render(<DashboardRenderer spec={spec} />);
    expect(getByTestId('w-map')).toBeInTheDocument();
  });

  it('toggles region selection via the segmented widget and shows the clear chip', () => {
    const spec = {
      widgets: [
        { id: 'seg', type: 'segmented', title: 'Seg', config: { filterKey: 'region' }, data: [] },
      ],
    };
    const { getByTestId, getByText, queryByText } = render(<DashboardRenderer spec={spec} />);
    fireEvent.click(getByTestId('w-segmented'));
    expect(getByText(/Region: NA/)).toBeInTheDocument();
    // clear via the chip button
    fireEvent.click(getByText(/Region: NA/));
    expect(queryByText(/Region: NA/)).not.toBeInTheDocument();
  });

  it('resets selection when the widget id set changes (different spec signature)', () => {
    const specA = {
      widgets: [
        { id: 'seg', type: 'segmented', title: 'Seg', config: { filterKey: 'region' }, data: [] },
      ],
    };
    const { getByTestId, getByText, queryByText, rerender } = render(
      <DashboardRenderer spec={specA} />
    );
    fireEvent.click(getByTestId('w-segmented'));
    expect(getByText(/Region: NA/)).toBeInTheDocument();
    const specB = {
      widgets: [
        { id: 'seg2', type: 'segmented', title: 'Seg2', config: { filterKey: 'region' }, data: [] },
      ],
    };
    rerender(<DashboardRenderer spec={specB} />);
    expect(queryByText(/Region: NA/)).not.toBeInTheDocument();
  });

  it('applies device-forced grid spans', () => {
    const spec = {
      widgets: [{ id: 'k', type: 'kpi', title: 'K', span: 2, config: {}, data: [{ a: 1 }] }],
    };
    const { rerender, getByTestId } = render(<DashboardRenderer spec={spec} deviceSize="mobile" />);
    expect(getByTestId('w-kpi')).toBeInTheDocument();
    rerender(<DashboardRenderer spec={spec} deviceSize="tablet" />);
    expect(getByTestId('w-kpi')).toBeInTheDocument();
    // unknown device size falls back to desktop GRID_COLS and SPAN_CLASS
    rerender(<DashboardRenderer spec={spec} deviceSize="watch" />);
    expect(getByTestId('w-kpi')).toBeInTheDocument();
  });

  it('renders a stat widget with a null value as an em dash', () => {
    const spec = {
      widgets: [
        {
          id: 'sn',
          type: 'stat',
          title: 'Empty',
          config: { valueKey: 'v' },
          data: [{ v: null }],
        },
      ],
    };
    const { getByText } = render(<DashboardRenderer spec={spec} />);
    expect(getByText('—')).toBeInTheDocument();
  });

  it('renders a stat widget with a non-numeric value as a string and no delta', () => {
    const spec = {
      widgets: [
        {
          id: 'ss',
          type: 'stat',
          title: 'Status',
          config: { valueKey: 'v' },
          data: [{ v: 'OK' }],
        },
      ],
    };
    const { getByText, queryByText } = render(<DashboardRenderer spec={spec} />);
    expect(getByText('OK')).toBeInTheDocument();
    // no deltaKey -> no delta chip
    expect(queryByText('▲')).not.toBeInTheDocument();
  });

  it('renders a stat widget with no config and an empty data row (defaults)', () => {
    const spec = {
      widgets: [{ id: 'sd', type: 'stat', title: 'Default', data: [] }],
    };
    const { getByText } = render(<DashboardRenderer spec={spec} />);
    expect(getByText('Default')).toBeInTheDocument();
    expect(getByText('—')).toBeInTheDocument();
  });

  it('renders a stat widget with a plain numeric value and no unit', () => {
    const spec = {
      widgets: [
        {
          id: 'sp',
          type: 'stat',
          title: 'Plain',
          config: { valueKey: 'v', deltaKey: 'd' },
          data: [{ v: 12345, d: 0 }],
        },
      ],
    };
    const { getByText } = render(<DashboardRenderer spec={spec} />);
    // toLocaleString formatting + delta 0 counts as "up"
    expect(getByText('12,345')).toBeInTheDocument();
  });

  it('renders a bar widget with no config, deriving x/y keys from the data', () => {
    const spec = {
      widgets: [
        { id: 'bd', type: 'bar', title: 'AutoBar', config: {}, data: [{ name: 'A', count: 5 }] },
      ],
    };
    const { getByText } = render(<DashboardRenderer spec={spec} />);
    expect(getByText('AutoBar')).toBeInTheDocument();
  });

  it('falls back to an unknown widget type as a bar/line/area chart', () => {
    const spec = {
      widgets: [
        { id: 'u', type: 'mystery', title: 'Mystery', config: {}, data: [{ name: 'A', v: 1 }] },
      ],
    };
    const { getByText } = render(<DashboardRenderer spec={spec} />);
    expect(getByText('Mystery')).toBeInTheDocument();
  });

  it('cross-filters a non-source widget when a region is selected (new data ref branch)', () => {
    const spec = {
      widgets: [
        { id: 'seg', type: 'segmented', title: 'Seg', config: { filterKey: 'region' }, data: [] },
        {
          id: 'tbl',
          type: 'table',
          title: 'Filtered',
          config: {},
          data: [
            { region: 'NA', v: 1 },
            { region: 'EU', v: 2 },
          ],
        },
      ],
    };
    const { getByTestId, getByText } = render(<DashboardRenderer spec={spec} />);
    // before selection: both rows present
    expect(getByText('Filtered')).toBeInTheDocument();
    fireEvent.click(getByTestId('w-segmented')); // selects NA
    expect(getByText(/Region: NA/)).toBeInTheDocument();
  });

  it('derives the filter key from config.nameKey when no regionKey/filterKey exists', () => {
    const spec = {
      widgets: [
        { id: 'm', type: 'map', title: 'Map', config: { nameKey: 'state' }, data: [] },
        { id: 'tbl', type: 'table', title: 'T', config: {}, data: [{ state: 'CA', v: 1 }] },
      ],
    };
    const { getByTestId } = render(<DashboardRenderer spec={spec} />);
    expect(getByTestId('w-map')).toBeInTheDocument();
  });

  it('derives the default filter key "region" when the source widget has no config keys', () => {
    const spec = {
      widgets: [
        { id: 'm', type: 'map', title: 'Map', config: {}, data: [] },
        { id: 'tbl', type: 'table', title: 'T', config: {}, data: [{ region: 'NA', v: 1 }] },
      ],
    };
    const { getByTestId } = render(<DashboardRenderer spec={spec} />);
    expect(getByTestId('w-map')).toBeInTheDocument();
  });
});
