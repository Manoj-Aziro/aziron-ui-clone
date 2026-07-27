import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn((action) => ({
    ...action,
    unwrap: () => Promise.resolve({ data: null }),
  })),
  navigate: vi.fn(),
  isArAdmin: true,
  toastError: vi.fn(),
  state: {
    creditNote: {
      creditNotes: [],
      loading: false,
      error: null,
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
    },
    invoice: {
      invoices: [],
      currentInvoice: null,
    },
    customer: {
      allCustomers: [],
    },
    project: {
      allProjects: [],
    },
    auth: {
      user: { roles: ['finance', 'ar_user'] },
    },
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
  useTranslation: () => ({ t: (key) => key }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  isArAdmin: () => mocks.isArAdmin,
}));

vi.mock('@/redux/slices/creditNoteSlice', () => ({
  clearCreditNotes: vi.fn(() => ({ type: 'creditNote/clearCreditNotes' })),
  clearFilters: vi.fn(() => ({ type: 'creditNote/clearFilters' })),
  fetchCreditNotes: vi.fn((payload) => ({ type: 'creditNote/fetchCreditNotes', payload })),
  setFilters: vi.fn((payload) => ({ type: 'creditNote/setFilters', payload })),
  setPagination: vi.fn((payload) => ({ type: 'creditNote/setPagination', payload })),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoices: vi.fn((payload) => ({ type: 'invoice/fetchInvoices', payload })),
  fetchInvoice: vi.fn((payload) => ({ type: 'invoice/fetchInvoice', payload })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAllCustomers' })),
}));

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchAllProjects: vi.fn(() => ({ type: 'project/fetchAllProjects' })),
}));

vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, description, actions }) => (
    <header>
      <h1>{title}</h1>
      <p>{description}</p>
      {actions}
    </header>
  ),
}));

vi.mock('@/components/invoice/InvoiceFilterCard', () => ({
  InvoiceFilterCard: ({ visible, children, actions }) =>
    visible ? (
      <section aria-label="filters">
        {children}
        {actions}
      </section>
    ) : null,
}));

vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value = '', onValueChange, options = [], placeholder }) => (
    <select
      aria-label={placeholder}
      value={value}
      onChange={(event) => onValueChange?.(event.target.value)}
    >
      {options.map((option) => (
        <option key={`${option.value}-${option.label}`} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

vi.mock('@/components/invoice/InvoiceTableActions', () => ({
  InvoiceTableActions: ({ onView, onEdit }) => (
    <div>
      <button type="button" onClick={onView}>
        View Details
      </button>
      {onEdit && (
        <button type="button" onClick={onEdit}>
          Edit
        </button>
      )}
    </div>
  ),
}));

vi.mock('@/components/invoice/CreditNoteCreateDialog', () => ({
  CreditNoteCreateDialog: ({ open, invoice, initialCreditNote, onSuccess }) =>
    open ? (
      <div role="dialog" aria-label="credit-note-dialog">
        <span>credit-note-dialog</span>
        <span>{invoice?.invoice_number}</span>
        <span>{initialCreditNote?.credit_note_number}</span>
        <button type="button" onClick={onSuccess}>
          dialog-success
        </button>
      </div>
    ) : null,
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount, currency = 'INR' }) => (
    <span>
      {currency} {amount}
    </span>
  ),
}));

vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <time>{date}</time>,
}));

vi.mock('@/components/ui/pagination', () => ({
  DataTablePagination: () => <div data-testid="pagination" />,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('@/components/ui/empty', () => ({
  Empty: ({ children, className }) => <section className={className}>{children}</section>,
  EmptyContent: ({ children }) => <div>{children}</div>,
  EmptyDescription: ({ children }) => <p>{children}</p>,
  EmptyHeader: ({ children }) => <div>{children}</div>,
  EmptyMedia: ({ children }) => <div>{children}</div>,
  EmptyTitle: ({ children }) => <h2>{children}</h2>,
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }) => (open ? <div role="dialog">{children}</div> : null),
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogDescription: ({ children }) => <p>{children}</p>,
  DialogFooter: ({ children }) => <footer>{children}</footer>,
  DialogHeader: ({ children }) => <header>{children}</header>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
}));

vi.mock('@/components/ui/select', async () => {
  const React = await import('react');
  const SelectContext = React.createContext(null);

  return {
    Select: ({ value = '', onValueChange, children }) => (
      <SelectContext.Provider value={{ value, onValueChange }}>
        <div>{children}</div>
      </SelectContext.Provider>
    ),
    SelectContent: ({ children }) => {
      const context = React.useContext(SelectContext);
      return (
        <select
          aria-label="credit-type-select"
          value={context?.value || ''}
          onChange={(event) => context?.onValueChange?.(event.target.value)}
        >
          {children}
        </select>
      );
    },
    SelectItem: ({ value, children }) => <option value={value}>{children}</option>,
    SelectTrigger: () => null,
    SelectValue: () => null,
  };
});

import CreditNotes from '../CreditNotes';

const creditNoteActions = await import('@/redux/slices/creditNoteSlice');
const invoiceActions = await import('@/redux/slices/invoiceSlice');

const defaultState = () => ({
  creditNote: {
    creditNotes: [],
    loading: false,
    error: null,
    pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
  },
  invoice: {
    invoices: [
      {
        id: 'inv-1',
        invoice_number: 'INV-001',
        customer_id: 'cust-1',
        project_id: 'proj-1',
        total_amount: 1000,
        outstanding_amount: 500,
        currency: 'USD',
      },
      {
        id: 'inv-2',
        invoice_number: 'INV-002',
        customer_id: 'cust-1',
        project_id: 'proj-2',
        total_amount: 2000,
        outstanding_amount: 1500,
        currency: 'INR',
      },
    ],
    currentInvoice: null,
  },
  customer: {
    allCustomers: [{ id: 'cust-1', name: 'Acme Corp' }],
  },
  project: {
    allProjects: [
      { id: 'proj-1', name: 'Alpha', customer_id: 'cust-1' },
      { id: 'proj-2', name: 'Beta', customer_id: 'cust-1' },
    ],
  },
  auth: {
    user: { roles: ['finance', 'ar_user'] },
  },
});

const sampleCreditNote = {
  id: 'cn-1',
  credit_note_number: 'CN-001',
  credit_date: '2026-07-01',
  invoice_id: 'inv-1',
  invoice: { id: 'inv-1', invoice_number: 'INV-001', currency: 'USD' },
  amount: 250,
  reason: 'Billing adjustment',
  credit_type: 'partial',
  status: 'submitted',
};

const dispatchedTypes = () => mocks.dispatch.mock.calls.map(([action]) => action.type);

describe('CreditNotes page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.dispatch.mockImplementation((action) => ({
      ...action,
      unwrap: () => Promise.resolve({ data: null }),
    }));
    mocks.navigate.mockClear();
    mocks.toastError.mockClear();
    mocks.isArAdmin = true;
    mocks.state = defaultState();
    vi.clearAllMocks();
  });

  it('dispatches initial reference data and credit note list requests', () => {
    render(<CreditNotes />);

    expect(dispatchedTypes()).toEqual(
      expect.arrayContaining([
        'invoice/fetchInvoices',
        'customer/fetchAllCustomers',
        'project/fetchAllProjects',
        'creditNote/fetchCreditNotes',
      ])
    );
    expect(invoiceActions.fetchInvoices).toHaveBeenCalledWith({ limit: 1000 });
    expect(creditNoteActions.fetchCreditNotes).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      invoice_id: '',
      credit_type: '',
    });
  });

  it('renders loading skeletons without table rows', () => {
    mocks.state.creditNote.loading = true;

    render(<CreditNotes />);

    expect(screen.getAllByTestId('skeleton')).toHaveLength(5);
    expect(screen.queryByText('CN-001')).not.toBeInTheDocument();
  });

  it('renders API loading errors with fallback text', () => {
    mocks.state.creditNote.error = new Error('list failed');

    render(<CreditNotes />);

    expect(screen.getByText('errors.loadingTitle')).toBeInTheDocument();
    expect(screen.getByText('list failed')).toBeInTheDocument();
  });

  it('renders the default empty state', () => {
    render(<CreditNotes />);

    expect(screen.getByText('empty.title')).toBeInTheDocument();
    expect(screen.getByText('empty.description')).toBeInTheDocument();
  });

  it('renders filtered empty state and clears filters', () => {
    render(<CreditNotes />);

    fireEvent.change(screen.getByLabelText('filters.allCustomers'), {
      target: { value: 'cust-1' },
    });
    fireEvent.click(screen.getByText('actions.applyFilters'));

    expect(screen.getByText('empty.filteredTitle')).toBeInTheDocument();
    expect(screen.getByText('empty.filteredDescription')).toBeInTheDocument();

    fireEvent.click(screen.getAllByText('actions.clearFilters')[0]);

    expect(creditNoteActions.clearFilters).toHaveBeenCalled();
    expect(creditNoteActions.setPagination).toHaveBeenCalledWith({ page: 1 });
  });

  it('renders populated table rows and pagination', () => {
    mocks.state.creditNote.creditNotes = [sampleCreditNote];
    mocks.state.creditNote.pagination.total = 1;

    render(<CreditNotes />);

    expect(screen.getByText('CN-001')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'INV-001' })).toBeInTheDocument();
    expect(screen.getByText('USD 250')).toBeInTheDocument();
    expect(screen.getByText('Billing adjustment')).toBeInTheDocument();
    expect(screen.getByText('partial')).toBeInTheDocument();
    expect(screen.getByText('submitted')).toBeInTheDocument();
    expect(screen.getByTestId('pagination')).toBeInTheDocument();
  });

  it('navigates to invoice detail from invoice number and row view action', () => {
    mocks.state.creditNote.creditNotes = [sampleCreditNote];

    render(<CreditNotes />);

    fireEvent.click(screen.getByRole('button', { name: 'INV-001' }));
    fireEvent.click(screen.getByRole('button', { name: 'View Details' }));

    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1');
    expect(mocks.navigate).toHaveBeenCalledTimes(2);
  });

  it('applies derived filters and resets pagination', () => {
    render(<CreditNotes />);

    fireEvent.change(screen.getByLabelText('filters.allCustomers'), {
      target: { value: 'cust-1' },
    });
    fireEvent.change(screen.getByLabelText('filters.allProjects'), {
      target: { value: 'proj-1' },
    });
    fireEvent.change(screen.getByLabelText('filters.allInvoices'), {
      target: { value: 'inv-1' },
    });
    fireEvent.change(screen.getByLabelText('credit-type-select'), {
      target: { value: 'partial' },
    });
    fireEvent.click(screen.getByText('actions.applyFilters'));

    expect(creditNoteActions.setFilters).toHaveBeenCalledWith({
      customer_id: 'cust-1',
      project_id: 'proj-1',
      invoice_id: 'inv-1',
      credit_type: 'partial',
    });
    expect(creditNoteActions.setPagination).toHaveBeenCalledWith({ page: 1 });
  });

  it('clears filters and restores unfiltered request state', () => {
    render(<CreditNotes />);

    fireEvent.change(screen.getByLabelText('filters.allCustomers'), {
      target: { value: 'cust-1' },
    });
    fireEvent.click(screen.getAllByText('actions.clearFilters')[0]);

    expect(creditNoteActions.clearFilters).toHaveBeenCalled();
    expect(creditNoteActions.setPagination).toHaveBeenCalledWith({ page: 1 });
    expect(creditNoteActions.fetchCreditNotes).toHaveBeenLastCalledWith({
      page: 1,
      limit: 10,
      invoice_id: '',
      credit_type: '',
    });
  });

  it('opens invoice picker before creating a credit note without a selected invoice', () => {
    render(<CreditNotes />);

    fireEvent.click(screen.getByText('actions.create'));

    expect(screen.getByText('create.selectInvoiceTitle')).toBeInTheDocument();
    expect(screen.getByText('create.selectInvoiceDescription')).toBeInTheDocument();
  });

  it('loads invoice data and opens the edit dialog for AR admins', async () => {
    const noteWithoutEmbeddedInvoice = {
      ...sampleCreditNote,
      invoice: undefined,
    };
    mocks.state.creditNote.creditNotes = [noteWithoutEmbeddedInvoice];
    mocks.state.invoice.invoices = [];
    mocks.dispatch.mockImplementation((action) => ({
      ...action,
      unwrap: () =>
        action.type === 'invoice/fetchInvoice'
          ? Promise.resolve({
              data: { id: 'inv-1', invoice_number: 'INV-001', total_amount: 1000 },
            })
          : Promise.resolve({ data: null }),
    }));

    render(<CreditNotes />);

    fireEvent.click(screen.getByText('Edit'));

    await waitFor(() => {
      expect(invoiceActions.fetchInvoice).toHaveBeenCalledWith('inv-1');
      expect(screen.getByRole('dialog', { name: 'credit-note-dialog' })).toBeInTheDocument();
    });
    expect(screen.getAllByText('CN-001')).toHaveLength(2);
  });

  it('hides create and edit actions for non-AR-admin finance users', () => {
    mocks.isArAdmin = false;
    mocks.state.creditNote.creditNotes = [sampleCreditNote];

    render(<CreditNotes />);

    expect(screen.queryByText('actions.create')).not.toBeInTheDocument();
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    expect(screen.getByText('CN-001')).toBeInTheDocument();
  });
});
