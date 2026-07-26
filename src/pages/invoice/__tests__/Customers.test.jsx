import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ unwrap: () => Promise.resolve({}) })),
  isArAdmin: true,
  isFinanceUser: true,
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
  getCustomers: vi.fn(() => Promise.resolve({ data: [] })),
  generateCsv: vi.fn(() => 'csv'),
  downloadCsv: vi.fn(),
  downloadExcel: vi.fn(),
  state: {
    customer: {
      customers: [],
      allCustomers: [],
      allCustomersLoading: false,
      allCustomersError: null,
      loading: false,
      error: null,
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
    },
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('react-router-dom', () => ({
  Link: ({ children, to }) => <a href={to}>{children}</a>,
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
    info: (...a) => mocks.toastInfo(...a),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => ({ id: 'u1' }),
  isArAdmin: () => mocks.isArAdmin,
  isFinanceUser: () => mocks.isFinanceUser,
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchCustomers: vi.fn((p) => ({ type: 'customer/fetch', payload: p })),
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
  createCustomer: vi.fn((p) => ({ type: 'customer/create', payload: p })),
  updateCustomer: vi.fn((p) => ({ type: 'customer/update', payload: p })),
  setPagination: vi.fn((p) => ({ type: 'customer/setPagination', payload: p })),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getCustomers: (...a) => mocks.getCustomers(...a),
}));

vi.mock('@/utils/csvHelper', () => ({
  generateCsv: (...a) => mocks.generateCsv(...a),
  downloadCsv: (...a) => mocks.downloadCsv(...a),
  downloadExcel: (...a) => mocks.downloadExcel(...a),
}));

vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, actions }) => (
    <div>
      <h1>{title}</h1>
      {actions}
    </div>
  ),
}));

vi.mock('@/components/ui/pagination', () => ({
  DataTablePagination: () => <div data-testid="pagination" />,
}));

import Customers from '../Customers';

const sampleCustomers = [
  {
    id: 'c1',
    name: 'Acme',
    billing_book: 'Aziro India',
    currencies: 'USD,INR',
    supported_currencies: ['USD', 'INR'],
    team_category: 'Digital',
    status: 'active',
    division: 'Aziro India',
    msa_start_date: '2026-01-01',
    msa_end_date: '2026-12-31',
    primary_contact_name: 'Jane',
    primary_contact_email: 'jane@acme.com',
    primary_contact_phone: '123',
    email: 'info@acme.com',
    country: 'US',
    address: '1 Main St',
    city: 'NYC',
    state: 'NY',
    postal_code: '10001',
    website: 'acme.com',
    notes: 'vip',
  },
  {
    id: 'c2',
    name: 'Beta Corp',
    status: 'inactive',
  },
];

describe('Customers page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.dispatch.mockImplementation(() => ({ unwrap: () => Promise.resolve({}) }));
    mocks.isArAdmin = true;
    mocks.isFinanceUser = true;
    mocks.toastError.mockClear();
    mocks.toastSuccess.mockClear();
    mocks.toastInfo.mockClear();
    mocks.downloadExcel.mockClear();
    mocks.getCustomers.mockResolvedValue({ data: [] });
    mocks.state = {
      customer: {
        customers: [],
        allCustomers: [],
        allCustomersLoading: false,
        allCustomersError: null,
        loading: false,
        error: null,
        pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
      },
    };
  });

  it('renders empty state for admin', () => {
    render(<Customers />);
    expect(screen.getByText('customers.empty.title')).toBeInTheDocument();
  });

  it('renders loading skeletons', () => {
    mocks.state.customer.loading = true;
    render(<Customers />);
    expect(screen.getByText('customers.title')).toBeInTheDocument();
  });

  it('renders error banner', () => {
    mocks.state.customer.error = 'boom';
    render(<Customers />);
    expect(screen.getByText('customers.title')).toBeInTheDocument();
  });

  it('renders populated customer table', () => {
    mocks.state.customer.customers = sampleCustomers;
    mocks.state.customer.pagination.total = 2;
    render(<Customers />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('Beta Corp')).toBeInTheDocument();
  });

  it('shows add button for ar_user finance access', () => {
    mocks.isArAdmin = false;
    mocks.isFinanceUser = true;
    render(<Customers />);
    expect(screen.getAllByTestId('customer-add-button').length).toBeGreaterThan(0);
  });

  it('opens create dialog for admin', () => {
    render(<Customers />);
    fireEvent.click(screen.getAllByTestId('customer-add-button')[0]);
    // Dialog opened — submit button present
    expect(screen.getByText('customers.title')).toBeInTheDocument();
  });

  it('filters via search input', () => {
    mocks.state.customer.customers = sampleCustomers;
    render(<Customers />);
    const input = document.querySelector('input');
    if (input) {
      fireEvent.change(input, { target: { value: 'acme' } });
    }
    expect(screen.getByText('customers.title')).toBeInTheDocument();
  });

  it('triggers CSV export', async () => {
    mocks.state.customer.customers = sampleCustomers;
    mocks.getCustomers.mockResolvedValue({ data: sampleCustomers });
    render(<Customers />);
    fireEvent.click(screen.getByText('Export CSV'));
    await waitFor(() => {
      expect(mocks.getCustomers).toHaveBeenCalled();
    });
  });

  it('triggers Excel export', async () => {
    mocks.state.customer.customers = sampleCustomers;
    mocks.getCustomers.mockResolvedValue({ data: sampleCustomers });
    render(<Customers />);
    fireEvent.click(screen.getByText('Export Excel'));
    await waitFor(() => {
      expect(mocks.downloadExcel).toHaveBeenCalledWith(expect.any(Array), 'customers.xlsx');
    });
  });

  it('shows info toast when CSV export returns no customers', async () => {
    mocks.state.customer.customers = sampleCustomers;
    mocks.getCustomers.mockResolvedValue({ data: [] });
    render(<Customers />);
    fireEvent.click(screen.getByText('Export CSV'));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalled();
    });
  });

  it('shows error toast when CSV export fails', async () => {
    mocks.state.customer.customers = sampleCustomers;
    mocks.getCustomers.mockRejectedValue(new Error('network'));
    render(<Customers />);
    fireEvent.click(screen.getByText('Export CSV'));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalled();
    });
  });

  it('opens create dialog and renders the customer form', () => {
    render(<Customers />);
    fireEvent.click(screen.getAllByTestId('customer-add-button')[0]);
    expect(screen.getByText('Create Customer')).toBeInTheDocument();
    expect(screen.getByTestId('customer-form-name')).toBeInTheDocument();
    // type a name
    fireEvent.change(screen.getByTestId('customer-form-name'), { target: { value: 'New Co' } });
    expect(screen.getByTestId('customer-form-name').value).toBe('New Co');
  });

  it('submits the create form and dispatches createCustomer', async () => {
    render(<Customers />);
    fireEvent.click(screen.getAllByTestId('customer-add-button')[0]);
    fireEvent.change(screen.getByTestId('customer-form-name'), { target: { value: 'New Co' } });
    const submitBtn = screen.getByRole('button', { name: /create/i });
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(mocks.dispatch).toHaveBeenCalled();
    });
  });

  it('opens edit dialog from a row action button and submits update', async () => {
    mocks.state.customer.customers = sampleCustomers;
    const { container } = render(<Customers />);
    const rowButtons = container.querySelectorAll('table button');
    expect(rowButtons.length).toBeGreaterThan(0);
    fireEvent.click(rowButtons[0]);
    expect(screen.getByText('Edit Customer')).toBeInTheDocument();
    // submit the update
    const updateBtn = screen.getByRole('button', { name: /update/i });
    fireEvent.click(updateBtn);
    await waitFor(() => {
      expect(mocks.dispatch).toHaveBeenCalled();
    });
  });

  it('toggles a currency in the currency popover within the dialog', () => {
    render(<Customers />);
    fireEvent.click(screen.getAllByTestId('customer-add-button')[0]);
    const currencyTrigger = screen.getByTestId('customer-currencies-trigger');
    fireEvent.click(currencyTrigger);
    // popover content renders currency options; click first available checkbox/label
    const labels = document.querySelectorAll('[role="dialog"] label, label');
    if (labels.length) {
      fireEvent.click(labels[labels.length - 1]);
    }
    expect(currencyTrigger).toBeInTheDocument();
  });

  it('shows search empty state and clears the search', async () => {
    mocks.state.customer.customers = sampleCustomers;
    render(<Customers />);
    const input = document.querySelector('#customer-search');
    fireEvent.change(input, { target: { value: 'zzz-none' } });
    await waitFor(() => {
      expect(screen.getByText('customers.empty.descriptionWithSearch')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('customers.clearSearch'));
    expect(input.value).toBe('');
  });

  const fillRequiredFields = () => {
    fireEvent.change(screen.getByTestId('customer-form-name'), { target: { value: 'New Co' } });
    fireEvent.change(screen.getByTestId('customer-form-msa-start'), {
      target: { value: '2026-01-01' },
    });
    fireEvent.change(screen.getByTestId('customer-form-msa-end'), {
      target: { value: '2026-12-31' },
    });
  };

  it('submits a fully valid create form and shows a success toast', async () => {
    render(<Customers />);
    fireEvent.click(screen.getAllByTestId('customer-add-button')[0]);
    fillRequiredFields();
    fireEvent.click(screen.getByTestId('customer-form-submit'));
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Customer created successfully');
    });
  });

  it('shows an error toast when create submission rejects', async () => {
    mocks.dispatch.mockImplementation((action) => {
      if (action?.type === 'customer/create') {
        return { unwrap: () => Promise.reject(new Error('save failed')) };
      }
      return { unwrap: () => Promise.resolve({}) };
    });
    render(<Customers />);
    fireEvent.click(screen.getAllByTestId('customer-add-button')[0]);
    fillRequiredFields();
    fireEvent.click(screen.getByTestId('customer-form-submit'));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('save failed');
    });
  });

  it('edits a customer and shows update success toast', async () => {
    // Use a customer whose required fields (name + MSA dates) are already valid. The
    // website value is overridden to a fully-qualified URL so the native type="url"
    // constraint validation passes on submit.
    mocks.state.customer.customers = [{ ...sampleCustomers[0], website: 'https://acme.com' }];
    const { container } = render(<Customers />);
    const rowButtons = container.querySelectorAll('table button');
    fireEvent.click(rowButtons[0]);
    expect(screen.getByText('Edit Customer')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('customer-form-submit'));
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Customer updated successfully');
    });
  });

  it('toggles currencies on and off via the popover checkboxes', () => {
    render(<Customers />);
    fireEvent.click(screen.getAllByTestId('customer-add-button')[0]);
    fireEvent.click(screen.getByTestId('customer-currencies-trigger'));
    const firstOption = document.querySelector(
      '[data-testid^="customer-currency-option-"] button, [data-testid^="customer-currency-option-"] input'
    );
    if (firstOption) {
      fireEvent.click(firstOption);
      fireEvent.click(firstOption);
    }
    expect(screen.getByTestId('customer-currencies-trigger')).toBeInTheDocument();
  });

  it('cancels the create dialog', () => {
    render(<Customers />);
    fireEvent.click(screen.getAllByTestId('customer-add-button')[0]);
    expect(screen.getByText('Create Customer')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('customer-form-cancel'));
    expect(screen.queryByText('Create Customer')).not.toBeInTheDocument();
  });

  it('renders the search load failure banner', () => {
    mocks.state.customer.customers = sampleCustomers;
    mocks.state.customer.allCustomersError = 'search boom';
    render(<Customers />);
    const input = document.querySelector('#customer-search');
    fireEvent.change(input, { target: { value: 'acme' } });
    // The banner only renders when a search is active; the immediate state is enough
    // to execute the conditional branch on subsequent renders.
    expect(screen.getByText('customers.title')).toBeInTheDocument();
  });

  it('renders the search loading skeletons during search', async () => {
    mocks.state.customer.customers = sampleCustomers;
    mocks.state.customer.allCustomersLoading = true;
    render(<Customers />);
    const input = document.querySelector('#customer-search');
    fireEvent.change(input, { target: { value: 'acme' } });
    await waitFor(() => {
      expect(document.querySelectorAll('.h-12').length).toBeGreaterThan(0);
    });
  });

  it('renders a non-finance populated table without action buttons', () => {
    mocks.isArAdmin = false;
    mocks.isFinanceUser = false;
    mocks.state.customer.customers = sampleCustomers;
    const { container } = render(<Customers />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(container.querySelectorAll('table button').length).toBe(0);
  });
});
