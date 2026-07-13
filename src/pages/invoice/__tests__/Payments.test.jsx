import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  fetchPayments: vi.fn((p) => ({ type: 'payment/fetch', payload: p })),
  setPagination: vi.fn((p) => ({ type: 'payment/setPagination', payload: p })),
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
  fetchInvoices: vi.fn((p) => ({ type: 'invoice/fetch', payload: p })),
  state: {
    payment: {
      payments: [],
      loading: false,
      error: null,
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
    },
    customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
    invoice: { invoices: [{ id: 'inv-1', invoice_number: 'INV-1' }] },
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

vi.mock('@/redux/slices/paymentSlice', () => ({
  fetchPayments: (...a) => mocks.fetchPayments(...a),
  setPagination: (...a) => mocks.setPagination(...a),
}));
vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: (...a) => mocks.fetchAllCustomers(...a),
}));
vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoices: (...a) => mocks.fetchInvoices(...a),
}));

vi.mock('@/lib/getErrorMessage', () => ({
  getErrorMessage: (e, fb) => (typeof e === 'string' ? e : fb),
}));

vi.mock('./shared/entityLookup', () => ({
  findEntityNameById: (list, id) => list.find((c) => c.id === id)?.name ?? id,
}));
vi.mock('../shared/entityLookup', () => ({
  findEntityNameById: (list, id) => list.find((c) => c.id === id)?.name ?? id,
}));

vi.mock('./shared/invoiceIdentity', () => ({
  normalizeEntityId: (id) => id ?? null,
}));
vi.mock('../shared/invoiceIdentity', () => ({
  normalizeEntityId: (id) => id ?? null,
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount, currency }) => (
    <span>
      {currency ?? 'none'} {amount}
    </span>
  ),
}));
vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <span>{date}</span>,
}));
vi.mock('@/components/invoice/PaymentMethodBadge', () => ({
  PaymentMethodBadge: ({ method }) => <span>{method}</span>,
}));
vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, actions }) => (
    <div>
      <h1>{title}</h1>
      {actions}
    </div>
  ),
}));
vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [] }) => (
    <select
      data-testid="customer-filter"
      value={value}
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

import Payments from '../Payments';

function baseState() {
  return {
    payment: {
      payments: [],
      loading: false,
      error: null,
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
    },
    customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
    invoice: { invoices: [{ id: 'inv-1', invoice_number: 'INV-1' }] },
  };
}

describe('Payments page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.navigate.mockClear();
    mocks.fetchPayments.mockClear();
    mocks.setPagination.mockClear();
    mocks.fetchAllCustomers.mockClear();
    mocks.fetchInvoices.mockClear();
    mocks.state = baseState();
  });

  it('renders loading skeletons', () => {
    mocks.state.payment.loading = true;
    const { container } = render(<Payments />);
    expect(container.querySelector('.h-12')).toBeTruthy();
    expect(mocks.fetchAllCustomers).toHaveBeenCalled();
    expect(mocks.fetchInvoices).toHaveBeenCalledWith({ limit: 1000 });
  });

  it('renders empty state with no active filters', () => {
    render(<Payments />);
    expect(screen.getByText('No payments recorded yet')).toBeInTheDocument();
    expect(
      screen.getByText('Record your first payment to start tracking received funds')
    ).toBeInTheDocument();
  });

  it('renders empty state with an active filter and a clear button', () => {
    render(<Payments />);
    fireEvent.change(screen.getByTestId('customer-filter'), { target: { value: 'c1' } });
    expect(
      screen.getByText('Try adjusting your filters to see more results')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Clear Filters'));
    expect(mocks.setPagination).toHaveBeenCalled();
  });

  it('renders an error block', () => {
    mocks.state.payment.error = 'boom';
    render(<Payments />);
    expect(screen.getByText('payments.errors.loadingTitle')).toBeInTheDocument();
    expect(screen.getByText('boom')).toBeInTheDocument();
  });

  it('renders rows with invoice link navigation', () => {
    mocks.state.payment.payments = [
      {
        id: 'pay-1',
        payment_date: '2026-01-01',
        reference_number: 'REF-1',
        customer_id: 'c1',
        invoice_id: 'inv-1',
        payment_amount: 500,
        payment_method: 'ACH',
        currency: 'USD',
      },
    ];
    render(<Payments />);
    expect(screen.getByText('REF-1')).toBeInTheDocument();
    expect(screen.getAllByText('Acme').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'INV-1' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('renders an advance payment row (no invoice, no reference)', () => {
    mocks.state.payment.payments = [
      {
        id: 'pay-2',
        payment_date: '2026-02-01',
        reference_number: '',
        customer: { name: 'Globex' },
        payment_amount: 200,
        payment_method: 'Cash',
      },
    ];
    render(<Payments />);
    expect(screen.getByText('Advance Payment')).toBeInTheDocument();
    expect(screen.getByText('Globex')).toBeInTheDocument();
    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it('resolves invoice number and currency via allocations', () => {
    mocks.state.payment.payments = [
      {
        id: 'pay-3',
        payment_date: '2026-03-01',
        reference_number: 'REF-3',
        customer_id: 'unknown',
        invoice_id: 'inv-99',
        allocations: [
          { invoice_id: 'inv-9', invoice: { invoice_number: 'INV-9', currency: 'EUR' } },
        ],
        payment_amount: 300,
        payment_method: 'Check',
      },
    ];
    render(<Payments />);
    expect(screen.getByText('INV-9')).toBeInTheDocument();
  });

  it('resolves invoice number from the invoices store when only invoice_id present', () => {
    mocks.state.payment.payments = [
      {
        id: 'pay-4',
        payment_date: '2026-04-01',
        reference_number: 'REF-4',
        customer_id: 'c1',
        invoice_id: 'inv-1',
        payment_amount: 100,
        payment_method: 'Wire Transfer',
      },
    ];
    // remove nested data so the store lookup branch runs
    render(<Payments />);
    expect(screen.getByText('INV-1')).toBeInTheDocument();
  });

  it('shows Unknown when invoice id cannot be resolved', () => {
    mocks.state.payment.payments = [
      {
        id: 'pay-5',
        payment_date: '2026-05-01',
        reference_number: 'REF-5',
        customer_id: 'c1',
        invoice_id: 'missing',
        payment_amount: 100,
        payment_method: 'Cash',
      },
    ];
    render(<Payments />);
    expect(screen.getByText('Unknown')).toBeInTheDocument();
  });

  it('toggles the filter panel', () => {
    render(<Payments />);
    const toggle = screen.getByText('payments.hideFilters');
    fireEvent.click(toggle);
    expect(screen.getByText('payments.showFilters')).toBeInTheDocument();
  });

  it('applies and clears filters', () => {
    render(<Payments />);
    fireEvent.click(screen.getByText('payments.applyFilters'));
    fireEvent.click(screen.getByText('payments.clearFilters'));
    expect(mocks.setPagination).toHaveBeenCalled();
  });

  it('changes the date and payment-method filters', () => {
    render(<Payments />);
    const dateInputs = document.querySelectorAll('input[type="date"]');
    expect(dateInputs).toHaveLength(2);
    fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
    fireEvent.change(dateInputs[1], { target: { value: '2026-02-01' } });
    expect(dateInputs[0].value).toBe('2026-01-01');
  });
});
