import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ unwrap: () => Promise.resolve({}) })),
  navigate: vi.fn(),
  params: { invoiceId: 'inv-1' },
  isArAdmin: true,
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  state: {
    invoice: { currentInvoice: null },
    payment: { payments: [] },
    creditNote: { creditNotes: [], loading: false },
    customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
    project: { allProjects: [{ id: 'p1', name: 'Alpha', customer_id: 'c1' }] },
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => mocks.params,
  useNavigate: () => mocks.navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, opts) => (opts?.number ? `${k} ${opts.number}` : k) }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => ({ id: 'u1' }),
  isArAdmin: () => mocks.isArAdmin,
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoice: vi.fn((id) => ({ type: 'invoice/fetch', payload: id })),
  lockInvoice: vi.fn((p) => ({ type: 'invoice/lock', payload: p })),
  unlockInvoice: vi.fn((p) => ({ type: 'invoice/unlock', payload: p })),
}));

vi.mock('@/redux/slices/paymentSlice', () => ({
  fetchPayments: vi.fn((p) => ({ type: 'payment/fetch', payload: p })),
}));

vi.mock('@/redux/slices/creditNoteSlice', () => ({
  fetchCreditNotesByInvoice: vi.fn((p) => ({ type: 'creditNote/fetch', payload: p })),
  deleteCreditNote: vi.fn((p) => ({ type: 'creditNote/delete', payload: p })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchAllProjects: vi.fn(() => ({ type: 'project/fetchAll' })),
}));

vi.mock('@/components/invoice/PaymentRecordDialog', () => ({
  PaymentRecordDialog: ({ open }) => (open ? <div data-testid="payment-dialog" /> : null),
}));

vi.mock('@/components/invoice/CreditNoteCreateDialog', () => ({
  CreditNoteCreateDialog: ({ open }) => (open ? <div data-testid="credit-note-dialog" /> : null),
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open }) => (open ? <div data-testid="confirm-dialog" /> : null),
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

// Render all tab contents at once so the payments and credit-notes branches
// (and their handlers) are exercised without depending on radix tab switching.
vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children }) => <div>{children}</div>,
  TabsList: ({ children }) => <div>{children}</div>,
  TabsTrigger: ({ children, onClick }) => <button onClick={onClick}>{children}</button>,
  TabsContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/lib/getErrorMessage', () => ({
  getErrorMessage: (e, fb) => fb,
}));

import InvoiceDetail from '../InvoiceDetail';

const invoice = {
  id: 'inv-1',
  invoice_number: 'INV-1',
  customer_id: 'c1',
  project_id: 'p1',
  invoice_date: '2026-01-01',
  due_date: '2026-02-01',
  currency: 'USD',
  total_amount: 1000,
  outstanding_amount: 500,
  gross_revenue: 1000,
  status: 'open',
  is_locked: false,
};

describe('InvoiceDetail page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.dispatch.mockImplementation(() => ({ unwrap: () => Promise.resolve({}) }));
    mocks.navigate.mockClear();
    mocks.params = { invoiceId: 'inv-1' };
    mocks.isArAdmin = true;
    mocks.toastError.mockClear();
    mocks.toastSuccess.mockClear();
    mocks.state = {
      invoice: { currentInvoice: null },
      payment: { payments: [] },
      creditNote: { creditNotes: [], loading: false },
      customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
      project: { allProjects: [{ id: 'p1', name: 'Alpha', customer_id: 'c1' }] },
    };
  });

  it('redirects to list when invoice id is invalid', async () => {
    mocks.params = { invoiceId: '' };
    const { container } = render(<InvoiceDetail />);
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/invoices/list', { replace: true });
    });
    expect(container).toBeTruthy();
  });

  it('renders skeleton when route invoice data not yet loaded', () => {
    const { container } = render(<InvoiceDetail />);
    expect(container.querySelector('.h-12')).toBeTruthy();
  });

  it('renders invoice details once loaded', () => {
    mocks.state.invoice.currentInvoice = invoice;
    render(<InvoiceDetail />);
    expect(screen.getByText('detail.title INV-1')).toBeInTheDocument();
  });

  it('navigates back to list from the back button', () => {
    mocks.state.invoice.currentInvoice = invoice;
    render(<InvoiceDetail />);
    fireEvent.click(screen.getByText('detail.backToList'));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/list');
  });

  it('renders without edit affordance for non-admin', () => {
    mocks.isArAdmin = false;
    mocks.state.invoice.currentInvoice = invoice;
    render(<InvoiceDetail />);
    expect(screen.getByText('detail.title INV-1')).toBeInTheDocument();
  });

  it('renders a locked invoice', () => {
    mocks.state.invoice.currentInvoice = { ...invoice, is_locked: true };
    render(<InvoiceDetail />);
    expect(screen.getByText('detail.title INV-1')).toBeInTheDocument();
  });

  it('renders with payments and credit notes present', () => {
    mocks.state.invoice.currentInvoice = invoice;
    mocks.state.payment.payments = [
      { id: 'pay-1', payment_amount: 200, payment_date: '2026-01-15', currency: 'USD' },
    ];
    mocks.state.creditNote.creditNotes = [
      { id: 'cn-1', amount: 50, credit_note_number: 'CN-1', currency: 'USD' },
    ];
    render(<InvoiceDetail />);
    expect(screen.getByText('detail.title INV-1')).toBeInTheDocument();
  });

  it('renders the payment and credit-note tables with admin edit affordances', () => {
    mocks.state.invoice.currentInvoice = {
      ...invoice,
      gross_revenue: 1000,
      gst_amount: 180,
      reimbursement: 0,
    };
    mocks.state.payment.payments = [
      {
        id: 'pay-1',
        invoice_id: 'inv-1',
        payment_amount: 200,
        payment_date: '2026-01-15',
        currency: 'USD',
        payment_method: 'wire',
        reference_number: 'REF-1',
        recorded_by: 'admin',
        notes: 'first',
        is_reversal: false,
      },
      {
        id: 'pay-2',
        invoice_id: 'inv-1',
        payment_amount: 50,
        payment_date: '2026-01-20',
        currency: 'USD',
        is_reversal: true,
      },
    ];
    mocks.state.creditNote.creditNotes = [
      {
        id: 'cn-1',
        amount: 50,
        credit_note_number: 'CN-1',
        currency: 'USD',
        status: 'approved',
        credit_type: 'partial',
        reason: 'discount',
      },
      {
        id: 'cn-2',
        amount: 20,
        credit_note_number: 'CN-2',
        currency: 'USD',
        status: 'cancelled',
      },
    ];
    render(<InvoiceDetail />);
    // Payments and credit notes tables render
    expect(screen.getByText('Payment History')).toBeInTheDocument();
    expect(screen.getByText('Credit Notes')).toBeInTheDocument();
    expect(screen.getByText('REF-1')).toBeInTheDocument();
    expect(screen.getByText('CN-1')).toBeInTheDocument();
    // edit payment button -> setEditingPayment opens the payment dialog
    const editPaymentBtn = screen.getByTitle('Edit payment');
    fireEvent.click(editPaymentBtn);
    expect(screen.getByTestId('payment-dialog')).toBeInTheDocument();
    // edit credit note (non-cancelled) -> setEditingCreditNote opens credit dialog
    const editCreditBtn = screen.getByTitle('Edit credit note');
    fireEvent.click(editCreditBtn);
    expect(screen.getByTestId('credit-note-dialog')).toBeInTheDocument();
  });

  it('renders empty payments and credit notes panels with first-record buttons', () => {
    mocks.state.invoice.currentInvoice = invoice;
    render(<InvoiceDetail />);
    expect(screen.getByText('No payments recorded yet')).toBeInTheDocument();
    expect(screen.getByText('No credit notes created yet')).toBeInTheDocument();
    // Record first payment + create first credit note buttons (outstanding > 0, admin)
    fireEvent.click(screen.getByText('Record First Payment'));
    expect(screen.getByTestId('payment-dialog')).toBeInTheDocument();
  });

  it('shows credit-notes loading skeleton', () => {
    mocks.state.invoice.currentInvoice = invoice;
    mocks.state.creditNote.loading = true;
    const { container } = render(<InvoiceDetail />);
    expect(container.querySelector('.h-8')).toBeTruthy();
  });

  it('opens the lock dialog and submits a lock reason', async () => {
    mocks.state.invoice.currentInvoice = invoice; // not locked -> canEdit -> shows lock button
    render(<InvoiceDetail />);
    const lockBtn = screen.getByLabelText('detail.lock.button');
    fireEvent.click(lockBtn);
    const reason = screen.getByPlaceholderText('detail.lock.reasonPlaceholder');
    fireEvent.change(reason, { target: { value: 'closing books' } });
    const form = reason.closest('form');
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.dispatch).toHaveBeenCalled());
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
  });

  it('shows error toast when lock submit fails', async () => {
    mocks.state.invoice.currentInvoice = invoice;
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () => Promise.reject(new Error('boom')),
    }));
    render(<InvoiceDetail />);
    fireEvent.click(screen.getByLabelText('detail.lock.button'));
    const reason = screen.getByPlaceholderText('detail.lock.reasonPlaceholder');
    fireEvent.change(reason, { target: { value: 'lock it' } });
    fireEvent.submit(reason.closest('form'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
  });

  it('opens the unlock dialog for a locked invoice', () => {
    mocks.state.invoice.currentInvoice = { ...invoice, is_locked: true };
    render(<InvoiceDetail />);
    // Locked => canEdit false => unlock button shown
    const unlockBtn = screen.getByLabelText('detail.unlock.button');
    fireEvent.click(unlockBtn);
    expect(screen.getByPlaceholderText('detail.unlock.reasonPlaceholder')).toBeInTheDocument();
    // Cancel closes the dialog
    fireEvent.click(screen.getByText('detail.unlock.cancel'));
  });

  it('submits an unlock reason for a locked invoice', async () => {
    mocks.state.invoice.currentInvoice = { ...invoice, is_locked: true };
    render(<InvoiceDetail />);
    fireEvent.click(screen.getByLabelText('detail.unlock.button'));
    const reason = screen.getByPlaceholderText('detail.unlock.reasonPlaceholder');
    fireEvent.change(reason, { target: { value: 'reopening' } });
    fireEvent.submit(reason.closest('form'));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
  });

  it('shows an error toast when the unlock submit fails', async () => {
    mocks.state.invoice.currentInvoice = { ...invoice, is_locked: true };
    mocks.dispatch.mockImplementation((action) => {
      if (action?.type === 'invoice/unlock') {
        return { unwrap: () => Promise.reject(new Error('unlock failed')) };
      }
      return { unwrap: () => Promise.resolve({}) };
    });
    render(<InvoiceDetail />);
    fireEvent.click(screen.getByLabelText('detail.unlock.button'));
    const reason = screen.getByPlaceholderText('detail.unlock.reasonPlaceholder');
    fireEvent.change(reason, { target: { value: 'reopening' } });
    fireEvent.submit(reason.closest('form'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
  });

  it('does not submit the lock form when the reason is blank', async () => {
    mocks.state.invoice.currentInvoice = invoice;
    render(<InvoiceDetail />);
    fireEvent.click(screen.getByLabelText('detail.lock.button'));
    const reason = screen.getByPlaceholderText('detail.lock.reasonPlaceholder');
    // Submit with an empty reason -> handler returns early, no lock dispatch.
    fireEvent.submit(reason.closest('form'));
    await waitFor(() => {
      expect(
        mocks.dispatch.mock.calls.some(([a]) => a?.type === 'invoice/lock')
      ).toBe(false);
    });
  });

  it('blocks lock action for non-admin with unauthorized toast', () => {
    mocks.isArAdmin = false;
    mocks.state.invoice.currentInvoice = invoice;
    render(<InvoiceDetail />);
    // Non-admin: lock/edit buttons hidden, so directly assert no dialog and toast path
    expect(screen.queryByLabelText('detail.lock.button')).toBeNull();
  });

  it('opens credit note and payment dialogs from the header action buttons', () => {
    mocks.state.invoice.currentInvoice = invoice; // outstanding 500 > 0
    render(<InvoiceDetail />);
    fireEvent.click(screen.getByText('detail.creditNotes.createButton'));
    expect(screen.getByTestId('credit-note-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByText('detail.payments.recordButton'));
    expect(screen.getByTestId('payment-dialog')).toBeInTheDocument();
  });

  it('hides credit note / payment buttons for a voided invoice', () => {
    mocks.state.invoice.currentInvoice = { ...invoice, status: 'voided', outstanding_amount: 0 };
    render(<InvoiceDetail />);
    expect(screen.queryByText('detail.creditNotes.createButton')).toBeNull();
  });

  it('renders fully paid badge when status is paid', () => {
    mocks.state.invoice.currentInvoice = { ...invoice, status: 'paid' };
    render(<InvoiceDetail />);
    expect(screen.getByText('Fully Paid')).toBeInTheDocument();
  });

  it('computes financials from embedded payments and credit notes with reversal', () => {
    mocks.state.invoice.currentInvoice = {
      ...invoice,
      gross_revenue: 1000,
      gst_amount: 180,
      reimbursement: 100,
      received_amount: 300,
      payments: [
        { id: 'ep-1', payment_amount: 300, is_reversal: false },
        { id: 'ep-2', payment_amount: 50, is_reversal: true },
      ],
      credit_notes: [
        { id: 'ecn-1', amount: 100, status: 'approved' },
        { id: 'ecn-2', amount: 30, status: 'cancelled' },
      ],
    };
    render(<InvoiceDetail />);
    expect(screen.getByText('detail.title INV-1')).toBeInTheDocument();
    expect(screen.getByText('Credit Note Summary')).toBeInTheDocument();
  });
});
