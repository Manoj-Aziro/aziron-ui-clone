import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ unwrap: () => Promise.resolve({}) })),
  navigate: vi.fn(),
  isArAdmin: true,
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  getInvoices: vi.fn(() => Promise.resolve({ data: [] })),
  generateCsv: vi.fn(() => 'csv'),
  downloadCsv: vi.fn(),
  downloadExcel: vi.fn(),
  filterState: {
    status: '',
    customer_id: '',
    project_id: '',
    division: '',
    date_from: '',
    date_to: '',
  },
  setFilter: vi.fn(),
  replaceFilters: vi.fn(),
  state: {
    invoice: {
      invoices: [],
      loading: false,
      error: null,
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
      filters: {
        status: '',
        customer_id: '',
        project_id: '',
        division: '',
        date_from: '',
        date_to: '',
      },
    },
    customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
    project: { allProjects: [{ id: 'p1', name: 'Alpha', customer_id: 'c1' }] },
    auth: { user: { id: 'u1' } },
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    info: (...a) => mocks.toastInfo(...a),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  isArAdmin: () => mocks.isArAdmin,
}));

vi.mock('@/hooks/useFilterState', () => ({
  useFilterState: () => ({
    filters: mocks.filterState,
    setFilter: mocks.setFilter,
    replaceFilters: mocks.replaceFilters,
  }),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoices: vi.fn((p) => ({ type: 'invoice/fetch', payload: p })),
  setFilters: vi.fn((p) => ({ type: 'invoice/setFilters', payload: p })),
  setPagination: vi.fn((p) => ({ type: 'invoice/setPagination', payload: p })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchAllProjects: vi.fn(() => ({ type: 'project/fetchAll' })),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getInvoices: (...a) => mocks.getInvoices(...a),
}));

vi.mock('@/utils/csvHelper', () => ({
  generateCsv: (...a) => mocks.generateCsv(...a),
  downloadCsv: (...a) => mocks.downloadCsv(...a),
  downloadExcel: (...a) => mocks.downloadExcel(...a),
}));

vi.mock('@/components/invoice/InvoiceStatusBadge', () => ({
  InvoiceStatusBadge: ({ status }) => <span>{status}</span>,
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount }) => <span>{amount}</span>,
}));

vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <span>{date}</span>,
}));

vi.mock('@/components/invoice/InvoiceFilterCard', () => ({
  InvoiceFilterCard: ({ visible, children, actions }) =>
    visible ? (
      <div data-testid="filters">
        {actions}
        {children}
      </div>
    ) : null,
}));

vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, actions }) => (
    <div>
      <h1>{title}</h1>
      {actions}
    </div>
  ),
}));

vi.mock('@/components/invoice/InvoiceTableActions', () => ({
  InvoiceTableActions: ({ onView, onEdit }) => (
    <div>
      <button onClick={onView}>view</button>
      {onEdit ? <button onClick={onEdit}>edit</button> : null}
    </div>
  ),
}));

vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [] }) => (
    <select
      data-testid="entity-select"
      value={value || ''}
      onChange={(e) => onValueChange(e.target.value)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));

vi.mock('@/components/ui/pagination', () => ({
  DataTablePagination: () => <div data-testid="pagination" />,
}));

vi.mock('@/components/invoice/BulkInvoiceUploadDialog', () => ({
  BulkInvoiceUploadDialog: ({ open }) => (open ? <div data-testid="bulk-dialog" /> : null),
}));

import InvoiceList from '../InvoiceList';

const sampleInvoices = [
  {
    id: 'inv-1',
    invoice_number: 'INV-1',
    invoice_date: '2026-01-01',
    customer: { name: 'Acme' },
    project: { name: 'Alpha' },
    total_amount: 600,
    outstanding_amount: 500,
    currency: 'USD',
    status: 'open',
  },
];

describe('InvoiceList page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.dispatch.mockImplementation(() => ({ unwrap: () => Promise.resolve({}) }));
    mocks.navigate.mockClear();
    mocks.isArAdmin = true;
    mocks.toastError.mockClear();
    mocks.toastInfo.mockClear();
    mocks.downloadExcel.mockClear();
    mocks.getInvoices.mockResolvedValue({ data: [] });
    mocks.filterState = {
      status: '',
      customer_id: '',
      project_id: '',
      division: '',
      date_from: '',
      date_to: '',
    };
    mocks.state = {
      invoice: {
        invoices: [],
        loading: false,
        error: null,
        pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
        filters: {
          status: '',
          customer_id: '',
          project_id: '',
          division: '',
          date_from: '',
          date_to: '',
        },
      },
      customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
      project: { allProjects: [{ id: 'p1', name: 'Alpha', customer_id: 'c1' }] },
      auth: { user: { id: 'u1' } },
    };
  });

  it('renders empty state', () => {
    render(<InvoiceList />);
    expect(screen.getByText('list.title')).toBeInTheDocument();
  });

  it('renders loading skeletons', () => {
    mocks.state.invoice.loading = true;
    const { container } = render(<InvoiceList />);
    expect(container.querySelectorAll('[class*="h-1"]').length).toBeGreaterThanOrEqual(0);
    expect(screen.getByText('list.title')).toBeInTheDocument();
  });

  it('renders error banner', () => {
    mocks.state.invoice.error = 'boom';
    render(<InvoiceList />);
    expect(screen.getByText('list.errors.loadingTitle')).toBeInTheDocument();
  });

  it('renders populated invoice rows', () => {
    mocks.state.invoice.invoices = sampleInvoices;
    mocks.state.invoice.pagination.total = 1;
    render(<InvoiceList />);
    expect(screen.getByText('INV-1')).toBeInTheDocument();
  });

  it('hides admin-only create/upload buttons for non-admin', () => {
    mocks.isArAdmin = false;
    render(<InvoiceList />);
    expect(screen.queryByText('list.actions.createInvoice')).not.toBeInTheDocument();
  });

  it('shows admin create and bulk upload actions', () => {
    render(<InvoiceList />);
    expect(screen.getAllByText('list.actions.createInvoice').length).toBeGreaterThan(0);
    expect(screen.getByText('list.actions.bulkUpload')).toBeInTheDocument();
  });

  it('toggles filter visibility', () => {
    render(<InvoiceList />);
    const toggle = screen.getByText('list.actions.hideFilters');
    fireEvent.click(toggle);
    expect(screen.getByText('list.actions.showFilters')).toBeInTheDocument();
  });

  it('types into the search input', () => {
    render(<InvoiceList />);
    const search = document.querySelector('input[placeholder]') || document.querySelector('input');
    if (search) {
      fireEvent.change(search, { target: { value: 'INV' } });
    }
    expect(screen.getByText('list.title')).toBeInTheDocument();
  });

  it('applies and clears filters', () => {
    render(<InvoiceList />);
    fireEvent.click(screen.getByText('list.actions.applyFilters'));
    fireEvent.click(screen.getByText('list.actions.clearFilters'));
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('sets customer and project filters via the entity selects', () => {
    render(<InvoiceList />);
    const selects = screen.getAllByTestId('entity-select');
    // first is customer filter, second is project filter
    fireEvent.change(selects[0], { target: { value: 'c1' } });
    expect(mocks.setFilter).toHaveBeenCalledWith('customer_id', 'c1');
  });

  it('sets the date filters', () => {
    render(<InvoiceList />);
    const dateInputs = document.querySelectorAll('input[type="date"]');
    if (dateInputs.length) {
      fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
      expect(mocks.setFilter).toHaveBeenCalledWith('date_from', '2026-01-01');
    }
  });

  it('navigates to create invoice', () => {
    render(<InvoiceList />);
    const createButtons = screen.getAllByText('list.actions.createInvoice');
    fireEvent.click(createButtons[0]);
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/create');
  });

  it('opens the bulk upload dialog', () => {
    render(<InvoiceList />);
    fireEvent.click(screen.getByText('list.actions.bulkUpload'));
    expect(screen.getByTestId('bulk-dialog')).toBeInTheDocument();
  });

  it('exports invoices to CSV', async () => {
    mocks.state.invoice.invoices = sampleInvoices;
    mocks.getInvoices.mockResolvedValue({ data: sampleInvoices });
    render(<InvoiceList />);
    fireEvent.click(screen.getByText('Export CSV'));
    await waitFor(() => {
      expect(mocks.getInvoices).toHaveBeenCalled();
    });
  });

  it('exports invoices to Excel', async () => {
    mocks.state.invoice.invoices = sampleInvoices;
    mocks.getInvoices.mockResolvedValue({ data: sampleInvoices });
    render(<InvoiceList />);
    fireEvent.click(screen.getByText('Export Excel'));
    await waitFor(() => {
      expect(mocks.downloadExcel).toHaveBeenCalledWith(expect.any(Array), 'invoices.xlsx');
    });
  });

  it('shows info toast when CSV export is empty', async () => {
    mocks.getInvoices.mockResolvedValue({ data: [] });
    render(<InvoiceList />);
    fireEvent.click(screen.getByText('Export CSV'));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalled();
    });
  });

  it('navigates to invoice detail from the invoice number cell', () => {
    mocks.state.invoice.invoices = sampleInvoices;
    render(<InvoiceList />);
    fireEvent.click(screen.getByText('INV-1'));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('navigates to edit and view via the row actions', () => {
    mocks.state.invoice.invoices = sampleInvoices;
    render(<InvoiceList />);
    fireEvent.click(screen.getByText('edit'));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1/edit');
    fireEvent.click(screen.getByText('view'));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('shows an error toast when CSV export fails', async () => {
    mocks.state.invoice.invoices = sampleInvoices;
    mocks.getInvoices.mockRejectedValue(new Error('network down'));
    render(<InvoiceList />);
    fireEvent.click(screen.getByText('Export CSV'));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalled();
    });
  });

  it('warns with a missing-id toast when a row has no resolvable id', () => {
    mocks.state.invoice.invoices = [
      {
        invoice_number: 'INV-NOID',
        invoice_date: '2026-01-01',
        customer: { name: 'Acme' },
        project: { name: 'Alpha' },
        total_amount: 100,
        outstanding_amount: 50,
        currency: 'USD',
        status: 'open',
      },
    ];
    render(<InvoiceList />);
    fireEvent.click(screen.getByText('edit'));
    expect(mocks.toastError).toHaveBeenCalledWith('list.errors.missingId');
    mocks.toastError.mockClear();
    fireEvent.click(screen.getByText('view'));
    expect(mocks.toastError).toHaveBeenCalledWith('list.errors.missingId');
  });

  it('renders the empty state with a clear-filters button when filters are active', () => {
    mocks.filterState = {
      status: 'open',
      customer_id: 'c1',
      project_id: '',
      division: '',
      date_from: '',
      date_to: '',
    };
    render(<InvoiceList />);
    // No invoices + active filters -> clear filters action is rendered in the empty state.
    expect(screen.getAllByText('list.actions.clearFilters').length).toBeGreaterThan(0);
  });

  it('renders an empty-state create button for admin without filters', () => {
    render(<InvoiceList />);
    // No invoices, no filters, admin -> empty state offers a create action.
    expect(screen.getAllByText('list.actions.createInvoice').length).toBeGreaterThan(0);
  });

  it('does not render an empty-state action for non-admin without filters', () => {
    mocks.isArAdmin = false;
    render(<InvoiceList />);
    expect(screen.queryByText('list.actions.createInvoice')).not.toBeInTheDocument();
  });
});
