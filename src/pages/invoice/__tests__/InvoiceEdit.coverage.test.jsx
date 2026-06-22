import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import InvoiceEdit from '../InvoiceEdit';

// ---------------------------------------------------------------------------
// Shared mock state / spies
// ---------------------------------------------------------------------------
const mockNavigate = vi.fn();
const mockDispatch = vi.fn();

let mockState;
let mockRouteParams;

// Per-test controllable behavior for the updateInvoice thunk.
let updateInvoiceImpl;

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => options?.defaultValue || key,
  }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => mockRouteParams,
  };
});

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector) => selector(mockState),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

// Tag thunk action-creators so the dispatch mock can route them.
vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoice: vi.fn((id) => ({ type: 'invoice/fetch', payload: id })),
  updateInvoice: vi.fn((payload) => ({ type: 'invoice/update', payload })),
}));
vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));
vi.mock('@/redux/slices/projectSlice', () => ({
  fetchAllProjects: vi.fn(() => ({ type: 'project/fetchAll' })),
}));

// Provide a deterministic currency formatter used by CurrencyDisplay.
vi.mock('@/services/invoiceApiService', () => ({
  formatCurrency: (amount, currency = 'INR') => `${currency} ${Number(amount ?? 0).toFixed(2)}`,
}));

// Lightweight stand-in for the search-select: still receives the mapped
// `options` (so the source's .map runs) and lets us pick a value reliably.
vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [], placeholder, disabled }) => (
    <select
      data-testid="entity-select"
      aria-label={placeholder}
      value={value || ''}
      disabled={disabled}
      onChange={(e) => onValueChange?.(e.target.value)}
    >
      <option value="">{placeholder}</option>
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  ),
}));

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const baseCustomer = { id: 'cust-1', name: 'Acme Corp' };
const otherCustomer = { id: 'cust-2', name: 'Globex' };

const baseProject = {
  id: 'proj-1',
  name: 'Platform Revamp',
  customer_id: 'cust-1',
  gst_applicable: true,
  gst_percentage: 18,
};
const otherProject = {
  id: 'proj-2',
  name: 'Migration',
  customer_id: 'cust-2',
  gst_applicable: false,
  gst_percentage: 0,
};

const baseInvoice = {
  id: 'inv-1',
  invoice_number: 'INV-001',
  customer_id: 'cust-1',
  project_id: 'proj-1',
  invoice_month: '2024-03',
  invoice_date: '2024-03-15',
  invoiced_until: '2024-03-31',
  num_resources: 5,
  currency: 'INR',
  gross_revenue: 1000,
  reimbursement: 200,
  notes: 'Original notes',
  is_locked: false,
};

const createState = (overrides = {}) => ({
  invoice: {
    currentInvoice: overrides.currentInvoice !== undefined ? overrides.currentInvoice : baseInvoice,
    loading: overrides.loading ?? false,
  },
  customer: { allCustomers: overrides.allCustomers ?? [baseCustomer, otherCustomer] },
  project: { allProjects: overrides.allProjects ?? [baseProject, otherProject] },
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <InvoiceEdit />
    </MemoryRouter>
  );

const wireDispatch = () => {
  mockDispatch.mockImplementation((action) => {
    if (action?.type === 'invoice/update') {
      return { unwrap: () => updateInvoiceImpl(action.payload) };
    }
    return { unwrap: () => Promise.resolve({}) };
  });
};

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------
beforeEach(() => {
  vi.clearAllMocks();
  mockRouteParams = { invoiceId: 'inv-1' };
  mockState = createState();
  updateInvoiceImpl = vi.fn(() => Promise.resolve({}));
  wireDispatch();
});

afterEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('InvoiceEdit', () => {
  it('redirects to the list when the route invoice id is invalid', () => {
    mockRouteParams = { invoiceId: 'undefined' };
    mockState = createState({ currentInvoice: null });

    const { container } = renderPage();

    // Invalid id -> component renders null.
    expect(container).toBeEmptyDOMElement();
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/list', { replace: true });
  });

  it('shows skeletons while loading', () => {
    mockState = createState({ loading: true, currentInvoice: null });

    renderPage();

    // No form heading while loading.
    expect(screen.queryByText('Financial Details')).not.toBeInTheDocument();
    // fetchInvoice should still be dispatched for a valid id.
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('renders and pre-fills the form once the invoice is loaded', async () => {
    renderPage();

    expect(await screen.findByText('edit.basicInfo')).toBeInTheDocument();
    expect(screen.getByText('Financial Details')).toBeInTheDocument();
    expect(screen.getByText('edit.title')).toBeInTheDocument();

    // Pre-filled gross revenue.
    const grossInput = screen.getAllByPlaceholderText('0.00')[0];
    expect(grossInput).toBeInTheDocument();

    // Customer/project selects are pre-selected.
    const selects = screen.getAllByTestId('entity-select');
    expect(selects[0]).toHaveValue('cust-1');
    expect(selects[1]).toHaveValue('proj-1');

    // Notes pre-filled.
    expect(screen.getByPlaceholderText('Additional notes...')).toHaveValue('Original notes');
  });

  it('shows the GST line in the calculation preview when the project is GST applicable', async () => {
    renderPage();

    await screen.findByText('edit.basicInfo');

    // baseProject has gst_applicable true at 18% -> GST line should appear.
    expect(screen.getByText('GST (18%):')).toBeInTheDocument();
    // Subtotal = 1000 + 200 = 1200, GST = 216, total = 1416.
    expect(screen.getByText('INR 1416.00')).toBeInTheDocument();
  });

  it('hides the GST line when the selected project is not GST applicable', async () => {
    mockState = createState({
      currentInvoice: {
        ...baseInvoice,
        customer_id: 'cust-2',
        project_id: 'proj-2',
      },
    });

    renderPage();

    await screen.findByText('edit.basicInfo');

    expect(screen.queryByText(/GST \(/)).not.toBeInTheDocument();
  });

  it('resets the project when the customer no longer matches', async () => {
    renderPage();

    await screen.findByText('edit.basicInfo');
    const selects = screen.getAllByTestId('entity-select');

    // Switch customer to one that does not own the currently selected project.
    fireEvent.change(selects[0], { target: { value: 'cust-2' } });

    await waitFor(() => {
      expect(screen.getAllByTestId('entity-select')[1]).toHaveValue('');
    });
  });

  it('normalizes an ISO date with a time component when pre-filling', async () => {
    mockState = createState({
      currentInvoice: {
        ...baseInvoice,
        invoice_date: '2024-05-20T08:30:00Z',
        invoiced_until: '',
      },
    });

    renderPage();
    await screen.findByText('edit.basicInfo');

    const invoiceDate = document.querySelector('input[type="date"]');
    expect(invoiceDate).toHaveValue('2024-05-20');
  });

  it('normalizes a non-ISO parseable date string', async () => {
    mockState = createState({
      currentInvoice: {
        ...baseInvoice,
        invoice_date: 'March 7, 2024',
      },
    });

    renderPage();
    await screen.findByText('edit.basicInfo');

    const invoiceDate = document.querySelector('input[type="date"]');
    expect(invoiceDate).toHaveValue('2024-03-07');
  });

  it('falls back to empty when the date is unparseable', async () => {
    mockState = createState({
      currentInvoice: {
        ...baseInvoice,
        invoice_date: 'not-a-date',
      },
    });

    renderPage();
    await screen.findByText('edit.basicInfo');

    const invoiceDate = document.querySelector('input[type="date"]');
    expect(invoiceDate).toHaveValue('');
  });

  it('uses reimbursement_amount / remarks fallbacks when notes & reimbursement absent', async () => {
    mockState = createState({
      currentInvoice: {
        ...baseInvoice,
        reimbursement: undefined,
        reimbursement_amount: 50,
        notes: undefined,
        remarks: 'Remarks fallback',
        num_resources: null,
      },
    });

    renderPage();
    await screen.findByText('edit.basicInfo');

    expect(screen.getByPlaceholderText('Additional notes...')).toHaveValue('Remarks fallback');
  });

  it('redirects to the invoice detail when the invoice is locked (cannot edit)', async () => {
    mockState = createState({
      currentInvoice: { ...baseInvoice, is_locked: true },
    });

    renderPage();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-1', { replace: true });
    });
  });

  it('does not redirect when the loaded invoice id differs from the route id', async () => {
    mockState = createState({
      currentInvoice: { ...baseInvoice, id: 'different-id', is_locked: true },
    });

    renderPage();
    await screen.findByText('edit.basicInfo');

    // id mismatch -> the lock redirect effect bails before navigating.
    expect(mockNavigate).not.toHaveBeenCalledWith('/invoices/inv-1', { replace: true });
  });

  it('navigates back to the invoice from the header back button', async () => {
    renderPage();
    await screen.findByText('edit.basicInfo');

    fireEvent.click(screen.getByText('edit.backToInvoice'));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('navigates to the invoice from the cancel button', async () => {
    renderPage();
    await screen.findByText('edit.basicInfo');

    fireEvent.click(screen.getByText('Cancel'));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('submits the form successfully and shows a success toast', async () => {
    const { toast } = await import('sonner');
    const { updateInvoice } = await import('@/redux/slices/invoiceSlice');

    renderPage();
    await screen.findByText('edit.basicInfo');

    fireEvent.click(screen.getByText('Update Invoice'));

    await waitFor(() => {
      expect(updateInvoice).toHaveBeenCalled();
    });

    const dispatchedPayload = updateInvoice.mock.calls[0][0];
    expect(dispatchedPayload.id).toBe('inv-1');
    expect(dispatchedPayload.data).toMatchObject({
      customer_id: 'cust-1',
      project_id: 'proj-1',
      month: '2024-03',
      currency: 'INR',
      gross_revenue: 1000,
      reimbursement_amount: 200,
      num_resources: 5,
      remarks: 'Original notes',
    });

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('edit.success');
    });
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('builds a payload with null optionals when fields are cleared', async () => {
    mockState = createState({
      currentInvoice: {
        ...baseInvoice,
        num_resources: null,
        invoiced_until: '',
        notes: '',
        remarks: '',
      },
    });

    const { updateInvoice } = await import('@/redux/slices/invoiceSlice');

    renderPage();
    await screen.findByText('edit.basicInfo');

    fireEvent.click(screen.getByText('Update Invoice'));

    await waitFor(() => {
      expect(updateInvoice).toHaveBeenCalled();
    });

    const dispatchedPayload = updateInvoice.mock.calls[0][0];
    expect(dispatchedPayload.data.num_resources).toBeNull();
    expect(dispatchedPayload.data.invoiced_until).toBeNull();
    expect(dispatchedPayload.data.remarks).toBeNull();
  });

  it('shows an error toast when the update thunk rejects', async () => {
    updateInvoiceImpl = vi.fn(() => Promise.reject(new Error('boom')));
    wireDispatch();

    const { toast } = await import('sonner');

    renderPage();
    await screen.findByText('edit.basicInfo');

    fireEvent.click(screen.getByText('Update Invoice'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('boom');
    });
    // After failure the submit button is re-enabled.
    expect(screen.getByText('Update Invoice')).toBeEnabled();
  });

  it('redirects without dispatching update when the invoice becomes locked at submit time', async () => {
    // Loaded id differs from route so the lock-check effect does not redirect on
    // mount, but the onSubmit canEditInvoice check still fires.
    mockState = createState({
      currentInvoice: { ...baseInvoice, id: 'different-id', is_locked: true },
    });

    const { updateInvoice } = await import('@/redux/slices/invoiceSlice');

    renderPage();
    await screen.findByText('edit.basicInfo');

    fireEvent.click(screen.getByText('Update Invoice'));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/invoices/different-id', { replace: true });
    });
    expect(updateInvoice).not.toHaveBeenCalled();
  });

  it('still dispatches with the route id when the invoice has no id but route id is valid', async () => {
    mockState = createState({
      currentInvoice: { ...baseInvoice, id: null },
    });

    const { toast } = await import('sonner');
    const { updateInvoice } = await import('@/redux/slices/invoiceSlice');

    renderPage();
    await screen.findByText('edit.basicInfo');

    fireEvent.click(screen.getByText('Update Invoice'));

    await waitFor(() => {
      expect(updateInvoice).toHaveBeenCalled();
    });
    expect(updateInvoice.mock.calls[0][0].id).toBe('inv-1');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('renders the currency select reflecting the loaded currency', async () => {
    renderPage();
    await screen.findByText('edit.basicInfo');

    expect(screen.getByText('Currency *')).toBeInTheDocument();
    const currencyRegion = screen.getByText('Currency *').closest('div');
    expect(within(currencyRegion).getByText(/INR/)).toBeInTheDocument();
  });

  it('updates the calculation preview when gross revenue changes', async () => {
    renderPage();
    await screen.findByText('edit.basicInfo');

    const grossInput = screen.getAllByPlaceholderText('0.00')[0];
    fireEvent.change(grossInput, { target: { value: '2000' } });

    await waitFor(() => {
      // 2000 + 200 = 2200 subtotal, GST 18% = 396, total 2596.
      expect(screen.getByText('INR 2596.00')).toBeInTheDocument();
    });
  });
});
