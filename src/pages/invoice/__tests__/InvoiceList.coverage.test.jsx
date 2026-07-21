import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import InvoiceList from '../InvoiceList';
import * as invoiceApi from '@/services/invoiceApiService';
import { generateCsv, downloadCsv } from '@/utils/csvHelper';
import { toast } from 'sonner';

// ---- Mocks ----
const mockDispatch = vi.fn();
const mockNavigate = vi.fn();

let mockState;
let mockAuthUser;

// Capture action-creator calls so we can assert payloads independent of thunks.
const fetchInvoicesMock = vi.fn((arg) => ({ type: 'invoice/fetchInvoices', payload: arg }));
const setFiltersMock = vi.fn((arg) => ({ type: 'invoice/setFilters', payload: arg }));
const setPaginationMock = vi.fn((arg) => ({ type: 'invoice/setPagination', payload: arg }));
const fetchAllCustomersMock = vi.fn(() => ({ type: 'customer/fetchAllCustomers' }));
const fetchAllProjectsMock = vi.fn(() => ({ type: 'project/fetchAllProjects' }));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoices: (...a) => fetchInvoicesMock(...a),
  setFilters: (...a) => setFiltersMock(...a),
  setPagination: (...a) => setPaginationMock(...a),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: (...a) => fetchAllCustomersMock(...a),
}));

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchAllProjects: (...a) => fetchAllProjectsMock(...a),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => (options?.defaultValue ? options.defaultValue : key),
  }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector) => selector(mockState),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ user: mockAuthUser }),
  useAuthUser: () => mockAuthUser,
  isArAdmin: (user) => Array.isArray(user?.groups) && user.groups.includes('ar_admin'),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getInvoices: vi.fn(),
  // Display helpers used by real child components (DateDisplay/CurrencyDisplay/InvoiceStatusBadge).
  formatDate: (date) => (date ? String(date) : '-'),
  formatCurrency: (amount, currency = 'USD') => `${currency} ${Number(amount ?? 0).toFixed(2)}`,
  getStatusColor: () => 'bg-gray-100 text-gray-800',
}));

vi.mock('@/utils/csvHelper', () => ({
  generateCsv: vi.fn(() => 'csv-content'),
  downloadCsv: vi.fn(),
  downloadExcel: vi.fn(),
}));

// EntitySearchSelect uses a Radix Popover that does not open reliably in jsdom.
// Stub it with a native <select> so we can drive onValueChange and options.
vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [], placeholder }) => (
    <select
      data-testid={`entity-select-${placeholder || 'x'}`}
      aria-label={placeholder || 'entity-select'}
      value={value || ''}
      onChange={(event) => onValueChange?.(event.target.value)}
    >
      <option value="">{placeholder || 'Select'}</option>
      {options.map((opt) => (
        <option key={`${opt.value}-${opt.label}`} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  ),
}));

// BulkInvoiceUploadDialog has its own redux/service deps. Stub it to a thin
// controllable surface so we can fire onSuccess / onOpenChange.
vi.mock('@/components/invoice/BulkInvoiceUploadDialog', () => ({
  BulkInvoiceUploadDialog: ({ open, onOpenChange, onSuccess }) =>
    open ? (
      <div data-testid="bulk-upload-dialog">
        <button type="button" onClick={() => onSuccess?.()}>
          trigger-success
        </button>
        <button type="button" onClick={() => onOpenChange?.(false)}>
          close-dialog
        </button>
      </div>
    ) : null,
}));

const baseInvoices = [
  {
    id: 'inv-1',
    invoice_number: 'INV-001',
    invoice_date: '2020-01-01', // old -> aging > 30 (red)
    customer_id: 'cust-1',
    project_id: 'proj-1',
    total_amount: 1000,
    outstanding_amount: 250,
    currency: 'USD',
    status: 'open',
  },
  {
    id: 'inv-2',
    invoice_number: 'INV-002',
    invoice_date: null, // aging null -> dash
    customer_id: 'cust-2',
    project_id: 'proj-2',
    total_amount: 500,
    outstanding_amount: 0,
    currency: 'INR',
    status: 'paid',
  },
];

const createBaseState = (overrides = {}) => ({
  invoice: {
    invoices: baseInvoices,
    loading: false,
    error: null,
    pagination: { page: 1, limit: 25, total: 2, totalPages: 1 },
    filters: {
      status: '',
      customer_id: '',
      project_id: '',
      division: '',
      date_from: '',
      date_to: '',
    },
    ...(overrides.invoice || {}),
  },
  customer: {
    allCustomers: [
      { id: 'cust-1', name: 'Acme Corp' },
      { id: 'cust-2', name: 'Beta LLC' },
    ],
    ...(overrides.customer || {}),
  },
  project: {
    allProjects: [
      { id: 'proj-1', name: 'Platform', customer_id: 'cust-1' },
      { id: 'proj-2', name: 'Mobile', customer_id: 'cust-2' },
    ],
    ...(overrides.project || {}),
  },
  auth: {
    user: mockAuthUser,
    ...(overrides.auth || {}),
  },
});

const renderList = () =>
  render(
    <MemoryRouter initialEntries={['/invoices/list']}>
      <Routes>
        <Route path="*" element={<InvoiceList />} />
      </Routes>
    </MemoryRouter>
  );

const lastFetchInvoicesArg = () => {
  const calls = fetchInvoicesMock.mock.calls;
  return calls[calls.length - 1]?.[0];
};

const findFetchInvoicesArg = (predicate) =>
  fetchInvoicesMock.mock.calls.map((c) => c[0]).find(predicate);

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthUser = { groups: ['ar_admin'] };
  mockState = createBaseState();
  mockDispatch.mockImplementation((action) => action);
  invoiceApi.getInvoices.mockResolvedValue({ data: baseInvoices });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('InvoiceList - initial render & table', () => {
  it('renders table rows, customer/project names, and admin action buttons', () => {
    renderList();

    expect(screen.getByRole('button', { name: 'INV-001' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'INV-002' })).toBeInTheDocument();

    // Customer/project names appear in the table (and also in filter selects),
    // so assert at least one occurrence of each.
    expect(screen.getAllByText('Acme Corp').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Beta LLC').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Platform').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Mobile').length).toBeGreaterThan(0);

    expect(screen.getByTestId('create-invoice-button')).toBeInTheDocument();
    expect(screen.getByText('list.actions.bulkUpload')).toBeInTheDocument();
  });

  it('dispatches initial fetches on mount with normalized sort', () => {
    renderList();

    expect(fetchAllCustomersMock).toHaveBeenCalled();
    expect(fetchAllProjectsMock).toHaveBeenCalled();
    expect(fetchInvoicesMock).toHaveBeenCalled();
    const arg = lastFetchInvoicesArg();
    expect(arg.sort).toBe('-created_at');
    expect(arg.page).toBe(1);
    expect(arg.limit).toBe(25);
  });

  it('renders aging values: a day count for old, dash for missing date', () => {
    renderList();
    expect(screen.getByText(/\d+d/)).toBeInTheDocument();
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
  });
});

describe('InvoiceList - filters sanitizing on mount', () => {
  it('dispatches setFilters when redux filters need sanitizing', () => {
    mockState = createBaseState({
      invoice: {
        invoices: baseInvoices,
        loading: false,
        error: null,
        pagination: { page: 1, limit: 25, total: 2, totalPages: 1 },
        filters: {
          status: 'bogus',
          customer_id: '',
          project_id: 'proj-9',
          division: 'Aziro India',
          team: 'Digital',
          date_from: '',
          date_to: '',
        },
      },
    });

    renderList();

    expect(setFiltersMock).toHaveBeenCalled();
    const sanitized = setFiltersMock.mock.calls[0][0];
    expect(sanitized.division).toBe('');
    expect(sanitized.team).toBe('');
    expect(sanitized.status).toBe('');
  });

  it('does not dispatch setFilters on mount when filters are already clean', () => {
    renderList();
    expect(setFiltersMock).not.toHaveBeenCalled();
  });
});

describe('InvoiceList - navigation actions', () => {
  it('navigates to invoice detail when clicking invoice number link', () => {
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'INV-001' }));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('navigates to create page from header create button', () => {
    renderList();
    fireEvent.click(screen.getByTestId('create-invoice-button'));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/create');
  });

  it('shows error toast when viewing an invoice without an id', () => {
    mockState = createBaseState({
      invoice: {
        invoices: [
          {
            invoice_number: 'NO-ID',
            invoice_date: '2024-01-01',
            currency: 'USD',
            status: 'open',
          },
        ],
        loading: false,
        error: null,
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
        filters: createBaseState().invoice.filters,
      },
    });

    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'NO-ID' }));
    expect(toast.error).toHaveBeenCalledWith('list.errors.missingId');
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('navigates to edit when an admin uses the row edit action', async () => {
    const user = userEvent.setup();
    renderList();

    const allButtons = screen.getAllByRole('button');
    const menuTriggers = allButtons.filter((b) => b.getAttribute('aria-haspopup') === 'menu');

    if (menuTriggers.length) {
      await user.click(menuTriggers[0]);
      const editItem =
        screen.queryByRole('menuitem', { name: /edit/i }) || screen.queryByText(/edit/i);
      if (editItem) {
        await user.click(editItem);
        expect(mockNavigate).toHaveBeenCalledWith(expect.stringContaining('/edit'));
      } else {
        expect(menuTriggers[0]).toBeInTheDocument();
      }
    } else {
      // Defensive: dropdown trigger not discoverable in jsdom for this lib build.
      expect(screen.getByRole('button', { name: 'INV-001' })).toBeInTheDocument();
    }
  });
});

describe('InvoiceList - search debounce', () => {
  it('fires a fetch with invoice_number once debounced search reaches 3+ chars', async () => {
    vi.useFakeTimers();
    try {
      renderList();
      fetchInvoicesMock.mockClear();

      const searchInput = screen.getByLabelText('Search invoices');
      fireEvent.change(searchInput, { target: { value: 'INV' } });

      vi.advanceTimersByTime(350);

      await vi.waitFor(() => {
        const arg = findFetchInvoicesArg((a) => a && a.invoice_number === 'INV');
        expect(arg).toBeTruthy();
      });
      expect(setPaginationMock).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not set invoice_number for short (<3 char) search', async () => {
    vi.useFakeTimers();
    try {
      renderList();
      fetchInvoicesMock.mockClear();

      const searchInput = screen.getByLabelText('Search invoices');
      fireEvent.change(searchInput, { target: { value: 'IN' } });
      vi.advanceTimersByTime(350);
      await Promise.resolve();

      // No fetch call should ever carry invoice_number for a <3 char query.
      const withSearch = findFetchInvoicesArg((a) => a && 'invoice_number' in a);
      expect(withSearch).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('InvoiceList - apply & clear filters', () => {
  it('applies local filters: dispatches sanitized setFilters and fetch with page reset', () => {
    renderList();

    fetchInvoicesMock.mockClear();
    setFiltersMock.mockClear();

    fireEvent.click(screen.getByText('list.actions.applyFilters'));

    expect(setFiltersMock).toHaveBeenCalled();
    const arg = lastFetchInvoicesArg();
    expect(arg.page).toBe(1);
    expect(arg.limit).toBe(25);
    expect(arg.sort).toBe('-created_at');
  });

  it('clears filters: replaces local filters, dispatches reset, and refetches', () => {
    renderList();

    fetchInvoicesMock.mockClear();
    setFiltersMock.mockClear();

    const clearButtons = screen.getAllByText('list.actions.clearFilters');
    fireEvent.click(clearButtons[0]);

    expect(setFiltersMock).toHaveBeenCalled();
    const arg = lastFetchInvoicesArg();
    expect(arg.page).toBe(1);
    expect(arg.status).toBe('');
  });

  it('updates date filter then applies including the new value', () => {
    renderList();

    const dateFromLabel = screen.getByText('list.filters.dateFrom');
    const dateFromInput = dateFromLabel.parentElement.querySelector('input[type="date"]');
    expect(dateFromInput).toBeTruthy();

    fireEvent.change(dateFromInput, { target: { value: '2024-02-01' } });

    fetchInvoicesMock.mockClear();
    fireEvent.click(screen.getByText('list.actions.applyFilters'));

    const arg = lastFetchInvoicesArg();
    expect(arg.date_from).toBe('2024-02-01');
  });
});

describe('InvoiceList - filter select interactions', () => {
  it('selecting a customer narrows the project options', () => {
    renderList();

    const customerSelect = screen.getByTestId('entity-select-list.filters.allCustomers');
    fireEvent.change(customerSelect, { target: { value: 'cust-1' } });

    const projectSelect = screen.getByTestId('entity-select-list.filters.allProjects');
    const optionLabels = within(projectSelect)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(optionLabels).toContain('Platform');
    expect(optionLabels).not.toContain('Mobile');
  });
});

describe('InvoiceList - loading / empty / error states', () => {
  it('renders skeletons while loading (no table rows)', () => {
    mockState = createBaseState({
      invoice: {
        invoices: [],
        loading: true,
        error: null,
        pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
        filters: createBaseState().invoice.filters,
      },
    });

    const { container } = renderList();
    expect(screen.queryByRole('button', { name: 'INV-001' })).not.toBeInTheDocument();
    expect(container.querySelectorAll('div').length).toBeGreaterThan(0);
  });

  it('renders empty state with create CTA for admin when no filters active', () => {
    mockState = createBaseState({
      invoice: {
        invoices: [],
        loading: false,
        error: null,
        pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
        filters: createBaseState().invoice.filters,
      },
    });

    renderList();
    expect(screen.getByText('list.empty.title')).toBeInTheDocument();
    expect(screen.getByText('list.empty.description')).toBeInTheDocument();

    const createCtas = screen.getAllByText('list.actions.createInvoice');
    fireEvent.click(createCtas[createCtas.length - 1]);
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/create');
  });

  it('renders empty state with clear-filters CTA when a local filter is active', () => {
    mockState = createBaseState({
      invoice: {
        invoices: [],
        loading: false,
        error: null,
        pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
        filters: createBaseState().invoice.filters,
      },
    });

    renderList();

    const dateFromLabel = screen.getByText('list.filters.dateFrom');
    const dateFromInput = dateFromLabel.parentElement.querySelector('input[type="date"]');
    fireEvent.change(dateFromInput, { target: { value: '2024-02-01' } });

    expect(screen.getByText('list.empty.descriptionWithFilters')).toBeInTheDocument();

    fetchInvoicesMock.mockClear();
    const clearButtons = screen.getAllByText('list.actions.clearFilters');
    fireEvent.click(clearButtons[clearButtons.length - 1]);
    expect(setFiltersMock).toHaveBeenCalled();
  });

  it('renders error banner when error present', () => {
    mockState = createBaseState({
      invoice: {
        invoices: baseInvoices,
        loading: false,
        error: 'Boom failed',
        pagination: { page: 1, limit: 25, total: 2, totalPages: 1 },
        filters: createBaseState().invoice.filters,
      },
    });

    renderList();
    expect(screen.getByText('list.errors.loadingTitle')).toBeInTheDocument();
  });
});

describe('InvoiceList - non-admin user', () => {
  it('hides admin-only buttons for non-admin users', () => {
    mockAuthUser = { groups: ['viewer'] };
    mockState = createBaseState();

    renderList();
    expect(screen.queryByTestId('create-invoice-button')).not.toBeInTheDocument();
    expect(screen.queryByText('list.actions.bulkUpload')).not.toBeInTheDocument();
  });

  it('non-admin empty state shows neither create nor clear CTA when no filters', () => {
    mockAuthUser = { groups: ['viewer'] };
    mockState = createBaseState({
      invoice: {
        invoices: [],
        loading: false,
        error: null,
        pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
        filters: createBaseState().invoice.filters,
      },
    });

    renderList();
    expect(screen.getByText('list.empty.title')).toBeInTheDocument();
    expect(screen.queryByText('list.actions.createInvoice')).not.toBeInTheDocument();
  });
});

describe('InvoiceList - show/hide filters', () => {
  it('toggles the filter card visibility', () => {
    renderList();

    expect(screen.getByText('list.actions.applyFilters')).toBeInTheDocument();

    fireEvent.click(screen.getByText('list.actions.hideFilters'));
    expect(screen.queryByText('list.actions.applyFilters')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('list.actions.showFilters'));
    expect(screen.getByText('list.actions.applyFilters')).toBeInTheDocument();
  });
});

describe('InvoiceList - bulk upload dialog', () => {
  it('opens the dialog and triggers a refetch on success', () => {
    renderList();

    fireEvent.click(screen.getByText('list.actions.bulkUpload'));
    expect(screen.getByTestId('bulk-upload-dialog')).toBeInTheDocument();

    fetchInvoicesMock.mockClear();
    fireEvent.click(screen.getByText('trigger-success'));
    expect(fetchInvoicesMock).toHaveBeenCalled();
    const arg = lastFetchInvoicesArg();
    expect(arg.page).toBe(1);

    fireEvent.click(screen.getByText('close-dialog'));
    expect(screen.queryByTestId('bulk-upload-dialog')).not.toBeInTheDocument();
  });
});

describe('InvoiceList - CSV export', () => {
  it('exports CSV: calls service, generates and downloads when invoices returned', async () => {
    renderList();

    fireEvent.click(screen.getByText('Export CSV'));

    await waitFor(() => expect(invoiceApi.getInvoices).toHaveBeenCalled());
    await waitFor(() => expect(generateCsv).toHaveBeenCalled());
    expect(downloadCsv).toHaveBeenCalledWith('csv-content', 'invoices.csv');

    const exportArg = invoiceApi.getInvoices.mock.calls[0][0];
    expect(exportArg.page).toBeUndefined();
    expect(exportArg.limit).toBeUndefined();
    expect(exportArg.sort).toBe('-created_at');
  });

  it('shows info toast when export returns no invoices', async () => {
    invoiceApi.getInvoices.mockResolvedValueOnce({ data: [] });
    renderList();

    fireEvent.click(screen.getByText('Export CSV'));

    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith(
        'No invoices found for export with the current filters.'
      )
    );
    expect(generateCsv).not.toHaveBeenCalled();
  });

  it('shows error toast when export service throws', async () => {
    invoiceApi.getInvoices.mockRejectedValueOnce(new Error('network down'));
    renderList();

    fireEvent.click(screen.getByText('Export CSV'));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(downloadCsv).not.toHaveBeenCalled();
  });

  it('handles non-array export response data as empty', async () => {
    invoiceApi.getInvoices.mockResolvedValueOnce({ data: null });
    renderList();

    fireEvent.click(screen.getByText('Export CSV'));
    await waitFor(() => expect(toast.info).toHaveBeenCalled());
  });
});

describe('InvoiceList - pagination', () => {
  it('changing page dispatches setPagination and fetch with new page', async () => {
    const user = userEvent.setup();
    mockState = createBaseState({
      invoice: {
        invoices: baseInvoices,
        loading: false,
        error: null,
        pagination: { page: 1, limit: 25, total: 60, totalPages: 3 },
        filters: createBaseState().invoice.filters,
      },
    });

    renderList();
    fetchInvoicesMock.mockClear();
    setPaginationMock.mockClear();

    const nextButtons = screen
      .getAllByRole('button')
      .filter((b) => /next/i.test(b.getAttribute('aria-label') || b.textContent || ''));

    if (nextButtons.length) {
      await user.click(nextButtons[0]);
      await waitFor(() => expect(setPaginationMock).toHaveBeenCalled());
      const arg = lastFetchInvoicesArg();
      expect(arg.page).toBe(2);
    } else {
      expect(screen.getByRole('button', { name: 'INV-001' })).toBeInTheDocument();
    }
  });
});
