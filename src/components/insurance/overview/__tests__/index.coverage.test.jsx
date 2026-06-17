import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ── Mocks for sibling/common modules ──
vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

vi.mock('../../common/data', () => ({
  DEP_COLORS: { spouse: '#1', father: '#2', mother: '#3', children: '#4' },
}));

vi.mock('../../common/utils.js', () => ({
  buildLocationOverviewData: vi.fn(() => [{ location: 'X', total: 1 }]),
  getFilteredEmployees: vi.fn(({ employees }) => employees),
  getOverviewStatus: vi.fn((status, enrollmentClosed) => {
    if (status === 'approved') return 'completed';
    if (enrollmentClosed && (status === 'not_accessed' || status === 'closed')) return 'missed';
    return 'pending';
  }),
  isEnrollmentClosed: vi.fn(() => false),
}));

vi.mock('../../common/api-batches', () => ({
  fetchBatchConfigs: vi.fn(),
  getActiveBatchConfig: vi.fn(),
}));

vi.mock('../api-employees', () => ({
  fetchEmployees: vi.fn(),
  fetchEmployeeDependents: vi.fn(),
}));

vi.mock('../api-batch-summary', () => ({
  fetchBatchSummary: vi.fn(),
  transformBatchSummary: vi.fn(),
}));

// MetricCard stub — clickable and exposes label/value/active
vi.mock('../../common/MetricCard', () => ({
  MetricCard: ({ label, value, active, onClick, isLoading }) => (
    <button
      type="button"
      data-testid={`metric-${isLoading ? 'loading' : label}`}
      data-active={String(!!active)}
      data-value={value}
      onClick={onClick}
    >
      {label}: {value}
    </button>
  ),
}));

vi.mock('../emp-breakdown-table/Index', () => ({
  default: ({ employees, isLoading, statusFilter, onClearStatusFilter, employeeDependents }) => (
    <div
      data-testid={`emp-table${isLoading ? '-loading' : ''}`}
      data-count={employees ? employees.length : 'none'}
      data-status={statusFilter ?? 'null'}
      data-deps={employeeDependents ? Object.keys(employeeDependents).length : 'none'}
    >
      <button type="button" data-testid="clear-filter" onClick={onClearStatusFilter}>
        clear
      </button>
    </div>
  ),
}));

vi.mock('../SummaryCard', () => ({
  default: ({ rangePremium, perfPct, isLoading }) => (
    <div
      data-testid={`summary${isLoading ? '-loading' : ''}`}
      data-premium={rangePremium}
      data-perf={perfPct}
    />
  ),
}));

vi.mock('../LocationOverviewPanel', () => ({
  default: ({ data, subtitle, isLoading }) => (
    <div
      data-testid={`loc-panel${isLoading ? '-loading' : ''}`}
      data-count={data ? data.length : 'none'}
      data-subtitle={subtitle}
    />
  ),
}));

vi.mock('../dependent-donut-chart/DependentDonutChar', () => ({
  default: ({ data, isLoading }) => (
    <div
      data-testid={`donut${isLoading ? '-loading' : ''}`}
      data-spouse={data?.[0]?.value}
      data-father={data?.[1]?.value}
      data-mother={data?.[2]?.value}
      data-children={data?.[3]?.value}
    />
  ),
}));

import OverviewComp from '../index.jsx';
import { getActiveBatchConfig } from '../../common/api-batches';
import { fetchEmployees, fetchEmployeeDependents } from '../api-employees';
import { fetchBatchSummary, transformBatchSummary } from '../api-batch-summary';
import { getFilteredEmployees, isEnrollmentClosed } from '../../common/utils.js';

function renderOverview(props) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <OverviewComp {...props} />
    </QueryClientProvider>
  );
}

const baseRangeProps = {
  filterMode: 'range',
  activeBatch: null,
  selectedMonth: null,
  fromDate: new Date('2026-01-01'),
  toDate: new Date('2026-12-31'),
};

beforeEach(() => {
  vi.clearAllMocks();
  // default util re-impl after clear
  getFilteredEmployees.mockImplementation(({ employees }) => employees);
  isEnrollmentClosed.mockReturnValue(false);
});

describe('OverviewComp — range mode', () => {
  it('renders loading skeletons while employees query is loading', async () => {
    // never-resolving promise keeps query in loading state
    fetchEmployees.mockReturnValue(new Promise(() => {}));
    fetchEmployeeDependents.mockReturnValue(new Promise(() => {}));

    renderOverview(baseRangeProps);

    expect(screen.getAllByTestId('metric-loading').length).toBe(4);
    expect(screen.getByTestId('emp-table-loading')).toBeInTheDocument();
    expect(screen.getByTestId('donut-loading')).toBeInTheDocument();
    expect(screen.getByTestId('summary-loading')).toBeInTheDocument();
    expect(screen.getByTestId('loc-panel-loading')).toBeInTheDocument();
  });

  it('renders error state with message and retries on click', async () => {
    fetchEmployees.mockRejectedValue(new Error('boom'));
    fetchEmployeeDependents.mockResolvedValue({});

    renderOverview(baseRangeProps);

    await screen.findByText('boom');
    const retry = screen.getByRole('button', { name: 'Retry' });
    fireEvent.click(retry);
    // refetch triggers fetchEmployees again
    await waitFor(() => expect(fetchEmployees.mock.calls.length).toBeGreaterThan(1));
  });

  it('renders default error message when error has no message', async () => {
    // reject with object lacking message
    fetchEmployees.mockRejectedValue({});
    fetchEmployeeDependents.mockResolvedValue({});

    renderOverview(baseRangeProps);

    await screen.findByText('Failed to load overview data.');
  });

  it('renders data with metrics, table, donut aggregation and location panel', async () => {
    const employees = [
      { id: 'e1', status: 'approved', cost: 1000, deadline: '2026-02-01' },
      { id: 'e2', status: 'not_accessed', cost: 500, deadline: '2026-03-01' },
      { id: 'e3', status: 'closed', cost: 200, deadline: '2026-04-01' },
    ];
    const deps = {
      e1: { spouse: 1, father: 1, mother: 0, children: 2 },
      e2: { spouse: 0, father: 0, mother: 1, children: 0 },
    };
    fetchEmployees.mockResolvedValue(employees);
    fetchEmployeeDependents.mockResolvedValue(deps);

    renderOverview(baseRangeProps);

    // Wait for data render
    const total = await screen.findByTestId('metric-Total employees');
    expect(total).toHaveAttribute('data-value', '3');

    // e1 approved -> completed (1). e2/e3 not closed -> pending (2). missed 0.
    expect(screen.getByTestId('metric-Enrolled')).toHaveAttribute('data-value', '1');
    // pending metric shown because metrics.pending > 0
    expect(screen.getByTestId('metric-Pending')).toHaveAttribute('data-value', '2');
    // missed metric not shown in range mode when missed === 0
    expect(screen.queryByTestId('metric-Did not enroll')).not.toBeInTheDocument();

    // donut aggregation: spouse 1, father 1, mother 1, children 2
    const donut = screen.getByTestId('donut');
    expect(donut).toHaveAttribute('data-spouse', '1');
    expect(donut).toHaveAttribute('data-father', '1');
    expect(donut).toHaveAttribute('data-mother', '1');
    expect(donut).toHaveAttribute('data-children', '2');

    // summary perfPct: 1/3 -> 33
    expect(screen.getByTestId('summary')).toHaveAttribute('data-perf', '33');
    // rangePremium: only approved e1 cost 1000
    expect(screen.getByTestId('summary')).toHaveAttribute('data-premium', '1000');

    // location panel populated (mocked buildLocationOverviewData returns 1)
    expect(screen.getByTestId('loc-panel')).toHaveAttribute('data-count', '1');
    expect(screen.getByTestId('loc-panel').getAttribute('data-subtitle')).toContain('–');
  });

  it('toggles status filter via metric click and clears it', async () => {
    const employees = [
      { id: 'e1', status: 'approved', cost: 1000, deadline: '2026-02-01' },
      { id: 'e2', status: 'not_accessed', cost: 500, deadline: '2026-03-01' },
    ];
    fetchEmployees.mockResolvedValue(employees);
    fetchEmployeeDependents.mockResolvedValue({});

    renderOverview(baseRangeProps);

    const enrolled = await screen.findByTestId('metric-Enrolled');
    // initially Total active (statusFilter null)
    expect(screen.getByTestId('metric-Total employees')).toHaveAttribute('data-active', 'true');

    // click Enrolled -> statusFilter 'completed'
    fireEvent.click(enrolled);
    await waitFor(() =>
      expect(screen.getByTestId('metric-Enrolled')).toHaveAttribute('data-active', 'true')
    );
    // table filtered to completed (e1 only)
    expect(screen.getByTestId('emp-table')).toHaveAttribute('data-count', '1');
    expect(screen.getByTestId('emp-table')).toHaveAttribute('data-status', 'completed');

    // click again toggles off
    fireEvent.click(screen.getByTestId('metric-Enrolled'));
    await waitFor(() =>
      expect(screen.getByTestId('metric-Total employees')).toHaveAttribute('data-active', 'true')
    );
    expect(screen.getByTestId('emp-table')).toHaveAttribute('data-count', '2');

    // re-apply, then clear via child callback / Total click
    fireEvent.click(screen.getByTestId('metric-Enrolled'));
    await waitFor(() =>
      expect(screen.getByTestId('emp-table')).toHaveAttribute('data-status', 'completed')
    );
    fireEvent.click(screen.getByTestId('clear-filter'));
    await waitFor(() =>
      expect(screen.getByTestId('emp-table')).toHaveAttribute('data-status', 'null')
    );

    // clicking Total directly also resets to null
    fireEvent.click(screen.getByTestId('metric-Enrolled'));
    await waitFor(() =>
      expect(screen.getByTestId('emp-table')).toHaveAttribute('data-status', 'completed')
    );
    fireEvent.click(screen.getByTestId('metric-Total employees'));
    await waitFor(() =>
      expect(screen.getByTestId('emp-table')).toHaveAttribute('data-status', 'null')
    );
  });

  it('shows missed metric in range mode when enrollment closed and uses default donut when no deps', async () => {
    isEnrollmentClosed.mockReturnValue(true);
    const employees = [
      { id: 'e1', status: 'not_accessed', cost: 0, deadline: '2025-01-01' },
      { id: 'e2', status: 'approved', cost: 0, deadline: '2025-01-01' },
    ];
    fetchEmployees.mockResolvedValue(employees);
    // no dependents -> default zeroed donut
    fetchEmployeeDependents.mockResolvedValue(null);

    renderOverview(baseRangeProps);

    await screen.findByTestId('metric-Total employees');
    // e1 missed (closed + not_accessed), e2 completed
    expect(screen.getByTestId('metric-Did not enroll')).toHaveAttribute('data-value', '1');
    // pending == 0 so Pending metric hidden
    expect(screen.queryByTestId('metric-Pending')).not.toBeInTheDocument();

    const donut = screen.getByTestId('donut');
    expect(donut).toHaveAttribute('data-spouse', '0');
    expect(donut).toHaveAttribute('data-children', '0');
  });

  it('toggles Pending and Did-not-enroll status filters when all metrics visible', async () => {
    // closed enrollment in range mode -> both pending and missed metrics visible
    isEnrollmentClosed.mockImplementation((emp) => emp.id === 'e3');
    const employees = [
      { id: 'e1', status: 'approved', cost: 0, deadline: '2026-02-01' }, // completed
      { id: 'e2', status: 'not_accessed', cost: 0, deadline: '2026-03-01' }, // pending (not closed)
      { id: 'e3', status: 'closed', cost: 0, deadline: '2025-01-01' }, // missed (closed)
    ];
    fetchEmployees.mockResolvedValue(employees);
    fetchEmployeeDependents.mockResolvedValue({});

    renderOverview(baseRangeProps);

    const pending = await screen.findByTestId('metric-Pending');
    const missed = screen.getByTestId('metric-Did not enroll');
    expect(pending).toHaveAttribute('data-value', '1');
    expect(missed).toHaveAttribute('data-value', '1');

    // click Pending -> toggleStatusFilter('pending') (line 258)
    fireEvent.click(pending);
    await waitFor(() =>
      expect(screen.getByTestId('emp-table')).toHaveAttribute('data-status', 'pending')
    );
    expect(screen.getByTestId('metric-Pending')).toHaveAttribute('data-active', 'true');

    // click Did not enroll -> toggleStatusFilter('missed') (line 276)
    fireEvent.click(screen.getByTestId('metric-Did not enroll'));
    await waitFor(() =>
      expect(screen.getByTestId('emp-table')).toHaveAttribute('data-status', 'missed')
    );
    expect(screen.getByTestId('metric-Did not enroll')).toHaveAttribute('data-active', 'true');
  });

  it('handles empty employee list (perfPct 0, empty location data)', async () => {
    fetchEmployees.mockResolvedValue([]);
    fetchEmployeeDependents.mockResolvedValue({});

    renderOverview(baseRangeProps);

    await screen.findByTestId('metric-Total employees');
    expect(screen.getByTestId('metric-Total employees')).toHaveAttribute('data-value', '0');
    expect(screen.getByTestId('summary')).toHaveAttribute('data-perf', '0');
    // filteredEmps empty -> locationOverview []
    expect(screen.getByTestId('loc-panel')).toHaveAttribute('data-count', '0');
  });
});

describe('OverviewComp — batch mode', () => {
  it('renders batch data using transformBatchSummary and active batch config', async () => {
    getActiveBatchConfig.mockReturnValue({
      id: 'batch_1',
      batchMonth: '2026-06',
      label: 'June Batch',
      status: 'active',
    });
    fetchBatchSummary.mockResolvedValue({ raw: true });
    transformBatchSummary.mockReturnValue({
      employees: [
        { id: 'b1', status: 'approved', cost: 700, batch: 'batch_1' },
        { id: 'b2', status: 'not_accessed', cost: 0, batch: 'batch_1' },
      ],
      employeeDependents: { b1: { spouse: 2, father: 0, mother: 1, children: 3 } },
      batchInfo: { status: 'active', label: 'June Batch' },
    });

    renderOverview({
      filterMode: 'batch',
      activeBatch: 'batch_1',
      selectedMonth: '2026-06',
      fromDate: null,
      toDate: null,
    });

    await screen.findByTestId('metric-Total employees');
    expect(screen.getByTestId('metric-Total employees')).toHaveAttribute('data-value', '2');
    expect(screen.getByTestId('metric-Enrolled')).toHaveAttribute('data-value', '1');
    // active batch -> Pending metric shown even though some pending
    expect(screen.getByTestId('metric-Pending')).toBeInTheDocument();
    // not completed -> missed metric hidden
    expect(screen.queryByTestId('metric-Did not enroll')).not.toBeInTheDocument();

    // batch subtitle uses batch label
    expect(screen.getByTestId('loc-panel').getAttribute('data-subtitle')).toContain('June Batch');

    // donut from batch employeeDependents
    const donut = screen.getByTestId('donut');
    expect(donut).toHaveAttribute('data-spouse', '2');
    expect(donut).toHaveAttribute('data-children', '3');
  });

  it('shows missed metric for completed batch and computes missed via batchEnrollmentClosed', async () => {
    getActiveBatchConfig.mockReturnValue({
      id: 'batch_1',
      batchMonth: '2026-05',
      label: 'May Batch',
      status: 'completed',
    });
    fetchBatchSummary.mockResolvedValue({ raw: true });
    transformBatchSummary.mockReturnValue({
      employees: [
        { id: 'b1', status: 'approved', cost: 700, batch: 'batch_1' },
        { id: 'b2', status: 'not_accessed', cost: 0, batch: 'batch_1' },
        { id: 'b3', status: 'closed', cost: 0, batch: 'batch_1' },
      ],
      employeeDependents: {},
      batchInfo: { status: 'completed', label: 'May Batch' },
    });

    renderOverview({
      filterMode: 'batch',
      activeBatch: 'batch_1',
      selectedMonth: '2026-05',
      fromDate: null,
      toDate: null,
    });

    await screen.findByTestId('metric-Total employees');
    // completed batch: batchEnrollmentClosed true -> b2/b3 missed (2), b1 completed
    expect(screen.getByTestId('metric-Enrolled')).toHaveAttribute('data-value', '1');
    expect(screen.getByTestId('metric-Did not enroll')).toHaveAttribute('data-value', '2');
    // completed batch with pending 0 -> Pending hidden
    expect(screen.queryByTestId('metric-Pending')).not.toBeInTheDocument();
  });

  it('handles batch mode with null active config (disabled query, empty data view)', async () => {
    getActiveBatchConfig.mockReturnValue(null);
    // With no active config, batch-summary query is disabled (idle, not loading).
    fetchBatchSummary.mockResolvedValue({ raw: true });
    transformBatchSummary.mockReturnValue(null);

    renderOverview({
      filterMode: 'batch',
      activeBatch: 'batch_1',
      selectedMonth: '2026-05',
      fromDate: null,
      toDate: null,
    });

    // Disabled query -> not loading -> data view with empty employees.
    // batchSummary is null -> employees undefined -> filteredEmps [] -> total 0.
    const total = await screen.findByTestId('metric-Total employees');
    expect(total).toHaveAttribute('data-value', '0');
    // batchInfo null -> subtitle falls back to "Batch"
    expect(screen.getByTestId('loc-panel').getAttribute('data-subtitle')).toContain('Batch');
    // batch-summary queryFn never invoked because query disabled
    expect(fetchBatchSummary).not.toHaveBeenCalled();
    // transformBatchSummary short-circuited (no batchSummaryRaw)
    expect(transformBatchSummary).not.toHaveBeenCalled();
  });
});
