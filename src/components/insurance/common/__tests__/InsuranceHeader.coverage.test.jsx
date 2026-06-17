import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

// --- Mock api-batches: control batchConfigs query + helpers ---
const fetchBatchConfigs = vi.fn();
const getMonthConfig = vi.fn();
const buildBatchConfig = vi.fn();
vi.mock('../api-batches', () => ({
  fetchBatchConfigs: (...a) => fetchBatchConfigs(...a),
  getMonthConfig: (...a) => getMonthConfig(...a),
  buildBatchConfig: (...a) => buildBatchConfig(...a),
}));

// --- Mock api-employees: control employees query ---
const fetchEmployees = vi.fn();
vi.mock('../../overview/api-employees', () => ({
  fetchEmployees: (...a) => fetchEmployees(...a),
}));

// --- Mock utils: control filtered employee count ---
const getFilteredEmployees = vi.fn();
vi.mock('../utils', () => ({
  getFilteredEmployees: (...a) => getFilteredEmployees(...a),
}));

// --- Mock heavy pickers with tiny stubs that expose onChange ---
vi.mock('@/components/ui/month-picker', () => ({
  MonthPicker: ({ value, onChange, minDate, maxDate }) => (
    <button
      type="button"
      data-testid="month-picker"
      data-value={value ? value.toISOString() : ''}
      data-min={minDate ? minDate.toISOString() : ''}
      data-max={maxDate ? maxDate.toISOString() : ''}
      onClick={() => onChange(new Date('2025-09-15T00:00:00Z'))}
    >
      month-picker
    </button>
  ),
}));

vi.mock('@/components/invoice/DatePicker', () => ({
  DatePicker: ({ value, onChange, placeholder, disabled }) => (
    <button
      type="button"
      data-testid={`date-picker-${placeholder}`}
      data-value={value ? value.toISOString() : ''}
      data-disabled-now={typeof disabled === 'function' ? String(disabled(new Date('2030-01-01'))) : ''}
      onClick={() => onChange(new Date('2025-05-01T00:00:00Z'))}
    >
      {placeholder}
    </button>
  ),
}));

import InsuranceHeader from '../InsuranceHeader';

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
}

function renderHeader(props = {}, { client } = {}) {
  const qc = client || makeClient();
  const defaultProps = {
    filterMode: 'batch',
    setFilterMode: vi.fn(),
    activeBatch: 'batch_1',
    setActiveBatch: vi.fn(),
    selectedMonth: null,
    setSelectedMonth: vi.fn(),
    fromDate: new Date('2025-01-01'),
    setFromDate: vi.fn(),
    toDate: new Date('2025-12-31'),
    setToDate: vi.fn(),
  };
  const merged = { ...defaultProps, ...props };
  const utils = render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/insurance/overview']}>
        <InsuranceHeader {...merged} />
      </MemoryRouter>
    </QueryClientProvider>
  );
  return { ...utils, props: merged, qc };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  // default safe return values
  fetchEmployees.mockResolvedValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
  fetchBatchConfigs.mockResolvedValue({
    monthPickerData: {
      value: '2025-09-01',
      latestBatch: 'batch_2',
      minDate: '2025-01-01',
      maxDate: '2025-12-01',
    },
    data: {},
  });
  getFilteredEmployees.mockReturnValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
  getMonthConfig.mockReturnValue(null);
  buildBatchConfig.mockReturnValue(null);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('InsuranceHeader', () => {
  it('renders title, year fallback and nav tabs (loading state initially)', async () => {
    // pending queries -> show skeleton, title uses current-year fallback
    fetchBatchConfigs.mockReturnValue(new Promise(() => {})); // never resolves -> isPending
    renderHeader({ selectedMonth: null });

    expect(screen.getByText('Insurance Management')).toBeInTheDocument();
    const currentYear = new Date().getFullYear();
    expect(
      screen.getByText(new RegExp(`Open Enrollment ${currentYear}`))
    ).toBeInTheDocument();

    // nav tabs
    expect(screen.getByText('Overview')).toBeInTheDocument();
    expect(screen.getByText('Financials')).toBeInTheDocument();

    // batch loading skeletons rendered (MonthPicker not yet shown)
    expect(screen.queryByTestId('month-picker')).not.toBeInTheDocument();
  });

  it('derives enrollment year from selectedMonth prop', async () => {
    renderHeader({ selectedMonth: new Date('2023-06-15') });
    expect(screen.getByText(/Open Enrollment 2023/)).toBeInTheDocument();
  });

  it('derives enrollment year from batchConfigs.monthPickerData.value when no selectedMonth', async () => {
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2021-04-01' },
      data: {},
    });
    renderHeader({ selectedMonth: null });
    await waitFor(() =>
      expect(screen.getByText(/Open Enrollment 2021/)).toBeInTheDocument()
    );
  });

  it('initializes selectedMonth and activeBatch from monthPickerData on first load', async () => {
    const setSelectedMonth = vi.fn();
    const setActiveBatch = vi.fn();
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2025-09-01', latestBatch: 'batch_2' },
      data: {},
    });
    renderHeader({ selectedMonth: null, setSelectedMonth, setActiveBatch });

    await waitFor(() => expect(setSelectedMonth).toHaveBeenCalledTimes(1));
    expect(setSelectedMonth.mock.calls[0][0]).toBeInstanceOf(Date);
    expect(setActiveBatch).toHaveBeenCalledWith('batch_2');
  });

  it('does not crash when monthPickerData lacks value/latestBatch', async () => {
    const setSelectedMonth = vi.fn();
    const setActiveBatch = vi.fn();
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: {}, // truthy but no value/latestBatch
      data: {},
    });
    renderHeader({ selectedMonth: null, setSelectedMonth, setActiveBatch });
    await waitFor(() => expect(screen.getByTestId('month-picker')).toBeInTheDocument());
    // init effect runs but neither setter called from monthPicker block
    expect(setSelectedMonth).not.toHaveBeenCalled();
    // setActiveBatch may still be called by the validity effect only if monthConfig present; it's null here
    expect(setActiveBatch).not.toHaveBeenCalled();
  });

  it('renders MonthPicker with min/max dates and forwards onChange', async () => {
    const setSelectedMonth = vi.fn();
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: {
        value: '2025-09-01',
        latestBatch: 'batch_2',
        minDate: '2025-01-01',
        maxDate: '2025-12-01',
      },
      data: {},
    });
    renderHeader({ selectedMonth: new Date('2025-09-15'), setSelectedMonth });

    const mp = await screen.findByTestId('month-picker');
    expect(mp.getAttribute('data-min')).toContain('2025-01-01');
    expect(mp.getAttribute('data-max')).toContain('2025-12-01');
    // The init effect may also call setSelectedMonth from monthPickerData.value,
    // so assert that the picker's onChange adds another call with our date.
    const before = setSelectedMonth.mock.calls.length;
    fireEvent.click(mp);
    expect(setSelectedMonth.mock.calls.length).toBe(before + 1);
    const lastArg = setSelectedMonth.mock.calls[setSelectedMonth.mock.calls.length - 1][0];
    expect(lastArg).toBeInstanceOf(Date);
    expect(lastArg.toISOString()).toContain('2025-09-15');
  });

  it('validity effect updates activeBatch when current is not available for the month', async () => {
    const setActiveBatch = vi.fn();
    getMonthConfig.mockReturnValue({ batch_2: 'batch_2', batch_month: '2025-09-01' });
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2025-09-01', latestBatch: null },
      data: {},
    });
    // activeBatch is batch_1 but only batch_2 available -> should switch to batch_2
    renderHeader({
      selectedMonth: new Date('2025-09-15'),
      activeBatch: 'batch_1',
      setActiveBatch,
    });

    await waitFor(() => expect(setActiveBatch).toHaveBeenCalledWith('batch_2'));
  });

  it('validity effect does not change activeBatch when it is already available', async () => {
    const setActiveBatch = vi.fn();
    getMonthConfig.mockReturnValue({
      batch_1: 'batch_1',
      batch_2: 'batch_2',
      batch_month: '2025-09-01',
    });
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2025-09-01', latestBatch: null },
      data: {},
    });
    renderHeader({
      selectedMonth: new Date('2025-09-15'),
      activeBatch: 'batch_1',
      setActiveBatch,
    });

    await screen.findByTestId('month-picker');
    // give effects a tick
    await waitFor(() => expect(getMonthConfig).toHaveBeenCalled());
    expect(setActiveBatch).not.toHaveBeenCalled();
  });

  it('validity effect bails out when monthConfig is null (no available batches)', async () => {
    const setActiveBatch = vi.fn();
    getMonthConfig.mockReturnValue(null);
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2025-09-01', latestBatch: null },
      data: {},
    });
    renderHeader({
      selectedMonth: new Date('2025-09-15'),
      activeBatch: 'batch_1',
      setActiveBatch,
    });
    await screen.findByTestId('month-picker');
    expect(setActiveBatch).not.toHaveBeenCalled();
  });

  it('renders BatchFilterSection with existing batches and selectable slots', async () => {
    getMonthConfig.mockReturnValue({
      batch_1: 'batch_1',
      batch_2: 'batch_2',
      batch_month: '2025-09-01',
    });
    buildBatchConfig.mockImplementation((cfg, key) => ({
      id: key,
      label: key === 'batch_1' ? 'Batch 1' : 'Batch 2',
      dateRange: 'Sep 2025',
      status: key === 'batch_1' ? 'active' : 'completed',
    }));
    const setActiveBatch = vi.fn();
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2025-09-01', latestBatch: null },
      data: {},
    });
    renderHeader({
      selectedMonth: new Date('2025-09-15'),
      activeBatch: 'batch_1',
      setActiveBatch,
      filterMode: 'batch',
    });

    const slot1 = await screen.findByRole('button', { name: 'Batch 1, Sep 2025' });
    const slot2 = await screen.findByRole('button', { name: 'Batch 2, Sep 2025' });
    expect(slot1).toHaveAttribute('aria-pressed', 'true');
    expect(slot2).toHaveAttribute('aria-pressed', 'false');

    // clicking the non-selected, existing batch triggers setActiveBatch
    fireEvent.click(slot2);
    expect(setActiveBatch).toHaveBeenCalledWith('batch_2');
  });

  it('renders disabled placeholder slot when a batch does not exist', async () => {
    getMonthConfig.mockReturnValue({ batch_1: 'batch_1', batch_month: '2025-09-01' });
    buildBatchConfig.mockImplementation((cfg, key) =>
      key === 'batch_1'
        ? { id: 'batch_1', label: 'Batch 1', dateRange: 'Sep 2025', status: 'upcoming' }
        : null
    );
    const setActiveBatch = vi.fn();
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2025-09-01', latestBatch: null },
      data: {},
    });
    renderHeader({
      selectedMonth: new Date('2025-09-15'),
      activeBatch: 'batch_1',
      setActiveBatch,
      filterMode: 'batch',
    });

    await screen.findByRole('button', { name: 'Batch 1, Sep 2025' });
    // The empty slot renders an em dash
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('clicking a non-existent (placeholder) batch slot does not call setActiveBatch (disabled)', async () => {
    // monthConfig null -> both slots are placeholders, batch=null
    getMonthConfig.mockReturnValue(null);
    buildBatchConfig.mockReturnValue(null);
    const setActiveBatch = vi.fn();
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2025-09-01', latestBatch: null },
      data: {},
    });
    renderHeader({
      selectedMonth: new Date('2025-09-15'),
      activeBatch: 'batch_1',
      setActiveBatch,
      filterMode: 'batch',
    });
    await screen.findByTestId('month-picker');
    const dashes = screen.getAllByText('—');
    expect(dashes.length).toBe(2);
    // disabled buttons -> clicking should not trigger setActiveBatch
    dashes.forEach((d) => fireEvent.click(d.closest('button')));
    expect(setActiveBatch).not.toHaveBeenCalled();
  });

  it('renders the batch error state with a working Retry button', async () => {
    fetchBatchConfigs.mockRejectedValue(new Error('boom'));
    renderHeader({ filterMode: 'batch', selectedMonth: new Date('2025-09-15') });

    const retry = await screen.findByText('Retry');
    expect(screen.getByText('Failed to load batches')).toBeInTheDocument();

    // After clicking retry, query refetches
    fetchBatchConfigs.mockResolvedValueOnce({
      monthPickerData: { value: '2025-09-01', latestBatch: null },
      data: {},
    });
    fireEvent.click(retry);
    await waitFor(() => expect(fetchBatchConfigs.mock.calls.length).toBeGreaterThan(1));
  });

  it('renders DateRangeFilter when filterMode is not batch and forwards onChange + disabled fns', async () => {
    const setFromDate = vi.fn();
    const setToDate = vi.fn();
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2025-09-01', latestBatch: null },
      data: {},
    });
    renderHeader({
      filterMode: 'date',
      fromDate: new Date('2025-01-01'),
      toDate: new Date('2025-12-31'),
      setFromDate,
      setToDate,
      selectedMonth: new Date('2025-09-15'),
    });

    const fromPicker = await screen.findByTestId('date-picker-Select from date');
    const toPicker = await screen.findByTestId('date-picker-Select to date');

    // from disabled when date > toDate (2030 > 2025-12-31) -> true
    expect(fromPicker.getAttribute('data-disabled-now')).toBe('true');
    // to disabled when date < fromDate (2030 < 2025-01-01) -> false
    expect(toPicker.getAttribute('data-disabled-now')).toBe('false');

    fireEvent.click(fromPicker);
    expect(setFromDate).toHaveBeenCalledTimes(1);
    fireEvent.click(toPicker);
    expect(setToDate).toHaveBeenCalledTimes(1);
  });

  it('shows employee count with plural and singular wording', async () => {
    getFilteredEmployees.mockReturnValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
    fetchEmployees.mockResolvedValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2025-09-01', latestBatch: null },
      data: {},
    });
    const { unmount } = renderHeader({ selectedMonth: new Date('2025-09-15') });
    await waitFor(() => expect(screen.getByText('3 employees in view')).toBeInTheDocument());
    unmount();

    // singular
    getFilteredEmployees.mockReturnValue([{ id: 1 }]);
    fetchEmployees.mockResolvedValue([{ id: 1 }]);
    renderHeader({ selectedMonth: new Date('2025-09-15') });
    await waitFor(() => expect(screen.getByText('1 employee in view')).toBeInTheDocument());
  });

  it('hides employee count badge when count is zero (no employees data)', async () => {
    // employees query never resolves -> employees undefined -> filteredEmployeeCount 0
    fetchEmployees.mockReturnValue(new Promise(() => {}));
    fetchBatchConfigs.mockResolvedValue({
      monthPickerData: { value: '2025-09-01', latestBatch: null },
      data: {},
    });
    renderHeader({ selectedMonth: new Date('2025-09-15') });
    await screen.findByTestId('month-picker');
    expect(screen.queryByText(/in view/)).not.toBeInTheDocument();
    expect(getFilteredEmployees).not.toHaveBeenCalled();
  });

  it('Refresh button toggles refreshing state then resets after timeout', async () => {
    vi.useFakeTimers();
    try {
      renderHeader({ selectedMonth: new Date('2025-09-15') });
      const refreshBtn = screen.getByRole('button', { name: /Refresh/ });
      expect(refreshBtn).not.toBeDisabled();

      fireEvent.click(refreshBtn);
      expect(screen.getByRole('button', { name: /Refreshing/ })).toBeDisabled();

      // advance past the 1200ms timeout
      vi.advanceTimersByTime(1200);
    } finally {
      vi.useRealTimers();
    }
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Refresh$/ })).not.toBeDisabled()
    );
  });

  it('Configuration link points to the configuration route', async () => {
    renderHeader({ selectedMonth: new Date('2025-09-15') });
    const link = screen.getByRole('link', { name: /Configuration/ });
    expect(link).toHaveAttribute('href', '/insurance/configuration');
  });

  it('marks the active nav tab based on current location', () => {
    const qc = makeClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/insurance/financial-insights']}>
          <InsuranceHeader
            filterMode="batch"
            setFilterMode={vi.fn()}
            activeBatch="batch_1"
            setActiveBatch={vi.fn()}
            selectedMonth={new Date('2025-09-15')}
            setSelectedMonth={vi.fn()}
            fromDate={new Date('2025-01-01')}
            setFromDate={vi.fn()}
            toDate={new Date('2025-12-31')}
            setToDate={vi.fn()}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const finLink = screen.getByRole('link', { name: 'Financials' });
    expect(finLink).toHaveClass('bg-card');
  });
});
