import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Payments from '../Payments';

// ---- redux / router mocks ---------------------------------------------------
const mockDispatch = vi.fn();
const mockNavigate = vi.fn();
let mockState;

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector) => selector(mockState),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  // Link is used indirectly via InvoicePageHeader when backHref is set (not here),
  // but stub it to be safe.
  Link: ({ to, children }) => <a href={to}>{children}</a>,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, opts) => opts?.defaultValue || key }),
}));

// ---- redux slice action-creator mocks (sentinel actions) --------------------
vi.mock('@/redux/slices/paymentSlice', () => ({
  fetchPayments: vi.fn((arg) => ({ type: 'fetchPayments', arg })),
  setPagination: vi.fn((arg) => ({ type: 'setPagination', arg })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'fetchAllCustomers' })),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoices: vi.fn((arg) => ({ type: 'fetchInvoices', arg })),
}));

// ---- service formatters (used by Currency/Date displays) --------------------
vi.mock('@/services/invoiceApiService', () => ({
  formatCurrency: (amount, currency = 'INR') => `${currency} ${Number(amount).toFixed(2)}`,
  formatDate: (date) => (date ? `date:${date}` : '—'),
}));

// ---- stub EntitySearchSelect: expose options as clickable buttons -----------
vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [], placeholder }) => (
    <div data-testid="entity-select">
      <span data-testid="entity-value">{value || placeholder}</span>
      {options.map((opt) => (
        <button
          key={opt.value || 'all'}
          type="button"
          data-testid={`entity-opt-${opt.value || 'all'}`}
          onClick={() => onValueChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  ),
}));

// ---- stub the Radix Select with a native <select> ---------------------------
vi.mock('@/components/ui/select', () => {
  const Select = ({ value, onValueChange, children }) => (
    <select
      data-testid="method-select"
      value={value || ''}
      onChange={(e) => onValueChange(e.target.value)}
    >
      {children}
    </select>
  );
  const SelectContent = ({ children }) => <>{children}</>;
  const SelectItem = ({ value, children }) => <option value={value}>{children}</option>;
  const SelectTrigger = ({ children }) => <>{children}</>;
  const SelectValue = () => null;
  return { Select, SelectContent, SelectItem, SelectTrigger, SelectValue };
});

// ---- helpers ----------------------------------------------------------------
const customer = { id: 'cust-1', name: 'Acme Corp' };

const invoiceA = { id: 'inv-1', invoice_number: 'INV-001', currency: 'INR' };
const invoiceB = { id: 'inv-2', invoice_number: 'INV-002', currency: 'USD' };

// Payment whose customer name comes from the nested customer object,
// and whose invoice number / id come from payment.invoice.
const paymentNested = {
  id: 'pay-1',
  payment_date: '2026-01-01',
  reference_number: 'REF-100',
  payment_method: 'wire transfer',
  payment_amount: 1000,
  currency: 'INR',
  customer: { name: 'Nested Cust' },
  invoice: { id: 'inv-9', invoice_number: 'INV-NESTED', currency: 'EUR' },
};

// Payment that needs lookups: customer via allCustomers, invoice via invoices list.
const paymentLookup = {
  id: 'pay-2',
  payment_date: '2026-02-02',
  reference_number: null, // exercises the '-' fallback
  payment_method: 'cash',
  payment_amount: 500,
  customer_id: 'cust-1',
  invoice_id: 'inv-1',
};

// Advance payment: no invoice references at all -> "Advance Payment", non-clickable.
const paymentAdvance = {
  id: 'pay-3',
  payment_date: '2026-03-03',
  reference_number: 'REF-300',
  payment_method: 'ach',
  payment_amount: 250,
};

// Payment resolved purely from allocations (invoice id + number + currency).
const paymentViaAllocations = {
  id: 'pay-4',
  payment_date: '2026-04-04',
  reference_number: 'REF-400',
  payment_method: 'check',
  payment_amount: 750,
  allocations: [
    { invoice_id: 'inv-7', invoice: { invoice_number: 'INV-ALLOC', currency: 'GBP' } },
  ],
};

// Payment with an invoice_id that doesn't resolve to a number anywhere -> "Unknown".
const paymentUnknown = {
  id: 'pay-5',
  payment_date: '2026-05-05',
  reference_number: 'REF-500',
  payment_method: 'wire transfer',
  payment_amount: 999,
  invoice_id: 'inv-missing',
};

function makeState(overrides = {}) {
  return {
    payment: {
      payments: [paymentNested],
      loading: false,
      error: null,
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      ...(overrides.payment || {}),
    },
    customer: {
      allCustomers: [customer],
      ...(overrides.customer || {}),
    },
    invoice: {
      invoices: [invoiceA, invoiceB],
      ...(overrides.invoice || {}),
    },
  };
}

beforeEach(() => {
  mockState = makeState();
  mockDispatch.mockReset();
  mockDispatch.mockImplementation((action) => action);
  mockNavigate.mockReset();
});

describe('Payments', () => {
  it('fetches customers, invoices, and payments on mount', async () => {
    render(<Payments />);

    await waitFor(() => {
      const types = mockDispatch.mock.calls.map((c) => c[0]?.type);
      expect(types).toContain('fetchAllCustomers');
      expect(types).toContain('fetchInvoices');
      expect(types).toContain('fetchPayments');
    });

    // fetchInvoices is called with a high limit to resolve invoice numbers.
    const invoiceCall = mockDispatch.mock.calls.find((c) => c[0]?.type === 'fetchInvoices');
    expect(invoiceCall[0].arg).toEqual({ limit: 1000 });

    // fetchPayments merges pagination + (initial empty) applied filters.
    const paymentCall = mockDispatch.mock.calls.find((c) => c[0]?.type === 'fetchPayments');
    expect(paymentCall[0].arg).toMatchObject({ page: 1, limit: 10 });
  });

  it('renders the table with a nested-invoice clickable link and navigates on click', () => {
    render(<Payments />);

    // Header rendered.
    expect(screen.getByTestId('invoice-page-heading')).toBeInTheDocument();

    // Nested customer name + nested invoice number.
    expect(screen.getByText('Nested Cust')).toBeInTheDocument();
    const link = screen.getByRole('button', { name: 'INV-NESTED' });
    fireEvent.click(link);
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-9');

    // Reference number rendered; status badge "Received" present.
    expect(screen.getByText('REF-100')).toBeInTheDocument();
    expect(screen.getByText('Received')).toBeInTheDocument();

    // Currency uses nested invoice currency (EUR) since payment.currency is INR -> payment.currency wins.
    expect(screen.getByText('INR 1000.00')).toBeInTheDocument();
  });

  it('resolves customer + invoice via lookup lists and shows "-" for missing reference', () => {
    mockState = makeState({ payment: { payments: [paymentLookup] } });
    render(<Payments />);

    // Customer resolved via allCustomers and rendered inside the table cell
    // (the name also appears as a filter option button, so scope to the table).
    const table = screen.getByRole('table');
    expect(within(table).getByText('Acme Corp')).toBeInTheDocument();
    // Invoice number resolved via invoices list, rendered as a clickable button.
    fireEvent.click(within(table).getByRole('button', { name: 'INV-001' }));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-1');
    // Missing reference -> '-'.
    expect(within(table).getByText('-')).toBeInTheDocument();
  });

  it('renders "Advance Payment" italic (non-clickable) when no invoice references exist', () => {
    mockState = makeState({ payment: { payments: [paymentAdvance] } });
    render(<Payments />);

    const advance = screen.getByText('Advance Payment');
    expect(advance.tagName).toBe('SPAN');
    expect(advance).toHaveClass('italic');
    // No navigation button for the invoice cell.
    expect(screen.queryByRole('button', { name: 'Advance Payment' })).toBeNull();
  });

  it('resolves invoice id + currency from allocations when top-level fields are absent', () => {
    mockState = makeState({ payment: { payments: [paymentViaAllocations] } });
    render(<Payments />);

    // Source behavior: getPaymentInvoiceNumber returns "Advance Payment" because
    // there is no top-level invoice_id / nested invoice number, but the invoice id
    // still resolves from allocations -> the cell is a clickable button.
    const table = screen.getByRole('table');
    fireEvent.click(within(table).getByRole('button', { name: 'Advance Payment' }));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-7');
    // Currency resolved from allocation invoice (GBP).
    expect(within(table).getByText('GBP 750.00')).toBeInTheDocument();
  });

  it('falls back to the allocations invoice_number when the invoice lookup has no number', () => {
    // invoice_id is present (so not "Advance Payment") but resolves to an invoice
    // without an invoice_number, exercising the allocations .find callback (line 131).
    const payment = {
      id: 'pay-6',
      payment_date: '2026-06-06',
      reference_number: 'REF-600',
      payment_method: 'cash',
      payment_amount: 123,
      invoice_id: 'inv-nonum',
      allocations: [{ invoice: { invoice_number: 'INV-FROM-ALLOC' } }],
    };
    mockState = makeState({
      payment: { payments: [payment] },
      invoice: { invoices: [{ id: 'inv-nonum' }] }, // found but no invoice_number
    });
    render(<Payments />);

    const table = screen.getByRole('table');
    expect(within(table).getByText('INV-FROM-ALLOC')).toBeInTheDocument();
  });

  it('renders "Unknown" italic when an invoice_id has no matching number', () => {
    mockState = makeState({ payment: { payments: [paymentUnknown] } });
    render(<Payments />);

    // Invoice id normalizes to a value -> clickable button with "Unknown" text.
    const btn = screen.getByRole('button', { name: 'Unknown' });
    fireEvent.click(btn);
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-missing');
  });

  it('shows the loading skeletons when loading is true', () => {
    mockState = makeState({ payment: { payments: [], loading: true } });
    const { container } = render(<Payments />);
    // No table; skeleton placeholders rendered instead.
    expect(screen.queryByRole('table')).toBeNull();
    expect(container.querySelectorAll('.h-12').length).toBeGreaterThan(0);
  });

  it('shows the default empty state (no filters) without a clear button', () => {
    mockState = makeState({ payment: { payments: [] } });
    render(<Payments />);

    expect(screen.getByText('No payments recorded yet')).toBeInTheDocument();
    expect(
      screen.getByText('Record your first payment to start tracking received funds')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear Filters' })).toBeNull();
  });

  it('shows the filtered empty state with a Clear Filters button when a filter is set', () => {
    mockState = makeState({ payment: { payments: [] } });
    render(<Payments />);

    // Set a local filter (customer) so localFilters has a truthy value.
    fireEvent.click(screen.getByTestId('entity-opt-cust-1'));

    expect(
      screen.getByText('Try adjusting your filters to see more results')
    ).toBeInTheDocument();

    // Clear Filters resets local filters + applied filters + pagination.
    mockDispatch.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));
    const types = mockDispatch.mock.calls.map((c) => c[0]?.type);
    expect(types).toContain('setPagination');
  });

  it('renders the error banner with a derived message', () => {
    mockState = makeState({
      payment: { payments: [], error: { message: 'Boom failure' } },
    });
    render(<Payments />);

    expect(screen.getByText('Boom failure')).toBeInTheDocument();
  });

  it('toggles the filter panel visibility via the header button', () => {
    // Use an empty-payments state so the table (and its pagination select stub)
    // does not render, keeping the filter select the only method-select.
    mockState = makeState({ payment: { payments: [] } });
    render(<Payments />);

    // Filters visible initially -> the method select stub is present.
    expect(screen.getByTestId('method-select')).toBeInTheDocument();

    // The toggle button shows the "hide" label while visible.
    const toggle = screen.getByRole('button', { name: 'payments.hideFilters' });
    fireEvent.click(toggle);

    // After hiding, the InvoiceFilterCard returns null -> select gone.
    expect(screen.queryByTestId('method-select')).toBeNull();
    expect(screen.getByRole('button', { name: 'payments.showFilters' })).toBeInTheDocument();
  });

  it('applies filters: dispatches setPagination and re-fetches with the applied filters', async () => {
    // Empty payments -> table/pagination select absent, so the filter select is unique.
    mockState = makeState({ payment: { payments: [] } });
    render(<Payments />);

    // Change the payment method filter.
    fireEvent.change(screen.getByTestId('method-select'), { target: { value: 'Cash' } });
    // Change both date inputs (date_from + date_to onChange handlers).
    const dateInputs = document.querySelectorAll('input[type="date"]');
    fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
    fireEvent.change(dateInputs[1], { target: { value: '2026-12-31' } });

    mockDispatch.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'payments.applyFilters' }));

    await waitFor(() => {
      const types = mockDispatch.mock.calls.map((c) => c[0]?.type);
      expect(types).toContain('setPagination');
    });

    // The re-fetch effect runs with the newly applied filters.
    await waitFor(() => {
      const paymentCall = mockDispatch.mock.calls.find((c) => c[0]?.type === 'fetchPayments');
      expect(paymentCall).toBeTruthy();
      expect(paymentCall[0].arg).toMatchObject({
        payment_method: 'Cash',
        date_from: '2026-01-01',
        date_to: '2026-12-31',
      });
    });
  });

  it('drives the pagination onPaginationChange handler (function updater) via DataTablePagination', () => {
    mockState = makeState({
      payment: {
        payments: [paymentNested, paymentLookup],
        pagination: { page: 1, limit: 10, total: 25, totalPages: 3 },
      },
    });
    render(<Payments />);

    mockDispatch.mockClear();
    // The "Next" page control triggers onPaginationChange with a function updater.
    const next = screen.getByRole('button', { name: /next page/i });
    fireEvent.click(next);

    const paginationCall = mockDispatch.mock.calls.find((c) => c[0]?.type === 'setPagination');
    expect(paginationCall).toBeTruthy();
    expect(paginationCall[0].arg).toMatchObject({ page: 2, limit: 10 });
  });
});
