import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---- Mocks for heavy / shared dependencies ----

const mockUseEmployeeTable = vi.fn();
vi.mock('../useEmployeeTable', () => ({
  useEmployeeTable: (args) => mockUseEmployeeTable(args),
}));

// Lightweight UI primitives
vi.mock('@/components/ui/card', () => ({
  Card: ({ children, className }) => (
    <div data-testid="card" className={className}>
      {children}
    </div>
  ),
  CardHeader: ({ children, className }) => (
    <div data-testid="card-header" className={className}>
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...rest }) => (
    <button onClick={onClick} disabled={disabled} {...rest}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    Download: (props) => <svg data-testid="download-icon" {...props} />,
  };
});

vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}));

// Child components -> tiny stubs that surface their props
vi.mock('../SearchBar', () => ({
  SearchBar: ({ value, onChange, showClearButton, onClear }) => (
    <div data-testid="search-bar" data-show-clear={!!showClearButton}>
      <input
        data-testid="search-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {showClearButton && onClear ? (
        <button data-testid="clear-filter" onClick={onClear}>
          clear
        </button>
      ) : null}
    </div>
  ),
}));

vi.mock('../EmployeeTable', () => ({
  EmployeeTable: ({ hasData, emptyMessage }) => (
    <div data-testid="employee-table" data-has-data={String(hasData)}>
      {emptyMessage}
    </div>
  ),
}));

vi.mock('../TablePagination', () => ({
  TablePagination: ({ currentPage, totalPages, totalItems }) => (
    <div
      data-testid="table-pagination"
      data-current={currentPage}
      data-total-pages={totalPages}
      data-total-items={totalItems}
    />
  ),
}));

const mockApiGet = vi.fn();
vi.mock('@/lib/apiClient', () => ({
  default: { get: (...args) => mockApiGet(...args) },
}));

import { toast } from 'sonner';
import EmpBreakDownTable from '../Index';

const baseTableState = {
  search: '',
  handleSearchChange: vi.fn(),
  currentPage: 1,
  totalPages: 3,
  totalItems: 12,
  table: { __isTable: true },
  setPage: vi.fn(),
  hasData: true,
};

function setupTable(overrides = {}) {
  mockUseEmployeeTable.mockReturnValue({ ...baseTableState, ...overrides });
}

const validBatch = { batchName: 'BatchA', batchMonth: '2026-06', label: 'June Batch' };

beforeEach(() => {
  vi.clearAllMocks();
  setupTable();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('EmpBreakDownTable - loading state', () => {
  it('renders skeleton layout when isLoading is true', () => {
    render(<EmpBreakDownTable isLoading filterMode="batch" batch={validBatch} />);
    // Skeleton header + table skeleton cells should be present
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(10);
    // Main content not rendered
    expect(screen.queryByText('Enrollments')).not.toBeInTheDocument();
    expect(screen.queryByTestId('employee-table')).not.toBeInTheDocument();
  });
});

describe('EmpBreakDownTable - main render', () => {
  it('renders header, search, table and pagination', () => {
    render(
      <EmpBreakDownTable
        filterMode="batch"
        batch={validBatch}
        employees={[{ name: 'a' }]}
      />
    );
    expect(screen.getByText('Enrollments')).toBeInTheDocument();
    expect(screen.getByTestId('search-bar')).toBeInTheDocument();
    expect(screen.getByTestId('employee-table')).toBeInTheDocument();
    const pagination = screen.getByTestId('table-pagination');
    expect(pagination).toHaveAttribute('data-total-pages', '3');
    expect(pagination).toHaveAttribute('data-total-items', '12');
  });

  it('passes computed subtitle for batch mode into the header', () => {
    render(<EmpBreakDownTable filterMode="batch" batch={validBatch} />);
    // getSubtitle for batch -> "June Batch · Jun 2026"
    expect(screen.getByText(/June Batch/)).toBeInTheDocument();
  });

  it('passes computed subtitle for date-range mode', () => {
    render(
      <EmpBreakDownTable
        filterMode="dateRange"
        fromDate="2026-01-01"
        toDate="2026-01-31"
      />
    );
    expect(screen.getByText('2026-01-01 – 2026-01-31')).toBeInTheDocument();
  });

  it('appends status filter label to subtitle and shows clear button', () => {
    render(
      <EmpBreakDownTable
        filterMode="batch"
        batch={validBatch}
        statusFilter="pending"
        onClearStatusFilter={vi.fn()}
      />
    );
    // OVERVIEW_STATUS_META.pending.label === 'Pending'
    expect(screen.getByText(/Filter: Pending/)).toBeInTheDocument();
    expect(screen.getByTestId('search-bar')).toHaveAttribute('data-show-clear', 'true');
  });

  it('uses the raw statusFilter as label when it is not in OVERVIEW_STATUS_META', () => {
    render(
      <EmpBreakDownTable
        filterMode="batch"
        batch={validBatch}
        statusFilter="unknown-status"
        onClearStatusFilter={vi.fn()}
      />
    );
    expect(screen.getByText(/Filter: unknown-status/)).toBeInTheDocument();
  });

  it('invokes onClearStatusFilter when clear button clicked', () => {
    const onClear = vi.fn();
    render(
      <EmpBreakDownTable
        filterMode="batch"
        batch={validBatch}
        statusFilter="completed"
        onClearStatusFilter={onClear}
      />
    );
    fireEvent.click(screen.getByTestId('clear-filter'));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('forwards search input changes to handleSearchChange', () => {
    const handleSearchChange = vi.fn();
    setupTable({ handleSearchChange });
    render(<EmpBreakDownTable filterMode="batch" batch={validBatch} />);
    fireEvent.change(screen.getByTestId('search-input'), { target: { value: 'jo' } });
    expect(handleSearchChange).toHaveBeenCalledWith('jo');
  });

  it('passes hasData=false and empty message when no rows', () => {
    setupTable({ hasData: false, totalItems: 0 });
    render(<EmpBreakDownTable filterMode="batch" batch={validBatch} employees={[]} />);
    const table = screen.getByTestId('employee-table');
    expect(table).toHaveAttribute('data-has-data', 'false');
    // getEmptyMessage: employees.length === 0 -> "No employees match this batch."
    expect(table).toHaveTextContent('No employees match this batch.');
  });
});

describe('EmpBreakDownTable - download button visibility', () => {
  it('shows the download button when filterMode is batch and batch has name+month', () => {
    render(<EmpBreakDownTable filterMode="batch" batch={validBatch} />);
    expect(screen.getByRole('button', { name: /Download/i })).toBeInTheDocument();
  });

  it('hides the download button when not in batch mode', () => {
    render(
      <EmpBreakDownTable filterMode="dateRange" fromDate="a" toDate="b" />
    );
    expect(screen.queryByRole('button', { name: /Download/i })).not.toBeInTheDocument();
  });

  it('hides the download button when batch is missing month', () => {
    render(
      <EmpBreakDownTable filterMode="batch" batch={{ batchName: 'X' }} />
    );
    expect(screen.queryByRole('button', { name: /Download/i })).not.toBeInTheDocument();
  });
});

describe('EmpBreakDownTable - download behavior', () => {
  let createObjectURL;
  let revokeObjectURL;
  let clickSpy;

  beforeEach(() => {
    createObjectURL = vi.fn(() => 'blob:mock-url');
    revokeObjectURL = vi.fn();
    window.URL.createObjectURL = createObjectURL;
    window.URL.revokeObjectURL = revokeObjectURL;
    clickSpy = vi
      .spyOn(window.HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
  });

  it('downloads the report and derives filename from content-disposition', async () => {
    mockApiGet.mockResolvedValue({
      data: 'binary-content',
      headers: { 'content-disposition': 'attachment; filename="report-final.xlsx"' },
    });

    render(<EmpBreakDownTable filterMode="batch" batch={validBatch} />);
    fireEvent.click(screen.getByRole('button', { name: /Download/i }));

    await waitFor(() => expect(mockApiGet).toHaveBeenCalledTimes(1));
    // url contains the coverage report path with batch params, blob response type
    const [url, opts] = mockApiGet.mock.calls[0];
    expect(url).toContain('/api/v1/gmi/admin/reports/coverage');
    expect(url).toContain('batch_name=BatchA');
    expect(opts).toEqual({ responseType: 'blob' });

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    // button returns to enabled "Download" state after finishing
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Download/i })).not.toBeDisabled()
    );
  });

  it('falls back to default filename when content-disposition is absent', async () => {
    mockApiGet.mockResolvedValue({ data: 'binary-content', headers: {} });

    render(<EmpBreakDownTable filterMode="batch" batch={validBatch} />);
    fireEvent.click(screen.getByRole('button', { name: /Download/i }));

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    // no toast error on success
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('falls back to default filename when content-disposition has no filename match', async () => {
    mockApiGet.mockResolvedValue({
      data: 'binary-content',
      headers: { 'content-disposition': 'attachment' },
    });

    render(<EmpBreakDownTable filterMode="batch" batch={validBatch} />);
    fireEvent.click(screen.getByRole('button', { name: /Download/i }));

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('handles missing headers object gracefully (optional chaining branch)', async () => {
    mockApiGet.mockResolvedValue({ data: 'binary-content' });

    render(<EmpBreakDownTable filterMode="batch" batch={validBatch} />);
    fireEvent.click(screen.getByRole('button', { name: /Download/i }));

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('shows error toast when the download request fails', async () => {
    const consoleErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockApiGet.mockRejectedValue(new Error('network down'));

    render(<EmpBreakDownTable filterMode="batch" batch={validBatch} />);
    fireEvent.click(screen.getByRole('button', { name: /Download/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to download the report. Please try again.'
      )
    );
    expect(consoleErr).toHaveBeenCalled();
    expect(clickSpy).not.toHaveBeenCalled();
    // button re-enabled after failure
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Download/i })).not.toBeDisabled()
    );
  });

  // NOTE: the guard `if (!batch?.batchName || !batch?.batchMonth) return;`
  // (Index.jsx line 59) is defensive/unreachable from the UI: the Download
  // button only renders when `canDownload` (line 99) is true, which requires the
  // exact same `batch.batchName && batch.batchMonth` to be truthy. There is no
  // other caller of handleDownload, so its early-return branch cannot be
  // exercised via a click. This is the single remaining uncovered statement.
  it('still fires the request for a fully valid batch (guard passes through)', async () => {
    mockApiGet.mockResolvedValue({ data: 'x', headers: {} });
    render(<EmpBreakDownTable filterMode="batch" batch={validBatch} />);
    fireEvent.click(screen.getByRole('button', { name: /Download/i }));
    await waitFor(() => expect(mockApiGet).toHaveBeenCalled());
  });
});

describe('EmpBreakDownTable - hook wiring', () => {
  it('passes through the relevant props to useEmployeeTable', () => {
    const employees = [{ name: 'a' }];
    const employeeDependents = { a: [] };
    render(
      <EmpBreakDownTable
        filterMode="batch"
        batch={validBatch}
        employees={employees}
        batchEnrollmentClosed
        statusFilter="pending"
        employeeDependents={employeeDependents}
      />
    );
    expect(mockUseEmployeeTable).toHaveBeenCalledWith({
      employees,
      filterMode: 'batch',
      batchEnrollmentClosed: true,
      statusFilter: 'pending',
      employeeDependents,
    });
  });
});
