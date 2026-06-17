import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  toastError: vi.fn(),
  tableState: {
    search: '',
    handleSearchChange: vi.fn(),
    currentPage: 1,
    totalPages: 1,
    totalItems: 0,
    table: {},
    setPage: vi.fn(),
    hasData: false,
  },
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div>{children}</div>,
  CardHeader: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled }) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/skeleton', () => ({ Skeleton: () => <div data-testid="skeleton" /> }));

vi.mock('lucide-react', () => ({ Download: () => <svg /> }));

vi.mock('sonner', () => ({ toast: { error: (...a) => mocks.toastError(...a) } }));

vi.mock('../../../common/data', () => ({
  OVERVIEW_STATUS_META: { pending: { label: 'Pending' } },
}));

vi.mock('../SearchBar', () => ({
  SearchBar: ({ onChange, onClear, showClearButton }) => (
    <div>
      <input data-testid="search" onChange={(e) => onChange(e.target.value)} />
      {showClearButton ? (
        <button data-testid="clear" onClick={onClear}>
          clear
        </button>
      ) : null}
    </div>
  ),
}));

vi.mock('../EmployeeTable', () => ({
  EmployeeTable: ({ emptyMessage }) => <div data-testid="emp-table">{emptyMessage}</div>,
}));

vi.mock('../TablePagination', () => ({
  TablePagination: ({ totalItems }) => <div data-testid="pagination">{totalItems}</div>,
}));

vi.mock('../useEmployeeTable', () => ({
  useEmployeeTable: () => mocks.tableState,
}));

vi.mock('../utils', () => ({
  getEmptyMessage: () => 'No data',
  getSubtitle: () => 'Subtitle',
}));

vi.mock('../../api-batch-summary', () => ({
  normalizeBatchMonth: (m) => m,
}));

vi.mock('@/lib/apiClient', () => ({ default: { get: (...a) => mocks.get(...a) } }));

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    GMI: {
      ADMIN_BATCH_REPORT: (name, month, status) => `/report?n=${name}&m=${month}&s=${status}`,
    },
  },
}));

import EmpBreakDownTable from '../Index';

describe('EmpBreakDownTable', () => {
  beforeEach(() => {
    mocks.get.mockReset().mockResolvedValue({
      data: new Blob(['x']),
      headers: { 'content-disposition': 'attachment; filename="report.csv"' },
    });
    global.URL.createObjectURL = vi.fn(() => 'blob:url');
    global.URL.revokeObjectURL = vi.fn();
  });

  it('renders the loading skeleton state', () => {
    render(<EmpBreakDownTable isLoading employees={[]} filterMode="batch" />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders the table with subtitle in batch mode without download button', () => {
    render(
      <EmpBreakDownTable employees={[]} filterMode="batch" batch={{ label: 'Batch 1' }} />
    );
    expect(screen.getByText('Subtitle')).toBeInTheDocument();
    expect(screen.getByTestId('emp-table')).toBeInTheDocument();
    expect(screen.queryByText('Download')).not.toBeInTheDocument();
  });

  it('renders the download button when batch has name and month', () => {
    render(
      <EmpBreakDownTable
        employees={[]}
        filterMode="batch"
        batch={{ label: 'Batch 1', batchName: 'batch_1', batchMonth: '2026-06' }}
      />
    );
    expect(screen.getByText('Download')).toBeInTheDocument();
  });

  it('downloads a report when the download button is clicked', async () => {
    render(
      <EmpBreakDownTable
        employees={[]}
        filterMode="batch"
        batch={{ label: 'Batch 1', batchName: 'batch_1', batchMonth: '2026-06' }}
      />
    );
    fireEvent.click(screen.getByText('Download'));
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());
    expect(mocks.get).toHaveBeenCalledWith('/report?n=batch_1&m=2026-06&s=submitted', {
      responseType: 'blob',
    });
  });

  it('shows an error toast when the download fails', async () => {
    mocks.get.mockRejectedValueOnce(new Error('boom'));
    render(
      <EmpBreakDownTable
        employees={[]}
        filterMode="batch"
        batch={{ label: 'Batch 1', batchName: 'batch_1', batchMonth: '2026-06' }}
      />
    );
    fireEvent.click(screen.getByText('Download'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
  });

  it('renders a clear button when a status filter label is present', () => {
    const onClear = vi.fn();
    render(
      <EmpBreakDownTable
        employees={[]}
        filterMode="batch"
        statusFilter="pending"
        onClearStatusFilter={onClear}
      />
    );
    fireEvent.click(screen.getByTestId('clear'));
    expect(onClear).toHaveBeenCalled();
  });
});
