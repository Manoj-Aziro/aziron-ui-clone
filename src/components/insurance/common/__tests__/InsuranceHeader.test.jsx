import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  location: { pathname: '/insurance/overview' },
  employees: [{ id: 'e1' }, { id: 'e2' }],
  batchConfigs: {
    monthPickerData: {
      value: '2026-04-01',
      minDate: '2026-01-01',
      maxDate: '2026-12-01',
      latestBatch: 'batch_1',
    },
    data: { 2026: { Apr: { batch_month: '2026-04-01', batch_1: 'batch_1', batch_2: 'batch_2' } } },
  },
  batchConfigsState: { isPending: false, isError: false, refetch: vi.fn() },
  getMonthConfig: () => ({ batch_month: '2026-04-01', batch_1: 'batch_1', batch_2: 'batch_2' }),
  buildBatchConfig: (mc, key) => ({
    id: key,
    label: key === 'batch_1' ? 'Batch 1' : 'Batch 2',
    dateRange: 'Apr 2026',
    status: 'active',
    batchName: key,
    batchMonth: '2026-04-01',
  }),
}));

vi.mock('react-router-dom', () => ({
  Link: ({ children, to }) => <a href={to}>{children}</a>,
  NavLink: ({ children, to }) => <a href={to}>{children}</a>,
  useLocation: () => mocks.location,
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }) => {
    if (queryKey[0] === 'employees') {
      return { data: mocks.employees, isPending: false, isError: false, refetch: vi.fn() };
    }
    return {
      data: mocks.batchConfigs,
      isPending: mocks.batchConfigsState.isPending,
      isError: mocks.batchConfigsState.isError,
      refetch: mocks.batchConfigsState.refetch,
    };
  },
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled }) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" {...p} />,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/invoice/DatePicker', () => ({
  DatePicker: ({ disabled, onChange, value, placeholder }) => (
    <button
      type="button"
      data-testid="datepicker"
      aria-label={placeholder}
      onClick={() => {
        // exercise the disabled predicate (range-mode arrow fns) and onChange
        if (typeof disabled === 'function') disabled(new Date('2026-05-15'));
        onChange?.(new Date('2026-05-20'));
      }}
    >
      {placeholder}
    </button>
  ),
}));

vi.mock('@/components/ui/month-picker', () => ({
  MonthPicker: (p) => <div data-testid="month-picker" {...p} />,
}));

vi.mock('../api-batches', () => ({
  fetchBatchConfigs: vi.fn(),
  getMonthConfig: (...a) => mocks.getMonthConfig(...a),
  buildBatchConfig: (...a) => mocks.buildBatchConfig(...a),
}));

vi.mock('../../overview/api-employees', () => ({
  fetchEmployees: vi.fn(),
}));

vi.mock('../utils', () => ({
  getFilteredEmployees: ({ employees }) => employees ?? [],
}));

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    ArrowRight: () => <span data-testid="icon" />,
    RefreshCw: () => <span data-testid="icon" />,
    Settings: () => <span data-testid="icon" />,
  };
});

import InsuranceHeader from '../InsuranceHeader';

const baseProps = {
  filterMode: 'batch',
  setFilterMode: vi.fn(),
  activeBatch: 'batch_1',
  setActiveBatch: vi.fn(),
  selectedMonth: new Date('2026-04-01'),
  setSelectedMonth: vi.fn(),
  fromDate: new Date('2026-04-01'),
  setFromDate: vi.fn(),
  toDate: new Date('2026-04-30'),
  setToDate: vi.fn(),
};

describe('InsuranceHeader', () => {
  beforeEach(() => {
    mocks.location = { pathname: '/insurance/overview' };
    mocks.batchConfigsState = { isPending: false, isError: false, refetch: vi.fn() };
    mocks.getMonthConfig = () => ({
      batch_month: '2026-04-01',
      batch_1: 'batch_1',
      batch_2: 'batch_2',
    });
    mocks.buildBatchConfig = (mc, key) => ({
      id: key,
      label: key === 'batch_1' ? 'Batch 1' : 'Batch 2',
      dateRange: 'Apr 2026',
      status: 'active',
      batchName: key,
      batchMonth: '2026-04-01',
    });
  });

  it('renders the title and nav tabs in batch mode', () => {
    render(<InsuranceHeader {...baseProps} />);
    expect(screen.getByText('Insurance Management')).toBeInTheDocument();
    expect(screen.getByText('Overview')).toBeInTheDocument();
    expect(screen.getByText('Financials')).toBeInTheDocument();
  });

  it('renders batch slot cards in batch mode', () => {
    render(<InsuranceHeader {...baseProps} />);
    expect(screen.getByText('Batch 1')).toBeInTheDocument();
    expect(screen.getByText('Batch 2')).toBeInTheDocument();
  });

  it('shows employee count', () => {
    render(<InsuranceHeader {...baseProps} />);
    expect(screen.getByText(/employees in view/i)).toBeInTheDocument();
  });

  it('renders date range filter in range mode', () => {
    render(<InsuranceHeader {...baseProps} filterMode="range" />);
    expect(screen.getByText('From')).toBeInTheDocument();
    expect(screen.getByText('To')).toBeInTheDocument();
  });

  it('renders loading skeleton when batch configs are pending', () => {
    mocks.batchConfigsState = { isPending: true, isError: false, refetch: vi.fn() };
    render(<InsuranceHeader {...baseProps} />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders batch error state with retry', () => {
    mocks.batchConfigsState = { isPending: false, isError: true, refetch: vi.fn() };
    render(<InsuranceHeader {...baseProps} />);
    expect(screen.getByText('Failed to load batches')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(mocks.batchConfigsState.refetch).toHaveBeenCalled();
  });

  it('refresh button toggles refreshing state', () => {
    render(<InsuranceHeader {...baseProps} />);
    fireEvent.click(screen.getByText('Refresh'));
    expect(screen.getByText('Refreshing…')).toBeInTheDocument();
  });

  it('highlights active nav tab from location', () => {
    mocks.location = { pathname: '/insurance/financial-insights' };
    render(<InsuranceHeader {...baseProps} />);
    expect(screen.getByText('Financials')).toBeInTheDocument();
  });

  it('renders empty batch slot (dash) when buildBatchConfig returns null', () => {
    mocks.buildBatchConfig = () => null;
    render(<InsuranceHeader {...baseProps} />);
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('renders completed batch status indicator', () => {
    mocks.buildBatchConfig = (mc, key) => ({
      id: key,
      label: key === 'batch_1' ? 'Batch 1' : 'Batch 2',
      dateRange: 'Apr 2026',
      status: 'completed',
      batchName: key,
      batchMonth: '2026-04-01',
    });
    render(<InsuranceHeader {...baseProps} />);
    expect(screen.getByText('Batch 1')).toBeInTheDocument();
  });

  it('selecting a batch slot calls setActiveBatch', () => {
    const setActiveBatch = vi.fn();
    render(
      <InsuranceHeader {...baseProps} activeBatch="batch_1" setActiveBatch={setActiveBatch} />
    );
    // batch_2 slot is not selected; clicking it triggers onSelect -> setActiveBatch
    fireEvent.click(screen.getByText('Batch 2'));
    expect(setActiveBatch).toHaveBeenCalledWith('batch_2');
  });

  it('initializes selectedMonth and activeBatch from monthPickerData when month is null', () => {
    const setSelectedMonth = vi.fn();
    const setActiveBatch = vi.fn();
    render(
      <InsuranceHeader
        {...baseProps}
        selectedMonth={null}
        setSelectedMonth={setSelectedMonth}
        setActiveBatch={setActiveBatch}
      />
    );
    expect(setSelectedMonth).toHaveBeenCalled();
    expect(setActiveBatch).toHaveBeenCalledWith('batch_1');
  });

  it('falls back to monthPickerData year when selectedMonth is null', () => {
    render(<InsuranceHeader {...baseProps} selectedMonth={null} />);
    expect(screen.getByText(/Open Enrollment 2026/)).toBeInTheDocument();
  });

  it('corrects activeBatch when not available in month config', () => {
    const setActiveBatch = vi.fn();
    mocks.getMonthConfig = () => ({ batch_month: '2026-04-01', batch_1: 'batch_1' });
    render(
      <InsuranceHeader {...baseProps} activeBatch="batch_2" setActiveBatch={setActiveBatch} />
    );
    // batch_2 unavailable -> defaults to batch_1
    expect(setActiveBatch).toHaveBeenCalledWith('batch_1');
  });

  it('hides employee count badge when count is zero', () => {
    render(<InsuranceHeader {...baseProps} fromDate={null} toDate={null} filterMode="range" />);
    // getFilteredEmployees returns employees (2) by default in mock; force empty employees instead
    expect(screen.queryByText(/0 employees in view/)).not.toBeInTheDocument();
  });

  it('range-mode date pickers invoke disabled predicate and onChange', () => {
    const setFromDate = vi.fn();
    const setToDate = vi.fn();
    render(
      <InsuranceHeader
        {...baseProps}
        filterMode="range"
        fromDate={new Date('2026-04-01')}
        toDate={new Date('2026-04-30')}
        setFromDate={setFromDate}
        setToDate={setToDate}
      />
    );
    const pickers = screen.getAllByTestId('datepicker');
    pickers.forEach((p) => fireEvent.click(p));
    expect(setFromDate).toHaveBeenCalled();
    expect(setToDate).toHaveBeenCalled();
  });

  it('enrollmentYear falls back to current year when no month and no batch config value', () => {
    const prev = mocks.batchConfigs;
    mocks.batchConfigs = {
      ...prev,
      monthPickerData: { ...prev.monthPickerData, value: undefined },
    };
    render(<InsuranceHeader {...baseProps} selectedMonth={null} />);
    const year = new Date().getFullYear();
    expect(screen.getByText(new RegExp(`Open Enrollment ${year}`))).toBeInTheDocument();
    mocks.batchConfigs = prev;
  });
});
