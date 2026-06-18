import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import InvoiceDetail from '../InvoiceDetail';

// ---------------------------------------------------------------------------
// Shared mock state / spies
// ---------------------------------------------------------------------------
const mockNavigate = vi.fn();
const mockDispatch = vi.fn();

let mockState;
let mockRouteParams;
let mockAuthUser;
let mockIsArAdmin;

// Controls the resolved/rejected value of dispatched thunks (unwrap()).
let unwrapImpl;

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => options?.defaultValue || key,
  }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useParams: () => mockRouteParams,
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector) => selector(mockState),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mockAuthUser,
  isArAdmin: () => mockIsArAdmin,
}));

vi.mock('@/lib/getErrorMessage', () => ({
  getErrorMessage: (err, fallback) => (err && typeof err === 'object' && err.message) || fallback,
}));

// Tag thunk action-creators so the dispatch mock can route / assert them.
vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoice: vi.fn((id) => ({ type: 'invoice/fetch', payload: id })),
  lockInvoice: vi.fn((payload) => ({ type: 'invoice/lock', payload })),
  unlockInvoice: vi.fn((payload) => ({ type: 'invoice/unlock', payload })),
}));
vi.mock('@/redux/slices/paymentSlice', () => ({
  fetchPayments: vi.fn((payload) => ({ type: 'payment/fetch', payload })),
}));
vi.mock('@/redux/slices/creditNoteSlice', () => ({
  fetchCreditNotesByInvoice: vi.fn((id) => ({ type: 'creditNote/fetch', payload: id })),
  deleteCreditNote: vi.fn((id) => ({ type: 'creditNote/delete', payload: id })),
}));
vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));
vi.mock('@/redux/slices/projectSlice', () => ({
  fetchAllProjects: vi.fn(() => ({ type: 'project/fetchAll' })),
}));

// Deterministic formatters used by CurrencyDisplay / DateDisplay. Keep the rest
// of the real module (other components import getStatusColor etc.).
vi.mock('@/services/invoiceApiService', async () => {
  const actual = await vi.importActual('@/services/invoiceApiService');
  return {
    ...actual,
    formatCurrency: (amount, currency = 'INR') => `${currency} ${Number(amount ?? 0).toFixed(2)}`,
    formatDate: (date) => (date ? `DATE(${date})` : '-'),
  };
});

// Stub the heavy child dialogs; expose their callbacks via buttons.
vi.mock('@/components/invoice/PaymentRecordDialog', () => ({
  PaymentRecordDialog: ({ open, onOpenChange, onSuccess, initialPayment }) => (
    <div data-testid="payment-dialog" data-open={String(open)}>
      <span data-testid="payment-dialog-initial">{initialPayment?.id ?? 'none'}</span>
      <button type="button" onClick={() => onOpenChange?.(false)}>
        close-payment-dialog
      </button>
      <button type="button" onClick={() => onSuccess?.()}>
        trigger-payment-success
      </button>
    </div>
  ),
}));

vi.mock('@/components/invoice/CreditNoteCreateDialog', () => ({
  CreditNoteCreateDialog: ({ open, onOpenChange, initialCreditNote, currentOutstanding }) => (
    <div
      data-testid="credit-note-dialog"
      data-open={String(open)}
      data-outstanding={String(currentOutstanding)}
    >
      <span data-testid="credit-note-dialog-initial">{initialCreditNote?.id ?? 'none'}</span>
      <button type="button" onClick={() => onOpenChange?.(false)}>
        close-credit-note-dialog
      </button>
    </div>
  ),
}));

// ---------------------------------------------------------------------------
// Helpers / fixtures
// ---------------------------------------------------------------------------
const baseInvoice = {
  id: 'inv-1',
  invoice_number: 'INV-001',
  status: 'pending',
  customer_id: 'cust-1',
  project_id: 'proj-1',
  currency: 'INR',
  invoice_date: '2026-01-01',
  due_date: '2026-02-01',
  credit_period_days: 30,
  gross_revenue: 1000,
  gst_amount: 180,
  total_amount: 1180,
  is_locked: false,
};

const makeState = (overrides = {}) => ({
  invoice: { currentInvoice: overrides.invoice ?? baseInvoice },
  payment: { payments: overrides.payments ?? [] },
  creditNote: {
    creditNotes: overrides.creditNotes ?? [],
    loading: overrides.creditNotesLoading ?? false,
  },
  customer: { allCustomers: overrides.allCustomers ?? [] },
  project: { allProjects: overrides.allProjects ?? [] },
});

const setup = (overrides = {}) => {
  mockState = makeState(overrides);
  return render(<InvoiceDetail />);
};

// Radix Tabs activate on pointer interaction; userEvent reliably switches the
// controlled tab. Returns once the target tab is selected.
const switchTab = async (name) => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('tab', { name }));
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRouteParams = { invoiceId: 'inv-1' };
  mockAuthUser = { id: 'u1', groups: ['ar_admin'] };
  mockIsArAdmin = true;
  unwrapImpl = () => Promise.resolve({});
  // dispatch returns an object exposing unwrap() for thunk chains.
  mockDispatch.mockImplementation(() => ({ unwrap: () => unwrapImpl() }));
});

afterEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('InvoiceDetail - guard / loading states', () => {
  it('returns null and redirects when route id is invalid', () => {
    mockRouteParams = { invoiceId: 'undefined' };
    const { container } = setup();
    expect(container.firstChild).toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/list', { replace: true });
  });

  it('renders skeleton when the loaded invoice does not match the route id', () => {
    setup({ invoice: { id: 'other-id', invoice_number: 'X' } });
    // Skeletons render (no header title) while invoice data is mismatched.
    expect(screen.queryByText('detail.title')).toBeNull();
    expect(mockDispatch).toHaveBeenCalled();
  });
});

describe('InvoiceDetail - main render & data fetching', () => {
  it('dispatches initial data fetches on mount', () => {
    setup();
    const types = mockDispatch.mock.calls.map((c) => c[0]?.type);
    expect(types).toContain('invoice/fetch');
    expect(types).toContain('payment/fetch');
    expect(types).toContain('creditNote/fetch');
    expect(types).toContain('customer/fetchAll');
    expect(types).toContain('project/fetchAll');
  });

  it('does not refetch customers/projects when already loaded', () => {
    setup({
      allCustomers: [{ id: 'cust-1', name: 'Acme' }],
      allProjects: [{ id: 'proj-1', name: 'Apollo' }],
    });
    const types = mockDispatch.mock.calls.map((c) => c[0]?.type);
    expect(types).not.toContain('customer/fetchAll');
    expect(types).not.toContain('project/fetchAll');
  });

  it('renders header with resolved customer & project names', () => {
    setup({
      allCustomers: [{ id: 'cust-1', name: 'Acme Corp' }],
      allProjects: [{ id: 'proj-1', name: 'Apollo' }],
    });
    expect(screen.getByRole('heading', { name: 'detail.title', level: 1 })).toBeInTheDocument();
    expect(screen.getAllByText(/Acme Corp/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Apollo/).length).toBeGreaterThan(0);
  });

  it('falls back to Unknown when customer/project cannot be resolved', () => {
    setup({ allCustomers: [], allProjects: [] });
    expect(screen.getAllByText(/invoice-common:common.unknown/).length).toBeGreaterThan(0);
  });

  it('navigates back to list when back button clicked', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /detail.backToList/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/list');
  });
});

describe('InvoiceDetail - AR admin action buttons', () => {
  it('shows edit & lock buttons for AR admin with no payments/credit notes and editable invoice', () => {
    setup();
    expect(screen.getByRole('button', { name: /detail.editButton/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'detail.lock.button' })).toBeInTheDocument();
  });

  it('navigates to edit page when edit button clicked', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /detail.editButton/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-1/edit');
  });

  it('shows unlock button when invoice is locked', () => {
    setup({ invoice: { ...baseInvoice, is_locked: true } });
    expect(screen.getByRole('button', { name: 'detail.unlock.button' })).toBeInTheDocument();
    // Locked invoice cannot be edited so edit button is absent.
    expect(screen.queryByRole('button', { name: /detail.editButton/ })).toBeNull();
  });

  it('hides admin action buttons for non-admin users', () => {
    mockIsArAdmin = false;
    setup();
    expect(screen.queryByRole('button', { name: /detail.editButton/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'detail.lock.button' })).toBeNull();
  });

  it('hides edit/lock buttons when there are existing payments', () => {
    setup({
      payments: [{ id: 'pay-1', invoice_id: 'inv-1', payment_amount: 100, payment_method: 'wire' }],
    });
    expect(screen.queryByRole('button', { name: /detail.editButton/ })).toBeNull();
  });

  it('shows credit note & record payment action buttons when outstanding exists', () => {
    setup();
    expect(
      screen.getByRole('button', { name: /detail.creditNotes.createButton/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /detail.payments.recordButton/ })
    ).toBeInTheDocument();
  });

  it('hides credit note / payment actions when invoice is voided', () => {
    setup({ invoice: { ...baseInvoice, status: 'void', outstanding_amount: 0 } });
    expect(screen.queryByRole('button', { name: /detail.creditNotes.createButton/ })).toBeNull();
  });
});

describe('InvoiceDetail - lock / unlock dialog flow', () => {
  it('opens the lock dialog and submits a lock reason successfully', async () => {
    const { toast } = await import('sonner');
    const { lockInvoice, fetchInvoice } = await import('@/redux/slices/invoiceSlice');
    setup();

    fireEvent.click(screen.getByRole('button', { name: 'detail.lock.button' }));

    const reason = await screen.findByPlaceholderText('detail.lock.reasonPlaceholder');
    fireEvent.change(reason, { target: { value: 'Audit hold' } });

    const submitButton = screen.getByRole('button', { name: /detail.lock.confirm/ });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(lockInvoice).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'inv-1',
          data: expect.objectContaining({ lock_reason: 'Audit hold' }),
        })
      );
    });
    expect(toast.success).toHaveBeenCalledWith('detail.lock.success');
    // After success it refetches the invoice.
    expect(fetchInvoice).toHaveBeenCalled();
  });

  it('shows error toast when lock submission fails', async () => {
    const { toast } = await import('sonner');
    unwrapImpl = () => Promise.reject({ message: 'boom' });
    setup();

    fireEvent.click(screen.getByRole('button', { name: 'detail.lock.button' }));
    const reason = await screen.findByPlaceholderText('detail.lock.reasonPlaceholder');
    fireEvent.change(reason, { target: { value: 'Bad reason' } });
    fireEvent.click(screen.getByRole('button', { name: /detail.lock.confirm/ }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('boom');
    });
  });

  it('submits an unlock request for a locked invoice', async () => {
    const { unlockInvoice } = await import('@/redux/slices/invoiceSlice');
    setup({ invoice: { ...baseInvoice, is_locked: true } });

    fireEvent.click(screen.getByRole('button', { name: 'detail.unlock.button' }));
    const reason = await screen.findByPlaceholderText('detail.unlock.reasonPlaceholder');
    fireEvent.change(reason, { target: { value: 'Resume billing' } });
    fireEvent.click(screen.getByRole('button', { name: /detail.unlock.confirm/ }));

    await waitFor(() => {
      expect(unlockInvoice).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'inv-1',
          data: expect.objectContaining({ unlock_reason: 'Resume billing' }),
        })
      );
    });
  });

  it('closes the lock dialog via cancel button and resets state', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'detail.lock.button' }));
    const reason = await screen.findByPlaceholderText('detail.lock.reasonPlaceholder');
    fireEvent.change(reason, { target: { value: 'temp' } });
    fireEvent.click(screen.getByRole('button', { name: /detail.lock.cancel/ }));
    await waitFor(() => {
      expect(screen.queryByPlaceholderText('detail.lock.reasonPlaceholder')).toBeNull();
    });
  });
});

describe('InvoiceDetail - tabs and financial display', () => {
  it('renders financial details and GST line when GST present', () => {
    setup();
    expect(screen.getByText('Financial Details')).toBeInTheDocument();
    // GST percent derived: 180/1000 = 18%.
    expect(screen.getByText(/GST \(18%\)/)).toBeInTheDocument();
  });

  it('switches to payments tab and shows empty state', async () => {
    setup();
    await switchTab(/detail.tabs.payments/);
    expect(await screen.findByText('No payments recorded yet')).toBeInTheDocument();
  });

  it('renders payment rows including a reversal row in payments tab', async () => {
    setup({
      payments: [
        {
          id: 'pay-1',
          invoice_id: 'inv-1',
          payment_amount: 500,
          payment_method: 'wire',
          payment_date: '2026-01-15',
          reference_number: 'REF-1',
          recorded_by: 'alice',
          notes: 'first payment',
          is_reversal: false,
        },
        {
          id: 'pay-2',
          invoice_id: 'inv-1',
          payment_amount: 100,
          payment_method: 'cash',
          is_reversal: true,
        },
      ],
    });
    await switchTab(/detail.tabs.payments/);
    expect(await screen.findByText('REF-1')).toBeInTheDocument();
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.getByText('first payment')).toBeInTheDocument();
    expect(screen.getByText('(Reversed)')).toBeInTheDocument();
    // Net received = 500 - 100 = 400.
    expect(screen.getAllByText('INR 400.00').length).toBeGreaterThan(0);
  });

  it('opens edit payment dialog when pencil clicked on a non-reversal payment', async () => {
    setup({
      payments: [
        {
          id: 'pay-1',
          invoice_id: 'inv-1',
          payment_amount: 500,
          payment_method: 'wire',
          is_reversal: false,
        },
      ],
    });
    await switchTab(/detail.tabs.payments/);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit payment' }));
    expect(screen.getByTestId('payment-dialog-initial')).toHaveTextContent('pay-1');
    expect(screen.getByTestId('payment-dialog')).toHaveAttribute('data-open', 'true');
  });

  it('merges embedded invoice payments via allocations', async () => {
    setup({
      invoice: {
        ...baseInvoice,
        payments: [
          { id: 'emb-1', payment_amount: 250, payment_method: 'card', is_reversal: false },
        ],
      },
      payments: [
        {
          id: 'fetch-1',
          allocations: [{ invoice_id: 'inv-1' }],
          payment_amount: 50,
          payment_method: 'wire',
          is_reversal: false,
        },
      ],
    });
    await switchTab(/detail.tabs.payments/);
    // Both payment rows present.
    expect(await screen.findByText('card')).toBeInTheDocument();
    expect(screen.getByText('wire')).toBeInTheDocument();
  });

  it('switches to credit notes tab showing empty state', async () => {
    setup();
    await switchTab(/detail.tabs.creditNotes/);
    expect(await screen.findByText('No credit notes created yet')).toBeInTheDocument();
  });

  it('shows credit notes loading skeleton', async () => {
    setup({ creditNotesLoading: true });
    await switchTab(/detail.tabs.creditNotes/);
    await waitFor(() => expect(screen.queryByText('No credit notes created yet')).toBeNull());
  });

  it('renders credit note rows and shows credit note impact in financials', async () => {
    setup({
      creditNotes: [
        {
          id: 'cn-1',
          credit_note_number: 'CN-001',
          credit_date: '2026-01-20',
          amount: 200,
          credit_type: 'partial',
          reason: 'discount',
          status: 'approved',
        },
        {
          id: 'cn-2',
          credit_note_number: 'CN-002',
          amount: 9999,
          status: 'cancelled',
          reason: 'mistake',
        },
      ],
    });
    // Credit Note Impact section appears in overview.
    expect(screen.getByText('Credit Note Impact')).toBeInTheDocument();
    await switchTab(/detail.tabs.creditNotes/);
    expect(await screen.findByText('CN-001')).toBeInTheDocument();
    expect(screen.getByText('discount')).toBeInTheDocument();
    // Status badges: approved + cancelled.
    expect(screen.getByText('approved')).toBeInTheDocument();
    expect(screen.getByText('cancelled')).toBeInTheDocument();
  });

  it('opens edit credit note dialog for a non-cancelled note', async () => {
    setup({
      creditNotes: [
        {
          id: 'cn-1',
          credit_note_number: 'CN-001',
          amount: 200,
          status: 'draft',
        },
      ],
    });
    await switchTab(/detail.tabs.creditNotes/);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit credit note' }));
    expect(screen.getByTestId('credit-note-dialog-initial')).toHaveTextContent('cn-1');
  });

  it('shows Fully Paid badge when status is paid', () => {
    setup({ invoice: { ...baseInvoice, status: 'paid', outstanding_amount: 0 } });
    expect(screen.getByText('Fully Paid')).toBeInTheDocument();
  });
});

describe('InvoiceDetail - dialog open/close callbacks', () => {
  it('opens credit note create dialog and closes it', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /detail.creditNotes.createButton/ }));
    const dialog = screen.getByTestId('credit-note-dialog');
    expect(dialog).toHaveAttribute('data-open', 'true');
    fireEvent.click(screen.getByText('close-credit-note-dialog'));
    expect(screen.getByTestId('credit-note-dialog')).toHaveAttribute('data-open', 'false');
  });

  it('opens payment dialog, triggers success refetch, and closes it', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /detail.payments.recordButton/ }));
    expect(screen.getByTestId('payment-dialog')).toHaveAttribute('data-open', 'true');

    mockDispatch.mockClear();
    fireEvent.click(screen.getByText('trigger-payment-success'));
    const types = mockDispatch.mock.calls.map((c) => c[0]?.type);
    expect(types).toContain('invoice/fetch');
    expect(types).toContain('payment/fetch');

    fireEvent.click(screen.getByText('close-payment-dialog'));
    expect(screen.getByTestId('payment-dialog')).toHaveAttribute('data-open', 'false');
  });
});

describe('InvoiceDetail - empty-state action buttons', () => {
  it('opens payment dialog from the "Record First Payment" empty-state button', async () => {
    setup();
    await switchTab(/detail.tabs.payments/);
    fireEvent.click(await screen.findByRole('button', { name: /Record First Payment/ }));
    expect(screen.getByTestId('payment-dialog')).toHaveAttribute('data-open', 'true');
  });

  it('opens credit note dialog from the "Create First Credit Note" empty-state button', async () => {
    setup();
    await switchTab(/detail.tabs.creditNotes/);
    fireEvent.click(await screen.findByRole('button', { name: /Create First Credit Note/ }));
    expect(screen.getByTestId('credit-note-dialog')).toHaveAttribute('data-open', 'true');
  });

  it('opens credit note dialog from the credit-notes header "Create Credit Note" button', async () => {
    setup({
      // Backend-supplied outstanding keeps canCreateCreditNote true.
      invoice: { ...baseInvoice, outstanding_amount: 500 },
      creditNotes: [{ id: 'cn-1', credit_note_number: 'CN-1', amount: 100, status: 'draft' }],
    });
    await switchTab(/detail.tabs.creditNotes/);
    const createBtn = await screen.findByRole('button', { name: /Create Credit Note/ });
    fireEvent.click(createBtn);
    expect(screen.getByTestId('credit-note-dialog')).toHaveAttribute('data-open', 'true');
  });

  it('opens payment dialog from the payments header "Record Payment" button', async () => {
    setup({
      payments: [
        {
          id: 'p1',
          invoice_id: 'inv-1',
          payment_amount: 10,
          payment_method: 'wire',
          is_reversal: false,
        },
      ],
    });
    await switchTab(/detail.tabs.payments/);
    fireEvent.click(await screen.findByRole('button', { name: /^Record Payment$/ }));
    expect(screen.getByTestId('payment-dialog')).toHaveAttribute('data-open', 'true');
  });

  it('applies default status class for an unknown credit note status', async () => {
    setup({
      creditNotes: [
        {
          id: 'cn-x',
          credit_note_number: 'CN-X',
          amount: 50,
          status: 'pending_review',
        },
      ],
    });
    await switchTab(/detail.tabs.creditNotes/);
    const badge = await screen.findByText('pending_review');
    // Default branch returns slate styling.
    expect(badge.className).toMatch(/bg-slate-100/);
  });

  it('renders credit note defaults (type/status/number/reason fallbacks)', async () => {
    setup({
      creditNotes: [
        {
          id: 'cn-y',
          amount: 75,
          // no credit_note_number, credit_type, reason, status -> fallbacks render
        },
      ],
    });
    await switchTab(/detail.tabs.creditNotes/);
    expect(await screen.findByText('partial')).toBeInTheDocument();
    expect(screen.getByText('draft')).toBeInTheDocument();
  });
});
