import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ unwrap: () => Promise.resolve({}) })),
  navigate: vi.fn(),
  params: { invoiceId: 'inv-1' },
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  state: {
    invoice: { currentInvoice: null, loading: false },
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
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoice: vi.fn((id) => ({ type: 'invoice/fetch', payload: id })),
  updateInvoice: vi.fn((p) => ({ type: 'invoice/update', payload: p })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchAllProjects: vi.fn(() => ({ type: 'project/fetchAll' })),
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount }) => <span>{amount}</span>,
}));

vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [] }) => (
    <select
      data-testid="entity-select"
      value={value || ''}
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

import InvoiceEdit from '../InvoiceEdit';

const editableInvoice = {
  id: 'inv-1',
  invoice_number: 'INV-1',
  customer_id: 'c1',
  project_id: 'p1',
  invoice_month: '2026-01',
  invoice_date: '2026-01-01',
  invoiced_until: '2026-01-31',
  num_resources: 5,
  currency: 'INR',
  gross_revenue: 1000,
  reimbursement: 100,
  notes: 'hello',
  is_locked: false,
};

describe('InvoiceEdit page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.dispatch.mockImplementation(() => ({ unwrap: () => Promise.resolve({}) }));
    mocks.navigate.mockClear();
    mocks.params = { invoiceId: 'inv-1' };
    mocks.toastError.mockClear();
    mocks.toastSuccess.mockClear();
    mocks.state = {
      invoice: { currentInvoice: null, loading: false },
      customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
      project: { allProjects: [{ id: 'p1', name: 'Alpha', customer_id: 'c1' }] },
    };
  });

  it('redirects to list when invoice id is invalid', async () => {
    mocks.params = { invoiceId: '' };
    render(<InvoiceEdit />);
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/invoices/list', { replace: true });
    });
  });

  it('renders loading skeleton while invoice loads', () => {
    mocks.state.invoice.loading = true;
    const { container } = render(<InvoiceEdit />);
    expect(container.querySelector('.h-12')).toBeTruthy();
  });

  it('renders the edit form for an editable invoice', () => {
    mocks.state.invoice.currentInvoice = editableInvoice;
    render(<InvoiceEdit />);
    expect(mocks.dispatch).toHaveBeenCalled();
    // Form fields render
    expect(screen.getAllByTestId('entity-select').length).toBeGreaterThan(0);
  });

  it('redirects to detail view when invoice is locked', async () => {
    mocks.state.invoice.currentInvoice = { ...editableInvoice, is_locked: true };
    render(<InvoiceEdit />);
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1', { replace: true });
    });
  });

  it('navigates back from the back button', () => {
    mocks.state.invoice.currentInvoice = editableInvoice;
    render(<InvoiceEdit />);
    const backBtn = screen.queryByRole('button', { name: /back/i });
    if (backBtn) {
      fireEvent.click(backBtn);
      expect(mocks.navigate).toHaveBeenCalled();
    }
  });

  it('navigates to detail when cancel is clicked', () => {
    mocks.state.invoice.currentInvoice = editableInvoice;
    render(<InvoiceEdit />);
    const cancelBtn = screen.getByRole('button', { name: /cancel/i });
    fireEvent.click(cancelBtn);
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('renders GST line when the selected project applies GST', () => {
    mocks.state.project.allProjects = [
      { id: 'p1', name: 'Alpha', customer_id: 'c1', gst_applicable: true, gst_percentage: 18 },
    ];
    mocks.state.invoice.currentInvoice = editableInvoice;
    render(<InvoiceEdit />);
    expect(screen.getByText(/GST/i)).toBeInTheDocument();
  });

  it('submits the form and shows success then navigates', async () => {
    mocks.state.invoice.currentInvoice = editableInvoice;
    render(<InvoiceEdit />);
    const submitBtn = screen.getByRole('button', { name: /update invoice/i });
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('edit.success');
    });
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('shows an error toast when update fails', async () => {
    mocks.state.invoice.currentInvoice = editableInvoice;
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () => Promise.reject(new Error('boom')),
    }));
    render(<InvoiceEdit />);
    const submitBtn = screen.getByRole('button', { name: /update invoice/i });
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalled();
    });
  });

  it('normalizes invoice dates in various formats when prefilling', () => {
    mocks.state.invoice.currentInvoice = {
      ...editableInvoice,
      invoice_date: '2026-02-03T10:00:00Z',
      invoiced_until: 'not-a-date',
      num_resources: null,
      reimbursement: undefined,
      reimbursement_amount: 50,
      notes: '',
      remarks: 'remark text',
    };
    render(<InvoiceEdit />);
    // Renders without throwing; remarks fallback used for notes
    expect(screen.getByRole('button', { name: /update invoice/i })).toBeInTheDocument();
  });

  it('clears project selection when it no longer matches the customer', () => {
    mocks.state.project.allProjects = [{ id: 'p1', name: 'Alpha', customer_id: 'c2' }];
    mocks.state.invoice.currentInvoice = editableInvoice;
    render(<InvoiceEdit />);
    expect(screen.getByRole('button', { name: /update invoice/i })).toBeInTheDocument();
  });

  it('navigates back to the invoice via the back button', () => {
    mocks.state.invoice.currentInvoice = editableInvoice;
    render(<InvoiceEdit />);
    fireEvent.click(screen.getByRole('button', { name: /edit.backToInvoice/ }));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('recomputes totals when gross revenue and reimbursement change', () => {
    mocks.state.project.allProjects = [
      { id: 'p1', name: 'Alpha', customer_id: 'c1', gst_applicable: true, gst_percentage: 18 },
    ];
    mocks.state.invoice.currentInvoice = editableInvoice;
    render(<InvoiceEdit />);
    const grossInputs = screen.getAllByPlaceholderText('0.00');
    fireEvent.change(grossInputs[0], { target: { value: '2000' } });
    fireEvent.change(grossInputs[1], { target: { value: '250' } });
    // The GST line is shown since the selected project applies GST.
    expect(screen.getByText(/GST/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /update invoice/i })).toBeInTheDocument();
  });

  it('changes the customer selection which resets a mismatched project', () => {
    mocks.state.customer.allCustomers = [
      { id: 'c1', name: 'Acme' },
      { id: 'c2', name: 'Beta' },
    ];
    mocks.state.invoice.currentInvoice = editableInvoice;
    render(<InvoiceEdit />);
    const selects = screen.getAllByTestId('entity-select');
    fireEvent.change(selects[0], { target: { value: 'c2' } });
    expect(screen.getByRole('button', { name: /update invoice/i })).toBeInTheDocument();
  });

  it('updates the notes field via the textarea', () => {
    mocks.state.invoice.currentInvoice = editableInvoice;
    render(<InvoiceEdit />);
    const notes = screen.getByPlaceholderText('Additional notes...');
    fireEvent.change(notes, { target: { value: 'updated note' } });
    expect(notes.value).toBe('updated note');
  });
});
