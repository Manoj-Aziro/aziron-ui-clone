import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  authUser: { roles: ['ar_admin'] },
  isArAdmin: vi.fn(() => true),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mocks.authUser,
  isArAdmin: (...a) => mocks.isArAdmin(...a),
}));

vi.mock('@/redux/slices/paymentSlice', () => ({
  recordPayment: vi.fn((p) => ({ type: 'recordPayment', payload: p })),
  updatePayment: vi.fn((p) => ({ type: 'updatePayment', payload: p })),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoice: vi.fn((id) => ({ type: 'fetchInvoice', payload: id })),
}));

import { PaymentRecordDialog } from '../PaymentRecordDialog';

const baseInvoice = {
  id: 'inv-1',
  invoice_number: 'INV-001',
  customer_id: 'cust-1',
  currency: 'USD',
  invoice_date: '2026-01-01',
  outstanding_amount: 1000,
};

describe('PaymentRecordDialog', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset();
    mocks.dispatch.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    mocks.authUser = { roles: ['ar_admin'] };
    mocks.isArAdmin.mockReturnValue(true);
  });

  it('returns null when no invoice is provided', () => {
    const { container } = render(
      <PaymentRecordDialog invoice={null} open onOpenChange={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the record payment dialog in create mode', () => {
    render(<PaymentRecordDialog invoice={baseInvoice} open onOpenChange={vi.fn()} />);
    expect(screen.getAllByText('Record Payment').length).toBeGreaterThan(0);
    expect(screen.getByText('INV-001')).toBeInTheDocument();
    expect(screen.getByText('Current Outstanding:')).toBeInTheDocument();
  });

  it('renders edit mode labels when an initialPayment is supplied', () => {
    render(
      <PaymentRecordDialog
        invoice={baseInvoice}
        open
        onOpenChange={vi.fn()}
        initialPayment={{
          id: 'pay-1',
          payment_date: '2026-02-01T00:00:00Z',
          payment_amount: 200,
          payment_method: 'Check',
          reference_number: 'REF-1',
          remarks: 'note',
        }}
      />
    );
    expect(screen.getByText('Edit Payment')).toBeInTheDocument();
    expect(screen.getByText('Available Balance:')).toBeInTheDocument();
  });

  it('renders the remaining-outstanding preview when an amount is entered', () => {
    render(
      <PaymentRecordDialog
        invoice={baseInvoice}
        open
        onOpenChange={vi.fn()}
        initialPayment={{
          id: 'pay-2',
          payment_date: '2026-02-01T00:00:00Z',
          payment_amount: 500,
          payment_method: 'ACH',
        }}
      />
    );
    // Preview alert label rendered because watched amount > 0 from initialPayment
    expect(screen.getByText('Remaining Available Balance:')).toBeInTheDocument();
  });

  it('does not render the dialog body when closed', () => {
    render(<PaymentRecordDialog invoice={baseInvoice} open={false} onOpenChange={vi.fn()} />);
    expect(screen.queryByText('Record Payment')).not.toBeInTheDocument();
  });

  it('submits a valid payment, records it, and closes the dialog', async () => {
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();
    render(
      <PaymentRecordDialog
        invoice={baseInvoice}
        open
        onOpenChange={onOpenChange}
        onSuccess={onSuccess}
      />
    );

    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '500' } });

    const submit = screen.getByRole('button', { name: /Record Payment/i });
    fireEvent.click(submit);

    await waitFor(() => {
      expect(mocks.dispatch).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Payment recorded successfully');
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('blocks submission and shows an error when the user is not an AR admin', async () => {
    mocks.isArAdmin.mockReturnValue(false);
    render(<PaymentRecordDialog invoice={baseInvoice} open onOpenChange={vi.fn()} />);

    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: /Record Payment/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('messages.unauthorized');
    });
  });

  it('updates an existing payment in edit mode and calls onSuccess', async () => {
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();
    render(
      <PaymentRecordDialog
        invoice={baseInvoice}
        open
        onOpenChange={onOpenChange}
        onSuccess={onSuccess}
        initialPayment={{
          id: 'pay-edit',
          payment_date: '2026-02-01T00:00:00Z',
          payment_amount: 200,
          payment_method: 'Check',
          reference_number: 'REF-1',
          remarks: 'note',
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Payment updated successfully');
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it('falls back to defaults in edit mode when payment fields are missing', () => {
    render(
      <PaymentRecordDialog
        invoice={baseInvoice}
        open
        onOpenChange={vi.fn()}
        initialPayment={{ id: 'pay-bare', payment_amount: 10 }}
      />
    );
    expect(screen.getByText('Edit Payment')).toBeInTheDocument();
  });

  it('formats INR amounts using Indian digit grouping', () => {
    render(
      <PaymentRecordDialog
        invoice={{ ...baseInvoice, currency: 'INR', outstanding_amount: 10000000 }}
        open
        onOpenChange={vi.fn()}
      />
    );
    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '1234567.899' } });
    // Indian grouping => 12,34,567 and decimal truncated to 2 places
    expect(amountInput).toHaveValue('12,34,567.89');
  });

  it('formats USD amounts with western grouping and handles leading decimal', () => {
    render(<PaymentRecordDialog invoice={baseInvoice} open onOpenChange={vi.fn()} />);
    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '.5' } });
    expect(amountInput).toHaveValue('0.5');
    fireEvent.change(amountInput, { target: { value: '12345' } });
    expect(amountInput).toHaveValue('12,345');
  });

  it('shows the fully-settled green preview when the amount equals outstanding', () => {
    render(<PaymentRecordDialog invoice={baseInvoice} open onOpenChange={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '1000' } });
    expect(screen.getByText(/This payment will fully settle the invoice/i)).toBeInTheDocument();
  });

  it('shows the over-balance destructive preview', () => {
    render(<PaymentRecordDialog invoice={baseInvoice} open onOpenChange={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '5000' } });
    expect(screen.getByText(/Amount exceeds the outstanding balance/i)).toBeInTheDocument();
  });

  it('validates payment date before invoice date on submit', async () => {
    render(<PaymentRecordDialog invoice={baseInvoice} open onOpenChange={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    const dateInput = screen.getByDisplayValue(new Date().toISOString().split('T')[0]);
    fireEvent.change(dateInput, { target: { value: '2020-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: /Record Payment/i }));
    await waitFor(() => {
      expect(screen.getByText(/Payment date cannot be before invoice date/i)).toBeInTheDocument();
    });
  });

  it('validates amount that exceeds the available balance on submit', async () => {
    render(<PaymentRecordDialog invoice={baseInvoice} open onOpenChange={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '99999' } });
    fireEvent.click(screen.getByRole('button', { name: /Record Payment/i }));
    await waitFor(() => {
      expect(screen.getByText(/Amount cannot exceed available balance/i)).toBeInTheDocument();
    });
  });

  it('closes the dialog when Cancel is clicked', () => {
    const onOpenChange = vi.fn();
    render(<PaymentRecordDialog invoice={baseInvoice} open onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('surfaces an error toast when the dispatch rejects', async () => {
    mocks.dispatch.mockReturnValue({ unwrap: () => Promise.reject(new Error('nope')) });
    render(<PaymentRecordDialog invoice={baseInvoice} open onOpenChange={vi.fn()} />);

    const amountInput = screen.getByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '300' } });
    fireEvent.click(screen.getByRole('button', { name: /Record Payment/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalled();
    });
  });
});
