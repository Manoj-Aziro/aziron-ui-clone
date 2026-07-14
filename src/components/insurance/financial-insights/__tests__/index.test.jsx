import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const qMocks = vi.hoisted(() => ({
  byKey: {},
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }) =>
    qMocks.byKey[queryKey[0]] ?? {
      data: undefined,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    },
}));

vi.mock('../FinancialStats', () => ({
  FinancialStats: (p) => (
    <div data-testid="financial-stats">{p.isLoading ? 'loading' : `tp:${p.totalPremium}`}</div>
  ),
}));

vi.mock('../PremiumTrendChart', () => ({
  PremiumTrendChart: (p) => (
    <div data-testid="trend-chart">{p.isLoading ? 'loading' : 'chart'}</div>
  ),
}));

vi.mock('../DependentCostTable', () => ({
  DependentCostTable: (p) => <div data-testid="dependent-table">{p.subtitle}</div>,
}));

vi.mock('../LocationCostTable', () => ({
  LocationCostTable: (p) => <div data-testid="location-table">{p.showWarning ? 'warn' : 'ok'}</div>,
}));

vi.mock('../ReportDownloadsPanel', () => ({
  ReportDownloadsPanel: () => <div data-testid="report-panel" />,
}));

vi.mock('../utils', () => ({
  getFilteredEmployees: ({ employees }) => employees ?? [],
  buildDependentCostDistribution: () => ({ rows: [], totals: {} }),
  buildLocationCostFromEmployees: (emps) =>
    emps.length ? [{ location: 'Bangalore', employees: 10, enrolled: 8, cost: 100, prev: 90 }] : [],
  buildPremiumTrendFromBatchSummary: () => [{ month: 'Apr', premium: 100 }],
}));

vi.mock('../../overview/api-employees', () => ({
  fetchEmployees: vi.fn(),
  fetchEmployeeDependents: vi.fn(),
}));

vi.mock('../../overview/api-batch-summary', () => ({
  fetchBatchSummary: vi.fn(),
  transformBatchSummary: (raw, cfg) => ({
    employees: [{ status: 'approved', cost: 5000, location: 'Bangalore' }],
    employeeDependents: {},
    rangePremium: 5000,
    metrics: { total: 10, completed: 8 },
    label: cfg?.label,
  }),
}));

vi.mock('../api-financials', () => ({
  fetchLocationCost: vi.fn(),
}));

vi.mock('../../common/api-batches', () => ({
  fetchBatchConfigs: vi.fn(),
  getActiveBatchConfig: () => ({
    label: 'Batch 1',
    dateRange: 'Apr 2026',
    batchMonth: '2026-04-01',
  }),
}));

import FinancialTab from '../index';

const BASE_PROPS = {
  filterMode: 'batch',
  activeBatch: 'batch_1',
  selectedMonth: new Date('2026-04-01'),
  fromDate: '2026-04-01',
  toDate: '2026-04-30',
};

function setKeys(map) {
  qMocks.byKey = map;
}

const READY = { data: undefined, isLoading: false, isError: false, error: null, refetch: vi.fn() };

describe('FinancialTab', () => {
  beforeEach(() => {
    qMocks.byKey = {};
  });

  it('renders loading state in batch mode', () => {
    setKeys({
      'batch-configs': { ...READY, data: {} },
      'batch-summary': { ...READY, isLoading: true },
    });
    render(<FinancialTab {...BASE_PROPS} />);
    expect(screen.getByTestId('financial-stats')).toHaveTextContent('loading');
  });

  it('renders error state in batch mode with retry', () => {
    const refetch = vi.fn();
    setKeys({
      'batch-configs': { ...READY, data: {} },
      'batch-summary': { ...READY, isError: true, error: { message: 'fin fail' }, refetch },
    });
    render(<FinancialTab {...BASE_PROPS} />);
    expect(screen.getByText('fin fail')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(refetch).toHaveBeenCalled();
  });

  it('renders error fallback message', () => {
    setKeys({
      'batch-configs': { ...READY, data: {} },
      'batch-summary': { ...READY, isError: true, error: null, refetch: vi.fn() },
    });
    render(<FinancialTab {...BASE_PROPS} />);
    expect(screen.getByText('Failed to load financial data.')).toBeInTheDocument();
  });

  it('renders populated batch-mode dashboard with derived totals', () => {
    setKeys({
      'batch-configs': { ...READY, data: { 2026: {} } },
      'batch-summary': { ...READY, data: { months: [] } },
      'location-cost': { ...READY, data: [] },
    });
    render(<FinancialTab {...BASE_PROPS} />);
    // batch totals derive from transformBatchSummary -> rangePremium 5000
    expect(screen.getByTestId('financial-stats')).toHaveTextContent('tp:5000');
    expect(screen.getByTestId('trend-chart')).toBeInTheDocument();
    expect(screen.getByTestId('dependent-table')).toHaveTextContent('Batch 1 · Apr 2026');
  });

  it('renders range mode dashboard', () => {
    setKeys({
      employees: { ...READY, data: [{ status: 'approved', cost: 2000, location: 'Pune' }] },
      'employee-dependents': { ...READY, data: {} },
      'location-cost': { ...READY, data: [{ location: 'Pune', employees: 5, enrolled: 4 }] },
    });
    render(<FinancialTab {...BASE_PROPS} filterMode="range" />);
    expect(screen.getByTestId('financial-stats')).toBeInTheDocument();
    // subtitle uses fromDate – toDate in range mode
    expect(screen.getByTestId('dependent-table')).toHaveTextContent('2026-04-01 – 2026-04-30');
  });

  it('range mode loading state', () => {
    setKeys({
      employees: { ...READY, isLoading: true },
      'employee-dependents': { ...READY, isLoading: true },
    });
    render(<FinancialTab {...BASE_PROPS} filterMode="range" />);
    expect(screen.getByTestId('financial-stats')).toHaveTextContent('loading');
  });

  it('range mode shows location warning when no employee-derived data', () => {
    setKeys({
      employees: { ...READY, data: [] },
      'employee-dependents': { ...READY, data: {} },
      'location-cost': { ...READY, data: [{ location: 'X', employees: 1, enrolled: 0 }] },
    });
    render(<FinancialTab {...BASE_PROPS} filterMode="range" />);
    // locationData empty -> showWarning true in range mode
    expect(screen.getByTestId('location-table')).toHaveTextContent('warn');
  });

  it('batch mode with null batchConfig still renders', () => {
    setKeys({
      'batch-configs': { ...READY, data: undefined },
      'batch-summary': { ...READY, data: undefined },
      'location-cost': { ...READY, data: [] },
    });
    render(<FinancialTab {...BASE_PROPS} />);
    expect(screen.getByTestId('financial-stats')).toBeInTheDocument();
  });
});
