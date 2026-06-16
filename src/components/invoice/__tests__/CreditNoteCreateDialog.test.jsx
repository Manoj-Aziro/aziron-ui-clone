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

vi.mock('@/redux/slices/creditNoteSlice', () => ({
  createCreditNote: vi.fn((p) => ({ type: 'createCreditNote', payload: p })),
  updateCreditNote: vi.fn((p) => ({ type: 'updateCreditNote', payload: p })),
  fetchCreditNotesByInvoice: vi.fn((id) => ({ type: 'fetchCreditNotesByInvoice', payload: id })),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoice: vi.fn((id) => ({ type: 'fetchInvoice', payload: id })),
}));

import { CreditNoteCreateDialog } from '../CreditNoteCreateDialog';

const baseInvoice = {
  id: 'inv-1',
  invoice_number: 'INV-001',
  currency: 'USD',
  invoice_date: '2026-01-01',
  gross_revenue: 1000,
  reimbursement_amount: 0,
  total_amount: 1180,
  gst_amount: 180,
};

describe('CreditNoteCreateDialog', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset();
    mocks.dispatch.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    mocks.authUser = { roles: ['ar_admin'] };
    mocks.isArAdmin.mockReturnValue(true);
  });

  it('returns null when no invoice is provided', () => {
    const { container } = render(
      <CreditNoteCreateDialog invoice={null} open onOpenChange={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the create credit note dialog', () => {
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open
        onOpenChange={vi.fn()}
      />
    );
    expect(screen.getAllByText('Create Credit Note').length).toBeGreaterThan(0);
    expect(screen.getByText('INV-001')).toBeInTheDocument();
    expect(screen.getByText('Current Outstanding:')).toBeInTheDocument();
  });

  it('renders edit mode with an initialCreditNote', () => {
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open
        onOpenChange={vi.fn()}
        initialCreditNote={{
          id: 'cn-1',
          credit_note_number: 'CN-1',
          credit_date: '2026-02-01T00:00:00Z',
          amount: 100,
          reason: 'Adjustment',
          credit_type: 'partial',
        }}
      />
    );
    expect(screen.getByText('Edit Credit Note')).toBeInTheDocument();
    expect(screen.getByText('Available Balance:')).toBeInTheDocument();
  });

  it('shows the remaining-outstanding preview in edit mode when amount is present', () => {
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open
        onOpenChange={vi.fn()}
        initialCreditNote={{
          id: 'cn-2',
          credit_note_number: 'CN-2',
          credit_date: '2026-02-01T00:00:00Z',
          amount: 50,
          reason: 'r',
        }}
      />
    );
    expect(screen.getByText('Available balance after update:')).toBeInTheDocument();
  });

  it('uses the dollar fallback symbol when currency config is missing', () => {
    render(
      <CreditNoteCreateDialog
        invoice={{ ...baseInvoice, currency: 'ZZZ' }}
        currentOutstanding={500}
        open
        onOpenChange={vi.fn()}
      />
    );
    expect(screen.getByText('$')).toBeInTheDocument();
  });

  it('does not render the dialog body when closed', () => {
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open={false}
        onOpenChange={vi.fn()}
      />
    );
    expect(screen.queryByText('INV-001')).not.toBeInTheDocument();
  });

  it('creates a credit note when the form is filled and submitted', async () => {
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open
        onOpenChange={onOpenChange}
        onSuccess={onSuccess}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('CN-US-2026-001'), {
      target: { value: 'CN-1' },
    });
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '100' } });
    fireEvent.change(screen.getByPlaceholderText(/Reason for creating/i), {
      target: { value: 'Adjustment' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Credit Note/i }));

    await waitFor(() => {
      expect(mocks.dispatch).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Credit note created successfully');
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('blocks submission for non-AR-admins', async () => {
    mocks.isArAdmin.mockReturnValue(false);
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open
        onOpenChange={vi.fn()}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('CN-US-2026-001'), {
      target: { value: 'CN-9' },
    });
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '50' } });
    fireEvent.change(screen.getByPlaceholderText(/Reason for creating/i), {
      target: { value: 'r' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Credit Note/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('messages.unauthorized');
    });
  });

  it('updates a credit note in edit mode and calls onSuccess', async () => {
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open
        onOpenChange={onOpenChange}
        onSuccess={onSuccess}
        initialCreditNote={{
          id: 'cn-edit',
          credit_note_number: 'CN-EDIT',
          credit_date: '2026-02-01T00:00:00Z',
          amount: 50,
          reason: 'Old reason',
          credit_type: 'partial',
        }}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Credit note updated successfully');
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it('resets to defaults in edit mode when credit_date and reason are missing', () => {
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open
        onOpenChange={vi.fn()}
        initialCreditNote={{ id: 'cn-bare', amount: 10 }}
      />
    );
    expect(screen.getByText('Edit Credit Note')).toBeInTheDocument();
  });

  it('shows the settled (zero remaining) green preview', () => {
    // currentOutstanding equals total amount so credit fully settles invoice
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={1180}
        open
        onOpenChange={vi.fn()}
      />
    );
    // gstMultiplier = 1180/1000 = 1.18; max base = 1180/1.18 = 1000
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '1000' } });
    expect(screen.getByText(/This credit note will fully settle the invoice/i)).toBeInTheDocument();
  });

  it('shows the over-balance (negative remaining) destructive preview', () => {
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={100}
        open
        onOpenChange={vi.fn()}
      />
    );
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '999' } });
    expect(screen.getByText(/Amount exceeds the outstanding balance/i)).toBeInTheDocument();
  });

  it('validates the credit date and amount on invalid submission', async () => {
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open
        onOpenChange={vi.fn()}
      />
    );
    fireEvent.change(screen.getByPlaceholderText('CN-US-2026-001'), { target: { value: 'CN-X' } });
    // amount exceeds the available balance
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '99999' } });
    // credit date before invoice date — date inputs render inside the dialog portal,
    // so query the document and use the most recently mounted one.
    const dateInputs = document.querySelectorAll('input[type="date"]');
    fireEvent.change(dateInputs[dateInputs.length - 1], { target: { value: '2020-01-01' } });
    fireEvent.change(screen.getByPlaceholderText(/Reason for creating/i), {
      target: { value: 'r' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Credit Note/i }));

    await waitFor(() => {
      expect(
        screen.getAllByText(/cannot be before invoice date|cannot exceed available/i).length
      ).toBeGreaterThan(0);
    });
  });

  it('closes the dialog when Cancel is clicked', () => {
    const onOpenChange = vi.fn();
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open
        onOpenChange={onOpenChange}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('disables submit when there is no available balance in create mode', () => {
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={0}
        open
        onOpenChange={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /Create Credit Note/i })).toBeDisabled();
  });

  it('shows an error toast when the create dispatch rejects', async () => {
    mocks.dispatch.mockReturnValue({ unwrap: () => Promise.reject(new Error('boom')) });
    render(
      <CreditNoteCreateDialog
        invoice={baseInvoice}
        currentOutstanding={500}
        open
        onOpenChange={vi.fn()}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('CN-US-2026-001'), {
      target: { value: 'CN-2' },
    });
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '75' } });
    fireEvent.change(screen.getByPlaceholderText(/Reason for creating/i), {
      target: { value: 'r' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Credit Note/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalled();
    });
  });
});
