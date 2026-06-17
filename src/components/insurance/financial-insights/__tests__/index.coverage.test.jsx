import { screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderWithQueryClient } from '../../../../../tests/utils/renderWithQueryClient';

// ── Mock child components so we can assert on the props passed to them. ──
vi.mock('../FinancialStats', () => ({
  FinancialStats: (props) => (
    <div
      data-testid="financial-stats"
      data-loading={String(!!props.isLoading)}
      data-total-premium={props.totalPremium}
      data-avg={props.avgCostPerEmp}
      data-util={props.utilizationPct}
      data-enrolled={props.totalEnrolled}
      data-employees={props.totalEmployees}
    />
  ),
}));

vi.mock('../PremiumTrendChart', () => ({
  PremiumTrendChart: (props) => (
    <div
      data-testid="premium-trend"
      data-loading={String(!!props.isLoading)}
      data-count={Array.isArray(props.data) ? props.data.length : -1}
    />
  ),
}));

vi.mock('../DependentCostTable', () => ({
  DependentCostTable: (props) => (
    <div
      data-testid="dependent-cost"
      data-loading={String(!!props.isLoading)}
      data-subtitle={props.subtitle}
      data-rows={Array.isArray(props.rows) ? props.rows.length : -1}
    />
  ),
}));

vi.mock('../LocationCostTable', () => ({
  LocationCostTable: (props) => (
    <div
      data-testid="location-cost"
      data-loading={String(!!props.isLoading)}
      data-warning={String(!!props.showWarning)}
      data-rows={Array.isArray(props.rows) ? props.rows.length : -1}
    />
  ),
}));

vi.mock('../ReportDownloadsPanel', () => ({
  ReportDownloadsPanel: (props) => (
    <div data-testid="report-downloads" data-loading={String(!!props.isLoading)} />
  ),
}));

// ── Mock the API modules. ──
const mocks = vi.hoisted(() => ({
  fetchEmployees: vi.fn(),
  fetchEmployeeDependents: vi.fn(),
  fetchBatchSummary: vi.fn(),
  fetchLocationCost: vi.fn(),
  fetchBatchConfigs: vi.fn(),
}));

vi.mock('../../overview/api-employees', () => ({
  fetchEmployees: mocks.fetchEmployees,
  fetchEmployeeDependents: mocks.fetchEmployeeDependents,
}));

vi.mock('../../overview/api-batch-summary', () => ({
  fetchBatchSummary: mocks.fetchBatchSummary,
  // Use the real transform behaviour through a simple stub that returns a
  // controllable batch summary shape.
  transformBatchSummary: (raw, cfg) => raw?.__transformed ?? { ...raw, __cfg: cfg },
}));

vi.mock('../api-financials', () => ({
  fetchLocationCost: mocks.fetchLocationCost,
}));

vi.mock('../../common/api-batches', () => ({
  fetchBatchConfigs: mocks.fetchBatchConfigs,
  getActiveBatchConfig: (configs, batchName, date) => {
    if (!configs) return null;
    return {
      id: batchName,
      label: `Batch ${batchName}`,
      dateRange: 'Jun 2026',
      batchName,
      batchMonth: '2026-06',
      __date: date,
    };
  },
}));

import FinancialTab from '../index';

const RANGE_EMPLOYEES = [
  // approved + in range → contributes to premium & location reduce
  {
    id: 'e1',
    status: 'approved',
    cost: 1000,
    location: 'Bangalore',
    deadline: '2026-06-10',
    batch: 'batch_1',
  },
  // not approved → excluded from premium sum but still counted in employees
  {
    id: 'e2',
    status: 'pending',
    cost: 500,
    location: 'Bangalore',
    deadline: '2026-06-12',
    batch: 'batch_1',
  },
  // out of range → filtered out
  {
    id: 'e3',
    status: 'approved',
    cost: 9999,
    location: 'Chennai',
    deadline: '2025-01-01',
    batch: 'batch_1',
  },
];

const LOCATION_COST = [
  { location: 'Bangalore', short: 'BLR', employees: 2, enrolled: 1, cost: 1000, prev: 900 },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetchEmployees.mockResolvedValue(RANGE_EMPLOYEES);
  mocks.fetchEmployeeDependents.mockResolvedValue({
    e1: { spouse: 1, father: 0, mother: 0, children: 1 },
  });
  mocks.fetchLocationCost.mockResolvedValue(LOCATION_COST);
  mocks.fetchBatchConfigs.mockResolvedValue({ data: { '2026': {} } });
});

describe('FinancialTab (financial-insights/index)', () => {
  it('shows loading skeletons while range data is loading', () => {
    // Never-resolving promises keep the queries in the loading state.
    mocks.fetchEmployees.mockReturnValue(new Promise(() => {}));
    mocks.fetchEmployeeDependents.mockReturnValue(new Promise(() => {}));

    renderWithQueryClient(
      <FinancialTab
        filterMode="range"
        activeBatch={null}
        selectedMonth={null}
        fromDate={new Date('2026-06-01')}
        toDate={new Date('2026-06-30')}
      />
    );

    expect(screen.getByTestId('financial-stats')).toHaveAttribute('data-loading', 'true');
    expect(screen.getByTestId('premium-trend')).toHaveAttribute('data-loading', 'true');
    expect(screen.getByTestId('dependent-cost')).toHaveAttribute('data-loading', 'true');
    expect(screen.getByTestId('location-cost')).toHaveAttribute('data-loading', 'true');
    expect(screen.getByTestId('report-downloads')).toHaveAttribute('data-loading', 'true');
  });

  it('renders financial data in range mode and computes stats from filtered employees', async () => {
    renderWithQueryClient(
      <FinancialTab
        filterMode="range"
        activeBatch={null}
        selectedMonth={null}
        fromDate={new Date('2026-06-01')}
        toDate={new Date('2026-06-30')}
      />
    );

    const stats = await screen.findByTestId('financial-stats');
    await waitFor(() => expect(stats).toHaveAttribute('data-loading', 'false'));

    // Only e1 (approved, in range) contributes to total premium.
    expect(stats).toHaveAttribute('data-total-premium', '1000');

    // Location-based totals come from buildLocationCostFromEmployees:
    // Bangalore has 2 employees (e1, e2), 1 enrolled (e1).
    expect(stats).toHaveAttribute('data-employees', '2');
    expect(stats).toHaveAttribute('data-enrolled', '1');
    // avg = round(1000/1) = 1000 ; util = round(1/2*100) = 50
    expect(stats).toHaveAttribute('data-avg', '1000');
    expect(stats).toHaveAttribute('data-util', '50');

    // Range subtitle includes the from/to dates.
    const dep = screen.getByTestId('dependent-cost');
    expect(dep.getAttribute('data-subtitle')).toContain('–');

    // Trend data is empty outside batch mode.
    expect(screen.getByTestId('premium-trend')).toHaveAttribute('data-count', '0');
  });

  it('shows location warning in range mode when no employee-derived location rows exist', async () => {
    // No employees in range → filteredEmps empty → locationData empty → warning.
    mocks.fetchEmployees.mockResolvedValue([
      {
        id: 'old',
        status: 'approved',
        cost: 100,
        location: 'Pune',
        deadline: '2020-01-01',
        batch: 'batch_1',
      },
    ]);

    renderWithQueryClient(
      <FinancialTab
        filterMode="range"
        activeBatch={null}
        selectedMonth={null}
        fromDate={new Date('2026-06-01')}
        toDate={new Date('2026-06-30')}
      />
    );

    const loc = await screen.findByTestId('location-cost');
    await waitFor(() => expect(loc).toHaveAttribute('data-warning', 'true'));
    // Falls back to locationCostData rows.
    expect(loc).toHaveAttribute('data-rows', String(LOCATION_COST.length));
  });

  it('renders financial data in batch mode using batch-summary metrics', async () => {
    const batchSummary = {
      __transformed: {
        employees: [
          {
            id: 'b1',
            status: 'approved',
            cost: 2000,
            location: 'Bangalore',
            deadline: '2026-06-15',
            batch: 'batch_1',
          },
        ],
        employeeDependents: { b1: { spouse: 0, father: 0, mother: 0, children: 0 } },
        metrics: { total: 10, completed: 7 },
        rangePremium: 50000,
      },
    };
    mocks.fetchBatchSummary.mockResolvedValue(batchSummary);

    renderWithQueryClient(
      <FinancialTab
        filterMode="batch"
        activeBatch="batch_1"
        selectedMonth="2026-06"
        fromDate={new Date('2026-06-01')}
        toDate={new Date('2026-06-30')}
      />
    );

    const stats = await screen.findByTestId('financial-stats');
    await waitFor(() => expect(stats).toHaveAttribute('data-loading', 'false'));

    // Batch mode derives the numbers directly from the batch summary.
    expect(stats).toHaveAttribute('data-total-premium', '50000');
    expect(stats).toHaveAttribute('data-employees', '10');
    expect(stats).toHaveAttribute('data-enrolled', '7');
    // avg = round(50000/7) = 7143 ; util = round(7/10*100) = 70
    expect(stats).toHaveAttribute('data-avg', '7143');
    expect(stats).toHaveAttribute('data-util', '70');

    // Batch subtitle uses the active batch label/dateRange.
    const dep = screen.getByTestId('dependent-cost');
    expect(dep.getAttribute('data-subtitle')).toContain('·');

    // No location warning in batch mode regardless of derived rows.
    expect(screen.getByTestId('location-cost')).toHaveAttribute('data-warning', 'false');
  });

  it('renders the error state with the error message and supports retry (range mode)', async () => {
    const refetched = vi.fn();
    // First call rejects to trigger the error branch.
    mocks.fetchEmployees.mockRejectedValueOnce(new Error('boom'));

    renderWithQueryClient(
      <FinancialTab
        filterMode="range"
        activeBatch={null}
        selectedMonth={null}
        fromDate={new Date('2026-06-01')}
        toDate={new Date('2026-06-30')}
      />
    );

    const msg = await screen.findByText('boom');
    expect(msg).toBeInTheDocument();

    const retry = screen.getByRole('button', { name: /retry/i });
    expect(retry).toBeInTheDocument();

    // Next fetch succeeds; clicking retry should refetch and render data.
    mocks.fetchEmployees.mockResolvedValue(RANGE_EMPLOYEES);
    fireEvent.click(retry);

    await screen.findByTestId('financial-stats');
  });

  it('renders the fallback error message in batch mode when error has no message', async () => {
    // Reject with an error object whose message is empty to hit the fallback text.
    mocks.fetchBatchSummary.mockRejectedValue({ message: '' });

    renderWithQueryClient(
      <FinancialTab
        filterMode="batch"
        activeBatch="batch_1"
        selectedMonth="2026-06"
        fromDate={new Date('2026-06-01')}
        toDate={new Date('2026-06-30')}
      />
    );

    expect(await screen.findByText('Failed to load financial data.')).toBeInTheDocument();
  });

  it('builds premium trend data from batch summary raw response in batch mode', async () => {
    // batchSummaryRaw is the raw object; buildPremiumTrendFromBatchSummary reads
    // batch_month / batch_name / total_premium off the raw response.
    const raw = {
      __transformed: {
        employees: [],
        employeeDependents: {},
        metrics: { total: 0, completed: 0 },
        rangePremium: 0,
      },
      batch_month: '2026-06-01',
      batch_name: 'batch_1',
      total_premium: 120000,
    };
    mocks.fetchBatchSummary.mockResolvedValue(raw);

    renderWithQueryClient(
      <FinancialTab
        filterMode="batch"
        activeBatch="batch_1"
        selectedMonth="2026-06"
        fromDate={new Date('2026-06-01')}
        toDate={new Date('2026-06-30')}
      />
    );

    const trend = await screen.findByTestId('premium-trend');
    // One trend point produced from the raw batch summary.
    await waitFor(() => expect(trend).toHaveAttribute('data-count', '1'));
  });
});
