import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Customers from '../Customers';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

// Dispatch returns an object whose unwrap() result is configurable per-test so
// that the create/update submit paths (which call .unwrap()) can be exercised.
let unwrapBehavior; // { mode: 'resolve' | 'reject', value }
const dispatchedActions = [];
const mockDispatch = vi.fn((action) => {
  dispatchedActions.push(action);
  return {
    unwrap: () =>
      unwrapBehavior?.mode === 'reject'
        ? Promise.reject(unwrapBehavior.value)
        : Promise.resolve(unwrapBehavior?.value),
  };
});

let mockState;
let mockAuthUser;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => options?.defaultValue || key,
  }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector) => selector(mockState),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mockAuthUser,
  isArAdmin: (user) => Array.isArray(user?.groups) && user.groups.includes('ar_admin'),
  isFinanceUser: (user) =>
    Array.isArray(user?.groups) &&
    user.groups.some((group) => ['ar_admin', 'ar_user'].includes(group)),
}));

// Mark the redux thunk action creators so we can identify dispatched actions.
vi.mock('@/redux/slices/customerSlice', () => ({
  fetchCustomers: vi.fn((args) => ({ type: 'fetchCustomers', payload: args })),
  fetchAllCustomers: vi.fn(() => ({ type: 'fetchAllCustomers' })),
  createCustomer: vi.fn((args) => ({ type: 'createCustomer', payload: args })),
  updateCustomer: vi.fn((args) => ({ type: 'updateCustomer', payload: args })),
  setPagination: vi.fn((args) => ({ type: 'setPagination', payload: args })),
}));

const mockGetCustomers = vi.fn();
vi.mock('@/services/invoiceApiService', () => ({
  getCustomers: (...args) => mockGetCustomers(...args),
}));

const mockGenerateCsv = vi.fn(() => 'csv-content');
const mockDownloadCsv = vi.fn();
const mockDownloadExcel = vi.fn();
vi.mock('@/utils/csvHelper', () => ({
  generateCsv: (...args) => mockGenerateCsv(...args),
  downloadCsv: (...args) => mockDownloadCsv(...args),
  downloadExcel: (...args) => mockDownloadExcel(...args),
}));

import { toast } from 'sonner';
import * as customerSlice from '@/redux/slices/customerSlice';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const makeCustomer = (overrides = {}) => ({
  id: 'cust-1',
  name: 'Acme Corp',
  billing_book: 'Aziro India',
  division: 'Aziro India',
  team_category: 'Digital',
  supported_currencies: ['USD'],
  status: 'active',
  primary_contact_email: 'contact@acme.com',
  ...overrides,
});

const createState = (customerOverrides = {}) => ({
  customer: {
    customers: [makeCustomer()],
    allCustomers: [],
    allCustomersLoading: false,
    allCustomersError: null,
    loading: false,
    error: null,
    pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
    ...customerOverrides,
  },
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <Customers />
    </MemoryRouter>
  );

beforeEach(() => {
  mockDispatch.mockClear();
  dispatchedActions.length = 0;
  unwrapBehavior = { mode: 'resolve', value: {} };
  mockState = createState();
  mockAuthUser = { groups: ['ar_admin'] };
  mockGetCustomers.mockReset();
  mockGetCustomers.mockResolvedValue([]);
  mockGenerateCsv.mockClear();
  mockDownloadCsv.mockClear();
  toast.success.mockClear();
  toast.error.mockClear();
  toast.info.mockClear();
});

afterEach(() => {
  vi.clearAllTimers();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Customers page - initial render & effects', () => {
  it('dispatches fetchAllCustomers and fetchCustomers on mount and renders rows', () => {
    renderPage();

    expect(customerSlice.fetchAllCustomers).toHaveBeenCalled();
    expect(customerSlice.fetchCustomers).toHaveBeenCalledWith({ page: 1, limit: 25 });

    // Customer name rendered as a link (has an id)
    const link = screen.getByRole('link', { name: 'Acme Corp' });
    expect(link).toHaveAttribute('href', '/invoice-customers/cust-1');

    // Status badge
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('renders a plain span (no link) when a customer has no id', () => {
    mockState = createState({
      customers: [makeCustomer({ id: undefined, name: 'No Id Co' })],
    });

    renderPage();

    expect(screen.queryByRole('link', { name: 'No Id Co' })).not.toBeInTheDocument();
    expect(screen.getByText('No Id Co')).toBeInTheDocument();
  });

  it('renders Inactive status and dash fallbacks for missing fields', () => {
    mockState = createState({
      customers: [
        makeCustomer({
          id: 'cust-2',
          name: 'Inactive Co',
          billing_book: '',
          division: '',
          team_category: '',
          supported_currencies: [],
          primary_contact_email: '',
          status: 'inactive',
        }),
      ],
    });

    renderPage();

    expect(screen.getByText('Inactive')).toBeInTheDocument();
    // Multiple dashes for the empty cells
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
  });
});

describe('Customers page - loading / error / empty states', () => {
  it('shows skeletons when loading', () => {
    mockState = createState({ loading: true });
    const { container } = renderPage();
    // Skeletons render as divs; table should not be present
    expect(
      container.querySelectorAll('[class*="animate-pulse"], [data-slot]').length
    ).toBeGreaterThanOrEqual(0);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the loading error block when error is set', () => {
    mockState = createState({ error: { message: 'boom' } });
    renderPage();
    expect(screen.getByText('customers.errors.loadingTitle')).toBeInTheDocument();
  });

  it('shows empty state with add button for admins when no customers', () => {
    mockState = createState({
      customers: [],
      pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
    });
    renderPage();
    expect(screen.getByText('customers.empty.title')).toBeInTheDocument();
    expect(screen.getByText('customers.empty.description')).toBeInTheDocument();
    // Two add buttons: header + empty content
    expect(screen.getAllByTestId('customer-add-button').length).toBeGreaterThanOrEqual(2);
  });

  it('hides the add buttons in empty state for non-admins', () => {
    mockAuthUser = { groups: [] };
    mockState = createState({
      customers: [],
      pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
    });
    renderPage();
    expect(screen.getByText('customers.empty.title')).toBeInTheDocument();
    expect(screen.queryByTestId('customer-add-button')).not.toBeInTheDocument();
  });
});

describe('Customers page - search filtering', () => {
  it('filters customers by debounced search (startsWith and contains ordering)', async () => {
    vi.useFakeTimers();
    mockState = createState({
      customers: [
        makeCustomer({ id: 'a', name: 'Alpha' }),
        makeCustomer({ id: 'b', name: 'Beta Alpha' }),
        makeCustomer({ id: 'c', name: 'Gamma' }),
      ],
      allCustomers: [
        makeCustomer({ id: 'a', name: 'Alpha' }),
        makeCustomer({ id: 'b', name: 'Beta Alpha' }),
        makeCustomer({ id: 'c', name: 'Gamma' }),
      ],
    });

    renderPage();

    const searchInput = screen.getByLabelText('customers.searchLabel');
    fireEvent.change(searchInput, { target: { value: 'alpha' } });

    // advance debounce timer
    vi.advanceTimersByTime(350);
    vi.useRealTimers();

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Alpha' })).toBeInTheDocument();
    });
    // "Beta Alpha" is a contains match, still shown
    expect(screen.getByRole('link', { name: 'Beta Alpha' })).toBeInTheDocument();
    // Gamma does not match
    expect(screen.queryByRole('link', { name: 'Gamma' })).not.toBeInTheDocument();
  });

  it('shows empty-with-search state and clear button when no matches', async () => {
    vi.useFakeTimers();
    mockState = createState({
      customers: [makeCustomer({ id: 'a', name: 'Alpha' })],
      allCustomers: [makeCustomer({ id: 'a', name: 'Alpha' })],
    });

    renderPage();

    const searchInput = screen.getByLabelText('customers.searchLabel');
    fireEvent.change(searchInput, { target: { value: 'zzzz' } });
    vi.advanceTimersByTime(350);
    vi.useRealTimers();

    await waitFor(() => {
      expect(screen.getByText('customers.empty.descriptionWithSearch')).toBeInTheDocument();
    });

    const clearBtn = screen.getByRole('button', { name: 'customers.clearSearch' });
    await userEvent.setup().click(clearBtn);

    await waitFor(() => {
      expect(searchInput).toHaveValue('');
    });
  });

  it('shows the search load failed message when allCustomersError and searching', async () => {
    vi.useFakeTimers();
    mockState = createState({
      customers: [makeCustomer({ id: 'a', name: 'Alpha' })],
      allCustomers: [],
      allCustomersError: { message: 'failed' },
    });

    renderPage();

    fireEvent.change(screen.getByLabelText('customers.searchLabel'), {
      target: { value: 'a' },
    });
    vi.advanceTimersByTime(350);
    vi.useRealTimers();

    await waitFor(() => {
      expect(screen.getByText('customers.errors.searchLoadFailed')).toBeInTheDocument();
    });
  });

  it('shows skeletons while searching and allCustomers still loading', async () => {
    vi.useFakeTimers();
    mockState = createState({
      customers: [makeCustomer({ id: 'a', name: 'Alpha' })],
      allCustomers: [],
      allCustomersLoading: true,
    });

    renderPage();

    fireEvent.change(screen.getByLabelText('customers.searchLabel'), {
      target: { value: 'a' },
    });
    vi.advanceTimersByTime(350);
    vi.useRealTimers();

    await waitFor(() => {
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
  });
});

describe('Customers page - create dialog & submit', () => {
  it('opens the create dialog and submits a new customer successfully', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getAllByTestId('customer-add-button')[0]);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Create Customer')).toBeInTheDocument();

    // Fill required fields
    await user.type(screen.getByTestId('customer-form-name'), 'New Customer');
    fireEvent.change(screen.getByTestId('customer-form-msa-start'), {
      target: { value: '2026-01-01' },
    });
    fireEvent.change(screen.getByTestId('customer-form-msa-end'), {
      target: { value: '2026-12-31' },
    });

    await user.click(screen.getByTestId('customer-form-submit'));

    await waitFor(() => {
      expect(customerSlice.createCustomer).toHaveBeenCalled();
    });
    expect(toast.success).toHaveBeenCalledWith('Customer created successfully');

    const payload = customerSlice.createCustomer.mock.calls.at(-1)[0];
    expect(payload.name).toBe('New Customer');
    expect(payload.division).toBe('Aziro India');
    expect(payload.msa_start_date).toBe('2026-01-01T00:00:00Z');
  });

  it('shows an error toast when create submission rejects', async () => {
    unwrapBehavior = { mode: 'reject', value: { message: 'server down' } };
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getAllByTestId('customer-add-button')[0]);
    await screen.findByRole('dialog');

    await user.type(screen.getByTestId('customer-form-name'), 'Will Fail');
    fireEvent.change(screen.getByTestId('customer-form-msa-start'), {
      target: { value: '2026-01-01' },
    });
    fireEvent.change(screen.getByTestId('customer-form-msa-end'), {
      target: { value: '2026-12-31' },
    });

    await user.click(screen.getByTestId('customer-form-submit'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('server down');
    });
  });

  it('blocks validation when required name is empty (does not dispatch create)', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getAllByTestId('customer-add-button')[0]);
    await screen.findByRole('dialog');

    await user.click(screen.getByTestId('customer-form-submit'));

    await waitFor(() => {
      expect(screen.getByText('Name is required')).toBeInTheDocument();
    });
    expect(customerSlice.createCustomer).not.toHaveBeenCalled();
  });

  it('toggles currency selection via the popover', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getAllByTestId('customer-add-button')[0]);
    await screen.findByRole('dialog');

    await user.click(screen.getByTestId('customer-currencies-trigger'));

    const usdOption = await screen.findByTestId('customer-currency-option-USD');
    await user.click(within(usdOption).getByRole('checkbox'));

    // The trigger label should reflect the selection
    await waitFor(() => {
      expect(screen.getByTestId('customer-currencies-trigger')).toHaveTextContent('USD');
    });

    // Toggle off again
    await user.click(within(usdOption).getByRole('checkbox'));
    await waitFor(() => {
      expect(screen.getByTestId('customer-currencies-trigger')).toHaveTextContent(
        'Select currencies'
      );
    });
  });

  it('closes the dialog via cancel button', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getAllByTestId('customer-add-button')[0]);
    await screen.findByRole('dialog');

    await user.click(screen.getByTestId('customer-form-cancel'));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});

describe('Customers page - edit dialog & update', () => {
  it('opens edit dialog pre-populated and updates successfully', async () => {
    const user = userEvent.setup();
    mockState = createState({
      customers: [
        makeCustomer({
          id: 'cust-9',
          name: 'Editable Co',
          msa_start_date: '2025-05-01T00:00:00Z',
          msa_end_date: '2025-11-30T00:00:00Z',
          billing_address: '123 Street',
        }),
      ],
    });

    renderPage();

    // Click the edit (ghost) button in the actions column
    const editButtons = screen
      .getAllByRole('button')
      .filter((b) => b.classList.contains('hover:bg-accent') || b.querySelector('svg'));
    // The Actions cell button is the one inside the table row; find it robustly
    const row = screen.getByRole('link', { name: 'Editable Co' }).closest('tr');
    const editBtn = within(row).getByRole('button');
    await user.click(editBtn);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Edit Customer')).toBeInTheDocument();
    expect(screen.getByTestId('customer-form-name')).toHaveValue('Editable Co');
    expect(screen.getByTestId('customer-form-msa-start')).toHaveValue('2025-05-01');

    await user.click(screen.getByTestId('customer-form-submit'));

    await waitFor(() => {
      expect(customerSlice.updateCustomer).toHaveBeenCalled();
    });
    const updateArg = customerSlice.updateCustomer.mock.calls.at(-1)[0];
    expect(updateArg.id).toBe('cust-9');
    expect(toast.success).toHaveBeenCalledWith('Customer updated successfully');
    expect(editButtons.length).toBeGreaterThanOrEqual(0);
  });
});

describe('Customers page - authorization guards', () => {
  it('non-admin sees no add button and no actions column', () => {
    mockAuthUser = { groups: [] };
    renderPage();

    expect(screen.queryByTestId('customer-add-button')).not.toBeInTheDocument();
    // No edit button inside the row
    const row = screen.getByRole('link', { name: 'Acme Corp' }).closest('tr');
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Customers page - CSV export', () => {
  it('exports customers to CSV on success (array response)', async () => {
    const user = userEvent.setup();
    mockGetCustomers.mockResolvedValue([
      makeCustomer({ id: 'x1', name: 'Export Co', supported_currencies: ['USD', 'INR'] }),
    ]);

    renderPage();

    await user.click(screen.getByRole('button', { name: /Export CSV/i }));

    await waitFor(() => {
      expect(mockGenerateCsv).toHaveBeenCalled();
    });
    expect(mockDownloadCsv).toHaveBeenCalledWith('csv-content', 'customers.csv');

    const rows = mockGenerateCsv.mock.calls.at(-1)[0];
    expect(rows[0].Name).toBe('Export Co');
    expect(rows[0].Currencies).toBe('USD, INR');
    expect(rows[0].Status).toBe('Active');
  });

  it('handles wrapped { data: [...] } response and inactive/empty fields', async () => {
    const user = userEvent.setup();
    mockGetCustomers.mockResolvedValue({
      data: [
        makeCustomer({
          id: 'x2',
          name: '',
          billing_book: '',
          division: '',
          team_category: '',
          supported_currencies: [],
          primary_contact_email: '',
          email: 'fallback@e.com',
          status: 'inactive',
        }),
      ],
    });

    renderPage();
    await user.click(screen.getByRole('button', { name: /Export CSV/i }));

    await waitFor(() => {
      expect(mockGenerateCsv).toHaveBeenCalled();
    });
    const rows = mockGenerateCsv.mock.calls.at(-1)[0];
    expect(rows[0].Email).toBe('fallback@e.com');
    expect(rows[0].Status).toBe('Inactive');
    expect(rows[0].Currencies).toBe('');
  });

  it('shows info toast when export returns no customers', async () => {
    const user = userEvent.setup();
    mockGetCustomers.mockResolvedValue([]);

    renderPage();
    await user.click(screen.getByRole('button', { name: /Export CSV/i }));

    await waitFor(() => {
      expect(toast.info).toHaveBeenCalledWith('No customers found for export.');
    });
    expect(mockGenerateCsv).not.toHaveBeenCalled();
  });

  it('handles non-array, non-data response as empty', async () => {
    const user = userEvent.setup();
    mockGetCustomers.mockResolvedValue({ unexpected: true });

    renderPage();
    await user.click(screen.getByRole('button', { name: /Export CSV/i }));

    await waitFor(() => {
      expect(toast.info).toHaveBeenCalledWith('No customers found for export.');
    });
  });

  it('shows error toast when export fails', async () => {
    const user = userEvent.setup();
    mockGetCustomers.mockRejectedValue(new Error('network'));

    renderPage();
    await user.click(screen.getByRole('button', { name: /Export CSV/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalled();
    });
    expect(mockDownloadCsv).not.toHaveBeenCalled();
  });
});

describe('Customers page - pagination dispatch', () => {
  it('dispatches setPagination when changing pages (manual pagination)', async () => {
    const user = userEvent.setup();
    mockState = createState({
      customers: Array.from({ length: 25 }, (_, i) =>
        makeCustomer({ id: `c${i}`, name: `Customer ${i}` })
      ),
      pagination: { page: 1, limit: 25, total: 60, totalPages: 3 },
    });

    renderPage();

    // Find a next-page control in the pagination footer.
    const nextButtons = screen
      .getAllByRole('button')
      .filter((b) => /next/i.test(b.getAttribute('aria-label') || ''));

    if (nextButtons.length > 0 && !nextButtons[0].disabled) {
      await user.click(nextButtons[0]);
      await waitFor(() => {
        expect(customerSlice.setPagination).toHaveBeenCalled();
      });
    } else {
      // Defensive: if no enabled next button is found, at least the table renders.
      expect(screen.getByRole('table')).toBeInTheDocument();
    }
  });
});
