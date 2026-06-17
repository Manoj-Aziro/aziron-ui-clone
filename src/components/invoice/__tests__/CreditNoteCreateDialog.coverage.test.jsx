import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// --- Mocks for heavy / external dependencies -------------------------------

// lucide icons -> tiny stubs. Keep all real export names (many are pulled in
// transitively via @/constants) but replace the icons used by this component
// with lightweight, assertable stubs.
vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  const stub = (name) => {
    const Icon = (props) => <span data-testid={`icon-${name}`} {...props} />;
    Icon.displayName = name;
    return Icon;
  };
  return {
    ...actual,
    FileMinus: stub('file-minus'),
    Calendar: stub('calendar'),
    FileText: stub('file-text'),
    AlertCircle: stub('alert-circle'),
  };
});

// i18n
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, opts) => opts?.defaultValue || key }),
}));

// toast
const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (...args) => toastSuccess(...args),
    error: (...args) => toastError(...args),
  },
}));

// Auth: control whether user is AR admin per test.
const authState = { user: { id: 'u1' }, isArAdmin: true };
vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => authState.user,
  isArAdmin: () => authState.isArAdmin,
}));

// Redux action creators -> return identifiable plain objects so we can assert
// the payloads dispatched.
const createCreditNote = vi.fn((arg) => ({ type: 'createCreditNote', arg }));
const updateCreditNote = vi.fn((arg) => ({ type: 'updateCreditNote', arg }));
const fetchCreditNotesByInvoice = vi.fn((arg) => ({
  type: 'fetchCreditNotesByInvoice',
  arg,
}));
const fetchInvoice = vi.fn((arg) => ({ type: 'fetchInvoice', arg }));

vi.mock('@/redux/slices/creditNoteSlice', () => ({
  createCreditNote: (...a) => createCreditNote(...a),
  updateCreditNote: (...a) => updateCreditNote(...a),
  fetchCreditNotesByInvoice: (...a) => fetchCreditNotesByInvoice(...a),
}));
vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoice: (...a) => fetchInvoice(...a),
}));

// dispatch: returns a value that has an .unwrap() (used for create/update
// thunks) and is awaitable for the follow-up fetch dispatches.
const dispatchUnwrap = vi.fn();
const dispatch = vi.fn((action) => {
  const result = Promise.resolve(action);
  result.unwrap = () => dispatchUnwrap(action);
  return result;
});
vi.mock('react-redux', () => ({
  useDispatch: () => dispatch,
}));

import { CreditNoteCreateDialog } from '../CreditNoteCreateDialog';

const baseInvoice = {
  id: 'inv-1',
  invoice_number: 'INV-001',
  invoice_date: '2026-01-01',
  currency: 'USD',
  gross_revenue: 1000,
  reimbursement_amount: 0,
  total_amount: 1180, // 18% GST => multiplier 1.18
};

function renderDialog(props = {}) {
  const onOpenChange = props.onOpenChange || vi.fn();
  const onSuccess = props.onSuccess;
  const utils = render(
    <CreditNoteCreateDialog
      invoice={baseInvoice}
      currentOutstanding={1180}
      open
      onOpenChange={onOpenChange}
      onSuccess={onSuccess}
      {...props}
    />
  );
  return { ...utils, onOpenChange, onSuccess };
}

beforeEach(() => {
  authState.user = { id: 'u1' };
  authState.isArAdmin = true;
  dispatchUnwrap.mockResolvedValue({ id: 'cn-1' });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('CreditNoteCreateDialog', () => {
  it('returns null when no invoice is provided', () => {
    const { container } = render(
      <CreditNoteCreateDialog invoice={null} open onOpenChange={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
    expect(screen.queryByText('Create Credit Note')).not.toBeInTheDocument();
  });

  it('skips form reset (early-returns from the effect) when open is false', () => {
    // open=false still mounts the component (invoice is present) but the
    // reset effect should bail out via `if (!open) return;`.
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={1180}
        open={false}
        onOpenChange={vi.fn()}
      />
    );
    // Dialog content is not visible when closed.
    expect(screen.queryByText('INV-001')).not.toBeInTheDocument();
  });

  it('renders create mode with title, invoice number and outstanding balance', () => {
    renderDialog();
    expect(screen.getByRole('heading', { name: /Create Credit Note/ })).toBeInTheDocument();
    expect(screen.getByText('INV-001')).toBeInTheDocument();
    // Create-mode balance label
    expect(screen.getByText('Current Outstanding:')).toBeInTheDocument();
    // Outstanding shown as currency (1180 -> $1,180.00)
    expect(screen.getAllByText(/\$1,180\.00/).length).toBeGreaterThan(0);
  });

  it('renders edit mode with edit title, available balance label and reset values', async () => {
    renderDialog({
      initialCreditNote: {
        id: 'cn-1',
        credit_note_number: 'CN-001',
        credit_date: '2026-02-01T00:00:00Z',
        amount: 100,
        reason: 'Overbilled',
        credit_type: 'partial',
      },
      currentOutstanding: 0,
    });
    expect(screen.getByText('Edit Credit Note')).toBeInTheDocument();
    expect(screen.getByText('Available Balance:')).toBeInTheDocument();
    // Form reset populated the credit note number field.
    await waitFor(() =>
      expect(screen.getByPlaceholderText('CN-US-2026-001')).toHaveValue('CN-001')
    );
    expect(screen.getByDisplayValue('Overbilled')).toBeInTheDocument();
  });

  it('shows the currency symbol from CURRENCY_CONFIG for the amount label', () => {
    renderDialog({ invoice: { ...baseInvoice, currency: 'INR' } });
    // INR symbol present in the amount label
    expect(screen.getByText('₹')).toBeInTheDocument();
  });

  it('falls back to $ symbol for an unknown currency', () => {
    renderDialog({ invoice: { ...baseInvoice, currency: 'XYZ' } });
    expect(screen.getByText('$')).toBeInTheDocument();
  });

  it('shows the amount preview alert (positive remaining) when a valid amount is entered', async () => {
    const user = userEvent.setup();
    renderDialog();
    const amountInput = screen.getByPlaceholderText('0.00');
    await user.type(amountInput, '100');
    // base 100 * 1.18 multiplier = 118 inclusive; remaining = 1180-118 = 1062
    await waitFor(() =>
      expect(screen.getByText('Outstanding after credit note:')).toBeInTheDocument()
    );
    expect(screen.getByText(/\$1,062\.00/)).toBeInTheDocument();
  });

  it('shows the settled (zero remaining) state when the amount uses the full balance', async () => {
    const user = userEvent.setup();
    renderDialog();
    const amountInput = screen.getByPlaceholderText('0.00');
    // maxBaseAmount = 1180 / 1.18 = 1000 base => remaining exactly 0
    await user.type(amountInput, '1000');
    await waitFor(() =>
      expect(
        screen.getByText('This credit note will fully settle the invoice')
      ).toBeInTheDocument()
    );
  });

  it('shows the over-limit (negative remaining) warning when amount exceeds balance', async () => {
    const user = userEvent.setup();
    renderDialog();
    const amountInput = screen.getByPlaceholderText('0.00');
    await user.type(amountInput, '2000');
    await waitFor(() =>
      expect(screen.getByText('Amount exceeds the outstanding balance')).toBeInTheDocument()
    );
  });

  it('shows the edit-mode settled message variant', async () => {
    const user = userEvent.setup();
    renderDialog({
      initialCreditNote: {
        id: 'cn-9',
        credit_note_number: 'CN-009',
        credit_date: '2026-02-01T00:00:00Z',
        amount: 0,
        reason: 'r',
        credit_type: 'partial',
      },
      currentOutstanding: 1180,
    });
    const amountInput = screen.getByPlaceholderText('0.00');
    await user.clear(amountInput);
    await user.type(amountInput, '1000');
    await waitFor(() =>
      expect(
        screen.getByText('This update will fully use the available balance')
      ).toBeInTheDocument()
    );
  });

  it('disables the submit button in create mode when maxBaseAmount <= 0', () => {
    renderDialog({ currentOutstanding: 0 });
    const submit = screen.getByRole('button', { name: 'Create Credit Note' });
    expect(submit).toBeDisabled();
  });

  it('invokes onOpenChange(false) when Cancel is clicked', async () => {
    const user = userEvent.setup();
    const { onOpenChange } = renderDialog();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('validates amount must be > 0 and surfaces the error message', async () => {
    const user = userEvent.setup();
    renderDialog();
    const amountInput = screen.getByPlaceholderText('0.00');
    await user.type(amountInput, '0');
    await waitFor(() =>
      expect(screen.getByText('Amount must be greater than 0')).toBeInTheDocument()
    );
  });

  it('validates amount cannot exceed available balance', async () => {
    const user = userEvent.setup();
    renderDialog();
    const amountInput = screen.getByPlaceholderText('0.00');
    await user.type(amountInput, '5000');
    await waitFor(() =>
      expect(
        screen.getByText(/Amount cannot exceed available balance/)
      ).toBeInTheDocument()
    );
  });

  it('validates credit date cannot be before the invoice date', async () => {
    const user = userEvent.setup();
    renderDialog();
    const dateInput = screen.getByLabelText(/Credit Note Date/i);
    fireEvent.change(dateInput, { target: { value: '2025-01-01' } });
    await user.click(dateInput);
    fireEvent.blur(dateInput);
    await waitFor(() =>
      expect(
        screen.getByText('Credit date cannot be before invoice date')
      ).toBeInTheDocument()
    );
  });

  it('validates credit date cannot be in the future', async () => {
    renderDialog();
    const dateInput = screen.getByLabelText(/Credit Note Date/i);
    fireEvent.change(dateInput, { target: { value: '2999-01-01' } });
    fireEvent.blur(dateInput);
    await waitFor(() =>
      expect(
        screen.getByText('Credit date cannot be in the future')
      ).toBeInTheDocument()
    );
  });

  it('blocks submit and toasts unauthorized when user is not AR admin', async () => {
    authState.isArAdmin = false;
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByPlaceholderText('CN-US-2026-001'), 'CN-100');
    await user.type(screen.getByPlaceholderText('0.00'), '100');
    await user.type(
      screen.getByPlaceholderText('Reason for creating this credit note...'),
      'because'
    );

    await user.click(screen.getByRole('button', { name: 'Create Credit Note' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('messages.unauthorized'));
    expect(createCreditNote).not.toHaveBeenCalled();
  });

  it('submits a create credit note with the correct payload and runs success flow', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    const { onOpenChange } = renderDialog({ onSuccess });

    await user.type(screen.getByPlaceholderText('CN-US-2026-001'), '  CN-200  ');
    await user.type(screen.getByPlaceholderText('0.00'), '100');
    await user.type(
      screen.getByPlaceholderText('Reason for creating this credit note...'),
      '  duplicate billing  '
    );

    await user.click(screen.getByRole('button', { name: 'Create Credit Note' }));

    await waitFor(() => expect(createCreditNote).toHaveBeenCalledTimes(1));
    expect(createCreditNote).toHaveBeenCalledWith({
      invoiceId: 'inv-1',
      data: {
        credit_note_number: 'CN-200',
        credit_date: expect.stringContaining('T00:00:00Z'),
        amount: 100,
        reason: 'duplicate billing',
        credit_type: 'partial',
      },
    });
    expect(toastSuccess).toHaveBeenCalledWith('Credit note created successfully');
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(fetchInvoice).toHaveBeenCalledWith('inv-1');
    expect(fetchCreditNotesByInvoice).toHaveBeenCalledWith('inv-1');
  });

  it('submits an update credit note with the correct payload', async () => {
    const user = userEvent.setup();
    const { onOpenChange } = renderDialog({
      initialCreditNote: {
        id: 'cn-77',
        credit_note_number: 'CN-OLD',
        credit_date: '2026-02-01T00:00:00Z',
        amount: 50,
        reason: 'old reason',
        credit_type: 'full',
      },
      currentOutstanding: 0,
    });

    const numberInput = screen.getByPlaceholderText('CN-US-2026-001');
    await waitFor(() => expect(numberInput).toHaveValue('CN-OLD'));

    await user.clear(numberInput);
    await user.type(numberInput, 'CN-NEW');

    const amountInput = screen.getByPlaceholderText('0.00');
    await user.clear(amountInput);
    await user.type(amountInput, '40');

    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(updateCreditNote).toHaveBeenCalledTimes(1));
    expect(updateCreditNote).toHaveBeenCalledWith({
      id: 'cn-77',
      data: {
        credit_note_number: 'CN-NEW',
        credit_date: expect.any(String),
        amount: 40,
        reason: 'old reason',
        credit_type: 'full',
      },
    });
    expect(toastSuccess).toHaveBeenCalledWith('Credit note updated successfully');
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('toasts the failure message when the create thunk rejects', async () => {
    dispatchUnwrap.mockRejectedValueOnce(new Error('boom'));
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByPlaceholderText('CN-US-2026-001'), 'CN-300');
    await user.type(screen.getByPlaceholderText('0.00'), '100');
    await user.type(
      screen.getByPlaceholderText('Reason for creating this credit note...'),
      'reason'
    );

    await user.click(screen.getByRole('button', { name: 'Create Credit Note' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('boom'));
  });

  it('toasts default update failure message when the update thunk rejects with no message', async () => {
    // null error -> getErrorMessage returns the provided fallback.
    dispatchUnwrap.mockRejectedValueOnce(null);
    const user = userEvent.setup();
    renderDialog({
      initialCreditNote: {
        id: 'cn-88',
        credit_note_number: 'CN-EE',
        credit_date: '2026-02-01T00:00:00Z',
        amount: 50,
        reason: 'r',
        credit_type: 'partial',
      },
      currentOutstanding: 0,
    });

    const amountInput = screen.getByPlaceholderText('0.00');
    await waitFor(() => expect(amountInput).toHaveValue('50'));

    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('Failed to update credit note')
    );
  });

  it('blocks submit and shows required field errors when fields are empty', async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole('button', { name: 'Create Credit Note' }));
    await waitFor(() =>
      expect(screen.getByText('Credit note number is required')).toBeInTheDocument()
    );
    expect(screen.getByText('Reason is required')).toBeInTheDocument();
    expect(createCreditNote).not.toHaveBeenCalled();
  });

  it('derives the GST multiplier from total_invoice_value when total_amount is absent', () => {
    renderDialog({
      invoice: {
        ...baseInvoice,
        total_amount: undefined,
        total_invoice_value: 1100, // multiplier 1.1
      },
      currentOutstanding: 1100,
    });
    // Outstanding shown
    expect(screen.getAllByText(/\$1,100\.00/).length).toBeGreaterThan(0);
  });

  it('falls back to base + gst_amount and multiplier 1.0 when base is zero', () => {
    renderDialog({
      invoice: {
        id: 'inv-2',
        invoice_number: 'INV-002',
        invoice_date: '2026-01-01',
        currency: 'USD',
        gross_revenue: 0,
        reimbursement_amount: 0,
        total_amount: 0,
        gst_amount: 0,
      },
      currentOutstanding: 0,
    });
    // maxBaseAmount <= 0 disables submit
    expect(screen.getByRole('button', { name: 'Create Credit Note' })).toBeDisabled();
  });
});
