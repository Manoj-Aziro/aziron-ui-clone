import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ---- Hoisted shared mock state ----
const mockState = vi.hoisted(() => ({
  dispatch: vi.fn(),
  isArAdmin: vi.fn(),
  authUser: { id: 'u1' },
  unwrapResult: undefined, // optional override per-thunk
}));

// ---- Mocks for heavy / external deps ----
vi.mock('react-redux', () => ({
  useDispatch: () => mockState.dispatch,
}));

// Thunk action creators -> return identifiable plain objects.
vi.mock('@/redux/slices/paymentSlice', () => ({
  recordPayment: vi.fn((payload) => ({ type: 'payment/record', payload })),
  updatePayment: vi.fn((arg) => ({ type: 'payment/update', payload: arg })),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoice: vi.fn((id) => ({ type: 'invoice/fetch', payload: id })),
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mockState.authUser,
  isArAdmin: (...args) => mockState.isArAdmin(...args),
}));

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, opts) => opts?.defaultValue || key }),
}));

vi.mock('lucide-react', () => ({
  DollarSign: (props) => <svg data-testid="icon-dollar" {...props} />,
  Calendar: (props) => <svg data-testid="icon-calendar" {...props} />,
  AlertCircle: (props) => <svg data-testid="icon-alert" {...props} />,
  X: (props) => <svg data-testid="icon-x" {...props} />,
  ChevronDown: (props) => <svg data-testid="icon-chevron" {...props} />,
  Check: (props) => <svg data-testid="icon-check" {...props} />,
}));

// Render CurrencyDisplay deterministically so we can assert numbers.
vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount, currency }) => (
    <span data-testid="currency">
      {currency}:{String(amount)}
    </span>
  ),
}));
// Also handle relative import './CurrencyDisplay' used by the source.
vi.mock('../CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount, currency }) => (
    <span data-testid="currency">
      {currency}:{String(amount)}
    </span>
  ),
}));

import { PaymentRecordDialog } from '@/components/invoice/PaymentRecordDialog';
import { recordPayment, updatePayment } from '@/redux/slices/paymentSlice';
import { fetchInvoice } from '@/redux/slices/invoiceSlice';

// Default invoice fixture
const baseInvoice = {
  id: 'inv-1',
  customer_id: 'cust-1',
  invoice_number: 'INV-001',
  invoice_date: '2026-01-01',
  outstanding_amount: 1000,
  currency: 'USD',
};

// dispatch returns an object whose .unwrap() resolves; the object itself is
// also awaitable (no .then -> resolves to itself) for the fetchInvoice call.
function makeDispatchResolved() {
  return vi.fn(() => ({ unwrap: () => Promise.resolve({ ok: true }) }));
}
function makeDispatchRejected(err) {
  return vi.fn(() => ({ unwrap: () => Promise.reject(err) }));
}

function renderDialog(props = {}) {
  return render(
    <PaymentRecordDialog
      invoice={baseInvoice}
      open
      onOpenChange={props.onOpenChange || vi.fn()}
      onSuccess={props.onSuccess}
      initialPayment={props.initialPayment ?? null}
      {...props.overrides}
    />
  );
}

beforeEach(() => {
  mockState.isArAdmin.mockReturnValue(true);
  mockState.authUser = { id: 'u1' };
  mockState.dispatch = makeDispatchResolved();
  toastMock.success.mockClear();
  toastMock.error.mockClear();
});

describe('PaymentRecordDialog - rendering', () => {
  it('returns null and renders nothing when invoice is missing', () => {
    const { container } = render(
      <PaymentRecordDialog invoice={null} open onOpenChange={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders create-mode dialog with title and invoice number', () => {
    renderDialog();
    // "Record Payment" appears as both the dialog title and the submit button.
    expect(screen.getAllByText('Record Payment').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('INV-001')).toBeInTheDocument();
    // Create-mode balance label
    expect(screen.getByText('Current Outstanding:')).toBeInTheDocument();
    // Submit button label in create mode
    expect(screen.getByRole('button', { name: 'Record Payment' })).toBeInTheDocument();
  });

  it('renders edit-mode dialog and populates form from initialPayment', () => {
    renderDialog({
      initialPayment: {
        id: 'pay-1',
        payment_date: '2026-02-01T00:00:00Z',
        payment_amount: 200,
        payment_method: 'Check',
        reference_number: 'REF-9',
        remarks: 'note here',
      },
    });
    expect(screen.getByText('Edit Payment')).toBeInTheDocument();
    expect(screen.getByText('Available Balance:')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument();
    // reference number field populated
    expect(screen.getByDisplayValue('REF-9')).toBeInTheDocument();
    expect(screen.getByDisplayValue('note here')).toBeInTheDocument();
    expect(screen.getByDisplayValue('200')).toBeInTheDocument();
  });

  it('edit mode handles initialPayment without payment_date/method/ref/remarks', () => {
    renderDialog({
      initialPayment: {
        id: 'pay-2',
        payment_amount: 50,
      },
    });
    expect(screen.getByText('Edit Payment')).toBeInTheDocument();
    // falls back to default method
    expect(screen.getByText('Wire Transfer')).toBeInTheDocument();
    expect(screen.getByDisplayValue('50')).toBeInTheDocument();
  });
});

describe('PaymentRecordDialog - amount preview & sanitization', () => {
  it('sanitizes amount input (USD western grouping) and shows remaining preview', async () => {
    renderDialog();
    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '1abc234.5' } });
    // non-digits stripped, western grouping -> 1,234.5
    expect(amountInput).toHaveValue('1,234.5');
    // remaining preview alert appears (1000 - 1234.5 < 0)
    await waitFor(() => {
      expect(screen.getByText('Remaining Outstanding:')).toBeInTheDocument();
    });
    expect(screen.getByText('Amount exceeds the outstanding balance')).toBeInTheDocument();
  });

  it('shows fully-settled message when amount equals outstanding', async () => {
    renderDialog();
    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '1000' } });
    await waitFor(() => {
      expect(
        screen.getByText('This payment will fully settle the invoice')
      ).toBeInTheDocument();
    });
  });

  it('uses Indian grouping when currency is INR', async () => {
    render(
      <PaymentRecordDialog
        invoice={{ ...baseInvoice, currency: 'INR', outstanding_amount: 10000000 }}
        open
        onOpenChange={vi.fn()}
      />
    );
    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '1234567' } });
    // Indian grouping: 12,34,567
    expect(amountInput).toHaveValue('12,34,567');
    // <=3 digit INR value short-circuits to lastThreeDigits (no separator).
    fireEvent.change(amountInput, { target: { value: '123' } });
    expect(amountInput).toHaveValue('123');
  });

  it('handles leading-decimal input (".5" -> "0.5") and clears to empty', async () => {
    renderDialog();
    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '.5' } });
    expect(amountInput).toHaveValue('0.5');
    // collapses multiple decimals to one
    fireEvent.change(amountInput, { target: { value: '12.3.4' } });
    expect(amountInput).toHaveValue('12.34');
    // non-numeric only -> empty
    fireEvent.change(amountInput, { target: { value: 'xyz' } });
    expect(amountInput).toHaveValue('');
    // no preview alert when empty
    expect(screen.queryByText('Remaining Outstanding:')).not.toBeInTheDocument();
  });

  it('shows positive remaining (no settle / no exceed messages)', async () => {
    renderDialog();
    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '400' } });
    await waitFor(() => {
      expect(screen.getByText('Remaining Outstanding:')).toBeInTheDocument();
    });
    expect(
      screen.queryByText('This payment will fully settle the invoice')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Amount exceeds the outstanding balance')
    ).not.toBeInTheDocument();
  });

  it('edit-mode remaining label & settle message use available-balance wording', async () => {
    renderDialog({
      initialPayment: { id: 'p', payment_amount: 200, payment_method: 'ACH' },
    });
    // effectiveOutstanding = 1000 + 200 = 1200
    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '1200' } });
    await waitFor(() => {
      expect(screen.getByText('Remaining Available Balance:')).toBeInTheDocument();
    });
    expect(
      screen.getByText('This update will fully use the available balance')
    ).toBeInTheDocument();
  });
});

describe('PaymentRecordDialog - submit (create mode)', () => {
  it('records payment successfully and calls onSuccess + closes dialog', async () => {
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();
    mockState.dispatch = makeDispatchResolved();
    renderDialog({ onOpenChange, onSuccess });

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '500' } });

    await userEvent.click(screen.getByRole('button', { name: 'Record Payment' }));

    await waitFor(() => {
      expect(toastMock.success).toHaveBeenCalledWith('Payment recorded successfully');
    });
    // recordPayment thunk called with correct payload
    expect(recordPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        invoice_id: 'inv-1',
        customer_id: 'cust-1',
        payment_amount: 500,
        payment_method: 'Wire Transfer',
        reference_number: null,
        remarks: null,
      })
    );
    expect(fetchInvoice).toHaveBeenCalledWith('inv-1');
    expect(onSuccess).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('passes reference_number and notes through when provided', async () => {
    mockState.dispatch = makeDispatchResolved();
    renderDialog();

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    fireEvent.change(screen.getByPlaceholderText('e.g. TXN-12345'), {
      target: { value: 'TXN-77' },
    });
    fireEvent.change(
      screen.getByPlaceholderText('Additional notes about this payment...'),
      { target: { value: 'partial payment' } }
    );

    await userEvent.click(screen.getByRole('button', { name: 'Record Payment' }));

    await waitFor(() => {
      expect(recordPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          reference_number: 'TXN-77',
          remarks: 'partial payment',
        })
      );
    });
  });

  it('shows error toast when record dispatch rejects', async () => {
    mockState.dispatch = makeDispatchRejected(new Error('boom'));
    renderDialog();

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    await userEvent.click(screen.getByRole('button', { name: 'Record Payment' }));

    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith('boom');
    });
    expect(toastMock.success).not.toHaveBeenCalled();
  });
});

describe('PaymentRecordDialog - submit (edit mode)', () => {
  it('updates payment successfully with edit payload', async () => {
    const onOpenChange = vi.fn();
    mockState.dispatch = makeDispatchResolved();
    renderDialog({
      onOpenChange,
      initialPayment: {
        id: 'pay-55',
        payment_amount: 300,
        payment_method: 'Cash',
        reference_number: 'R1',
        remarks: 'old',
        payment_date: '2026-03-01T00:00:00Z',
      },
    });

    // change amount to a valid value
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '150' } });

    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(toastMock.success).toHaveBeenCalledWith('Payment updated successfully');
    });
    expect(updatePayment).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'pay-55',
        data: expect.objectContaining({
          payment_amount: 150,
          payment_method: 'Cash',
        }),
      })
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('shows update-failure error toast when update dispatch rejects', async () => {
    mockState.dispatch = makeDispatchRejected('explicit-string-error');
    renderDialog({
      initialPayment: { id: 'pay-9', payment_amount: 100, payment_method: 'ACH' },
    });

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '50' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith('explicit-string-error');
    });
  });
});

describe('PaymentRecordDialog - authorization & cancel', () => {
  it('blocks submit and shows unauthorized toast when user is not AR admin', async () => {
    mockState.isArAdmin.mockReturnValue(false);
    renderDialog();

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    await userEvent.click(screen.getByRole('button', { name: 'Record Payment' }));

    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith('messages.unauthorized');
    });
    expect(recordPayment).not.toHaveBeenCalled();
  });

  it('cancel button invokes onOpenChange(false)', async () => {
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange });
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('PaymentRecordDialog - validation', () => {
  it('rejects amount greater than outstanding (shows validation message, no dispatch)', async () => {
    renderDialog();
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '5000' } });
    await userEvent.click(screen.getByRole('button', { name: 'Record Payment' }));

    await waitFor(() => {
      expect(
        screen.getByText(/Amount cannot exceed available balance/)
      ).toBeInTheDocument();
    });
    expect(recordPayment).not.toHaveBeenCalled();
  });

  it('rejects zero / empty amount', async () => {
    renderDialog();
    // submit with empty amount -> required message
    await userEvent.click(screen.getByRole('button', { name: 'Record Payment' }));
    await waitFor(() => {
      expect(screen.getByText('Payment amount is required')).toBeInTheDocument();
    });
    expect(recordPayment).not.toHaveBeenCalled();
  });

  it('rejects payment date before invoice date', async () => {
    renderDialog();
    const dateInput = document.querySelector('input[type="date"]');
    fireEvent.change(dateInput, { target: { value: '2025-01-01' } });
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    await userEvent.click(screen.getByRole('button', { name: 'Record Payment' }));
    await waitFor(() => {
      expect(
        screen.getByText('Payment date cannot be before invoice date')
      ).toBeInTheDocument();
    });
    expect(recordPayment).not.toHaveBeenCalled();
  });

  it('rejects payment date in the future', async () => {
    renderDialog();
    const dateInput = document.querySelector('input[type="date"]');
    fireEvent.change(dateInput, { target: { value: '2999-01-01' } });
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    await userEvent.click(screen.getByRole('button', { name: 'Record Payment' }));
    await waitFor(() => {
      expect(
        screen.getByText('Payment date cannot be in the future')
      ).toBeInTheDocument();
    });
    expect(recordPayment).not.toHaveBeenCalled();
  });
});
