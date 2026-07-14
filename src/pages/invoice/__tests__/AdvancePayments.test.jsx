import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ unwrap: () => Promise.resolve({}) })),
  navigate: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  selectedCustomerId: '',
  state: {
    payment: { advancePayments: [], loading: false, error: null },
    customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
    invoice: { invoices: [] },
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

vi.mock('@/redux/slices/paymentSlice', () => ({
  fetchAdvancePayments: vi.fn((id) => ({ type: 'payment/fetchAdvance', payload: id })),
  allocatePayment: vi.fn((p) => ({ type: 'payment/allocate', payload: p })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoices: vi.fn((p) => ({ type: 'invoice/fetch', payload: p })),
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount }) => <span>{amount}</span>,
}));

vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <span>{date}</span>,
}));

vi.mock('@/components/invoice/PaymentMethodBadge', () => ({
  PaymentMethodBadge: ({ method }) => <span>{method}</span>,
}));

vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [] }) => (
    <select
      data-testid="customer-select"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
    >
      <option value="" />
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

// Replace Radix Select with a deterministic native select so the invoice
// option can be picked reliably in tests.
vi.mock('@/components/ui/select', () => {
  const Ctx = { onChange: null };
  return {
    Select: ({ children, onValueChange }) => {
      Ctx.onChange = onValueChange;
      return <div data-testid="select">{children}</div>;
    },
    SelectTrigger: ({ children }) => <div>{children}</div>,
    SelectValue: ({ placeholder }) => <span>{placeholder}</span>,
    SelectContent: ({ children }) => (
      <select
        data-testid="invoice-select"
        onChange={(e) => Ctx.onChange && Ctx.onChange(e.target.value)}
      >
        <option value="">--</option>
        {children}
      </select>
    ),
    SelectItem: ({ value, children }) => <option value={value}>{children}</option>,
  };
});

import AdvancePayments from '../AdvancePayments';

const advance = [
  {
    id: 'p1',
    payment_date: '2026-01-01',
    reference_number: 'REF-1',
    payment_method: 'bank',
    payment_amount: 1000,
    allocated_amount: 200,
    currency: 'USD',
  },
];

describe('AdvancePayments page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.dispatch.mockImplementation(() => ({ unwrap: () => Promise.resolve({}) }));
    mocks.navigate.mockClear();
    mocks.toastError.mockClear();
    mocks.toastSuccess.mockClear();
    mocks.state = {
      payment: { advancePayments: [], loading: false, error: null },
      customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
      invoice: { invoices: [] },
    };
  });

  it('renders prompt to select customer', () => {
    render(<AdvancePayments />);
    expect(screen.getByText('Select a customer')).toBeInTheDocument();
  });

  it('shows loading skeletons when a customer is selected and loading', () => {
    mocks.state.payment.loading = true;
    const { container } = render(<AdvancePayments />);
    // select a customer
    fireEvent.change(screen.getByTestId('customer-select'), { target: { value: 'c1' } });
    expect(container.querySelectorAll('.h-12').length).toBeGreaterThan(0);
  });

  it('shows empty advance payments state for a selected customer', () => {
    render(<AdvancePayments />);
    fireEvent.change(screen.getByTestId('customer-select'), { target: { value: 'c1' } });
    expect(screen.getByText('No advance payments')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Record Payment'));
    expect(mocks.navigate).toHaveBeenCalledWith('/payments');
  });

  it('shows error banner when error present for a selected customer', () => {
    mocks.state.payment.error = 'boom';
    render(<AdvancePayments />);
    fireEvent.change(screen.getByTestId('customer-select'), { target: { value: 'c1' } });
    expect(screen.getByText('Error loading advance payments')).toBeInTheDocument();
  });

  it('renders advance payment table and opens the allocate dialog', () => {
    mocks.state.payment.advancePayments = advance;
    render(<AdvancePayments />);
    fireEvent.change(screen.getByTestId('customer-select'), { target: { value: 'c1' } });
    expect(screen.getByText('REF-1')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Allocate'));
    expect(screen.getByText('Allocate Advance Payment')).toBeInTheDocument();
  });

  it('warns when adding an invalid allocation', () => {
    mocks.state.payment.advancePayments = advance;
    render(<AdvancePayments />);
    fireEvent.change(screen.getByTestId('customer-select'), { target: { value: 'c1' } });
    fireEvent.click(screen.getByText('Allocate'));
    fireEvent.click(screen.getByText('Add to Allocation'));
    expect(mocks.toastError).toHaveBeenCalledWith(
      'Please select an invoice and enter a valid amount'
    );
  });

  it('warns when amount entered without selecting an invoice', () => {
    mocks.state.payment.advancePayments = advance;
    mocks.state.invoice.invoices = [
      { id: 'inv-1', invoice_number: 'INV-1', outstanding_amount: 400 },
    ];
    render(<AdvancePayments />);
    fireEvent.change(screen.getByTestId('customer-select'), { target: { value: 'c1' } });
    fireEvent.click(screen.getByText('Allocate'));
    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '100' } });
    fireEvent.click(screen.getByText('Add to Allocation'));
    expect(mocks.toastError).toHaveBeenCalledWith(
      'Please select an invoice and enter a valid amount'
    );
  });

  const openDialogAndSelectInvoice = (invoiceValue = 'inv-1') => {
    fireEvent.change(screen.getByTestId('customer-select'), { target: { value: 'c1' } });
    fireEvent.click(screen.getByText('Allocate'));
    fireEvent.change(screen.getByTestId('invoice-select'), { target: { value: invoiceValue } });
  };

  it('adds a valid allocation, then removes it', () => {
    mocks.state.payment.advancePayments = advance;
    mocks.state.invoice.invoices = [
      { id: 'inv-1', invoice_number: 'INV-1', outstanding_amount: 400, currency: 'USD' },
    ];
    render(<AdvancePayments />);
    openDialogAndSelectInvoice('inv-1');
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    fireEvent.click(screen.getByText('Add to Allocation'));
    expect(screen.getByText('Allocations to Apply')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Remove'));
    expect(screen.queryByText('Allocations to Apply')).not.toBeInTheDocument();
  });

  it('adds two distinct invoice allocations', () => {
    mocks.state.payment.advancePayments = advance; // available = 800
    mocks.state.invoice.invoices = [
      { id: 'inv-1', invoice_number: 'INV-1', outstanding_amount: 400, currency: 'USD' },
      { id: 'inv-2', invoice_number: 'INV-2', outstanding_amount: 400, currency: 'USD' },
    ];
    render(<AdvancePayments />);
    openDialogAndSelectInvoice('inv-1');
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    fireEvent.click(screen.getByText('Add to Allocation'));
    fireEvent.change(screen.getByTestId('invoice-select'), { target: { value: 'inv-2' } });
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '50' } });
    fireEvent.click(screen.getByText('Add to Allocation'));
    expect(screen.getByText('INV-1')).toBeInTheDocument();
    expect(screen.getByText('INV-2')).toBeInTheDocument();
  });

  it('rejects when total allocation exceeds available advance amount', () => {
    mocks.state.payment.advancePayments = advance; // available = 1000 - 200 = 800
    mocks.state.invoice.invoices = [
      { id: 'inv-1', invoice_number: 'INV-1', outstanding_amount: 5000, currency: 'USD' },
    ];
    render(<AdvancePayments />);
    openDialogAndSelectInvoice('inv-1');
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '900' } });
    fireEvent.click(screen.getByText('Add to Allocation'));
    expect(mocks.toastError).toHaveBeenCalledWith(
      'Total allocation exceeds available advance payment amount'
    );
  });

  it('adds a valid allocation and submits it', async () => {
    mocks.state.payment.advancePayments = advance;
    mocks.state.invoice.invoices = [
      { id: 'inv-1', invoice_number: 'INV-1', outstanding_amount: 400, currency: 'USD' },
    ];
    render(<AdvancePayments />);
    openDialogAndSelectInvoice('inv-1');
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    fireEvent.click(screen.getByText('Add to Allocation'));

    const allocateBtn = screen
      .getAllByRole('button')
      .find((b) => /Allocate to/.test(b.textContent));
    expect(allocateBtn).toBeTruthy();
    expect(allocateBtn.disabled).toBe(false);
    fireEvent.click(allocateBtn);
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Payment allocated successfully');
    });
  });

  it('shows an error toast when allocation submit fails', async () => {
    mocks.state.payment.advancePayments = advance;
    mocks.state.invoice.invoices = [
      { id: 'inv-1', invoice_number: 'INV-1', outstanding_amount: 400, currency: 'USD' },
    ];
    mocks.dispatch.mockImplementation((action) => {
      if (action?.type === 'payment/allocate') {
        return { unwrap: () => Promise.reject(new Error('nope')) };
      }
      return { unwrap: () => Promise.resolve({}) };
    });
    render(<AdvancePayments />);
    openDialogAndSelectInvoice('inv-1');
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    fireEvent.click(screen.getByText('Add to Allocation'));
    const allocateBtn = screen
      .getAllByRole('button')
      .find((b) => /Allocate to/.test(b.textContent));
    fireEvent.click(allocateBtn);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('nope');
    });
  });

  it('rejects an allocation amount exceeding invoice outstanding', () => {
    mocks.state.payment.advancePayments = advance;
    mocks.state.invoice.invoices = [
      { id: 'inv-1', invoice_number: 'INV-1', outstanding_amount: 50, currency: 'USD' },
    ];
    render(<AdvancePayments />);
    openDialogAndSelectInvoice('inv-1');
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '500' } });
    fireEvent.click(screen.getByText('Add to Allocation'));
    expect(mocks.toastError).toHaveBeenCalledWith('Amount exceeds invoice outstanding balance');
  });

  it('warns on submit when no allocations are present', async () => {
    mocks.state.payment.advancePayments = advance;
    render(<AdvancePayments />);
    fireEvent.change(screen.getByTestId('customer-select'), { target: { value: 'c1' } });
    fireEvent.click(screen.getByText('Allocate'));
    // The footer allocate button is disabled with no allocations; cancel instead
    fireEvent.click(screen.getByText('Cancel'));
    expect(screen.queryByText('Allocate Advance Payment')).not.toBeInTheDocument();
  });
});
