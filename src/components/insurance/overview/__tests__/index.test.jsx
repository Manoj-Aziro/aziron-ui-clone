import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  states: {},
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }) => {
    const key = queryKey[0];
    return (
      mocks.states[key] || {
        data: undefined,
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      }
    );
  },
}));

vi.mock('../../common/data', () => ({
  DEP_COLORS: { spouse: '#1', father: '#2', mother: '#3', children: '#4' },
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

vi.mock('../../common/MetricCard', () => ({
  MetricCard: ({ label, value, isLoading, onClick }) =>
    isLoading ? (
      <div data-testid="metric-loading" />
    ) : (
      <button data-testid="metric" onClick={onClick}>
        {label}: {value}
      </button>
    ),
}));

vi.mock('../../common/utils.js', () => ({
  buildLocationOverviewData: () => [{ location: 'NYC' }],
  getFilteredEmployees: ({ employees }) => employees ?? [],
  getOverviewStatus: (status) => (status === 'approved' ? 'completed' : 'pending'),
  isEnrollmentClosed: () => false,
}));

vi.mock('../../common/api-batches', () => ({
  fetchBatchConfigs: vi.fn(),
  getActiveBatchConfig: () => ({ label: 'Batch 1', batchMonth: '2026-04-01' }),
}));

vi.mock('../api-employees', () => ({
  fetchEmployees: vi.fn(),
  fetchEmployeeDependents: vi.fn(),
}));

vi.mock('../api-batch-summary', () => ({
  fetchBatchSummary: vi.fn(),
  transformBatchSummary: () => ({
    employees: [
      { id: 'e1', status: 'approved', cost: 1000 },
      { id: 'e2', status: 'pending', cost: 500 },
    ],
    employeeDependents: { e1: { spouse: 1, father: 1, mother: 1, children: 2 } },
    batchInfo: { label: 'Batch 1', status: 'active' },
  }),
}));

vi.mock('../emp-breakdown-table/Index', () => ({
  default: (p) => <div data-testid="emp-table">{p.isLoading ? 'loading' : 'table'}</div>,
}));

vi.mock('../SummaryCard', () => ({
  default: () => <div data-testid="summary-card" />,
}));

vi.mock('../LocationOverviewPanel', () => ({
  default: () => <div data-testid="location-panel" />,
}));

vi.mock('../dependent-donut-chart/DependentDonutChar', () => ({
  default: () => <div data-testid="donut-chart" />,
}));

vi.mock('lucide-react', () => ({
  CheckCircle2: () => <span />,
  Clock: () => <span />,
  Users: () => <span />,
  X: () => <span />,
}));

import OverviewComp from '../index';

const baseProps = {
  filterMode: 'batch',
  activeBatch: 'batch_1',
  selectedMonth: new Date('2026-04-01'),
  fromDate: new Date('2026-04-01'),
  toDate: new Date('2026-04-30'),
};

function setState(key, state) {
  mocks.states[key] = {
    data: undefined,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    ...state,
  };
}

describe('OverviewComp', () => {
  beforeEach(() => {
    mocks.states = {};
  });

  it('renders loading state with metric skeletons', () => {
    setState('batch-configs', { isLoading: true });
    setState('batch-summary', { isLoading: true });
    render(<OverviewComp {...baseProps} />);
    expect(screen.getAllByTestId('metric-loading').length).toBeGreaterThan(0);
  });

  it('renders error state with retry button', () => {
    const refetch = vi.fn();
    setState('batch-summary', { isError: true, error: { message: 'fail' }, refetch });
    render(<OverviewComp {...baseProps} />);
    expect(screen.getByText('fail')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(refetch).toHaveBeenCalled();
  });

  it('renders data state in batch mode', () => {
    setState('batch-summary', { data: { some: 'raw' } });
    render(<OverviewComp {...baseProps} />);
    expect(screen.getByTestId('emp-table')).toBeInTheDocument();
    expect(screen.getByTestId('donut-chart')).toBeInTheDocument();
    expect(screen.getByTestId('summary-card')).toBeInTheDocument();
    expect(screen.getByTestId('location-panel')).toBeInTheDocument();
    expect(screen.getByText(/Total employees/)).toBeInTheDocument();
  });

  it('toggles a status filter when a metric is clicked', () => {
    setState('batch-summary', { data: { some: 'raw' } });
    render(<OverviewComp {...baseProps} />);
    const metrics = screen.getAllByTestId('metric');
    fireEvent.click(metrics[0]);
    fireEvent.click(metrics[1]);
    expect(screen.getByTestId('emp-table')).toBeInTheDocument();
  });

  it('renders data state in range mode', () => {
    setState('employees', {
      data: [
        { id: 'e1', status: 'approved', cost: 1000 },
        { id: 'e2', status: 'pending', cost: 500 },
      ],
    });
    setState('employee-dependents', {
      data: { e1: { spouse: 1, father: 0, mother: 0, children: 1 } },
    });
    render(<OverviewComp {...baseProps} filterMode="range" />);
    expect(screen.getByTestId('emp-table')).toBeInTheDocument();
    expect(screen.getByText(/Total employees/)).toBeInTheDocument();
  });

  it('renders empty data without crashing', () => {
    setState('batch-summary', { data: undefined });
    render(<OverviewComp {...baseProps} />);
    expect(screen.getByTestId('emp-table')).toBeInTheDocument();
  });
});
