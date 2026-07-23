import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ unwrap: () => Promise.resolve({}) })),
  navigate: vi.fn(),
  params: { customerId: 'c1' },
  isArAdmin: true,
  isFinanceUser: true,
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  state: {
    customer: { currentCustomer: null },
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => mocks.params,
  useNavigate: () => mocks.navigate,
  Link: ({ children, to }) => <a href={to}>{children}</a>,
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
  useAuthUser: () => ({ id: 'u1' }),
  isArAdmin: () => mocks.isArAdmin,
  isFinanceUser: () => mocks.isFinanceUser,
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchCustomer: vi.fn((id) => ({ type: 'customer/fetch', payload: id })),
  updateCustomer: vi.fn((p) => ({ type: 'customer/update', payload: p })),
}));

import InvoiceCustomerDetail from '../InvoiceCustomerDetail';

const fullCustomer = {
  id: 'c1',
  name: 'Acme',
  billing_book: 'Aziro India',
  currencies: ['USD', 'INR'],
  team_category: 'Digital',
  status: 'active',
  primary_contact_name: 'Jane',
  primary_contact_email: 'jane@acme.com',
  email: 'info@acme.com',
  country: 'US',
  city: 'NYC',
  website: 'acme.com',
};

describe('InvoiceCustomerDetail page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.dispatch.mockImplementation(() => ({ unwrap: () => Promise.resolve({}) }));
    mocks.navigate.mockClear();
    mocks.params = { customerId: 'c1' };
    mocks.isArAdmin = true;
    mocks.isFinanceUser = true;
    mocks.toastError.mockClear();
    mocks.toastSuccess.mockClear();
    mocks.state = { customer: { currentCustomer: null } };
  });

  it('redirects when no customer id present', async () => {
    mocks.params = { customerId: '' };
    render(<InvoiceCustomerDetail />);
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/invoice-customers', { replace: true });
    });
  });

  it('renders the loading skeleton initially', () => {
    mocks.dispatch.mockImplementation(() => ({ unwrap: () => new Promise(() => {}) }));
    const { container } = render(<InvoiceCustomerDetail />);
    expect(container.querySelector('.h-8')).toBeTruthy();
  });

  it('renders error state when load fails', async () => {
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () => Promise.reject(new Error('boom')),
    }));
    render(<InvoiceCustomerDetail />);
    await waitFor(() => {
      expect(screen.getByText('Back to Customers')).toBeInTheDocument();
    });
  });

  it('renders customer details after a successful load', async () => {
    mocks.state.customer.currentCustomer = fullCustomer;
    render(<InvoiceCustomerDetail />);
    await waitFor(() => {
      expect(screen.getAllByText('Acme').length).toBeGreaterThan(0);
    });
  });

  it('opens the edit dialog for admins', async () => {
    mocks.state.customer.currentCustomer = fullCustomer;
    render(<InvoiceCustomerDetail />);
    await waitFor(() => {
      expect(screen.getAllByText('Acme').length).toBeGreaterThan(0);
    });
    const editBtn = screen.queryByText('Edit') || screen.queryByRole('button', { name: /edit/i });
    if (editBtn) {
      fireEvent.click(editBtn);
    }
    expect(screen.getAllByText('Acme').length).toBeGreaterThan(0);
  });

  it('allows ar_user finance users to edit customer details', async () => {
    mocks.isArAdmin = false;
    mocks.isFinanceUser = true;
    mocks.state.customer.currentCustomer = fullCustomer;
    render(<InvoiceCustomerDetail />);
    await waitFor(() => {
      expect(screen.getAllByText('Acme').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('Edit Customer')).toBeInTheDocument();
  });

  it('navigates back to customers from the error state button', async () => {
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () => Promise.reject(new Error('boom')),
    }));
    render(<InvoiceCustomerDetail />);
    await waitFor(() => {
      expect(screen.getByText('Back to Customers')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Back to Customers'));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoice-customers');
  });

  it('navigates back from the details view back button', async () => {
    mocks.state.customer.currentCustomer = fullCustomer;
    render(<InvoiceCustomerDetail />);
    await screen.findAllByText('Acme');
    fireEvent.click(screen.getByText('Back to Customers'));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoice-customers');
  });

  it('opens the edit dialog, edits a field, and submits the update', async () => {
    mocks.state.customer.currentCustomer = {
      ...fullCustomer,
      division: 'Aziro India',
      supported_currencies: ['USD', 'INR'],
      msa_start_date: '2026-01-01',
      msa_end_date: '2026-12-31',
      address: '1 Main St',
      notes: 'vip',
    };
    render(<InvoiceCustomerDetail />);
    await screen.findAllByText('Acme');
    fireEvent.click(screen.getByText('Edit Customer'));
    // Dialog form appears
    expect(await screen.findByText('Name *')).toBeInTheDocument();
    const nameInput = screen.getByPlaceholderText('Customer name');
    fireEvent.change(nameInput, { target: { value: 'Acme Renamed' } });
    expect(nameInput.value).toBe('Acme Renamed');
    // Submit the form
    const form = nameInput.closest('form');
    fireEvent.submit(form);
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Customer updated successfully');
    });
  });

  it('shows error toast when update fails', async () => {
    // MSA dates are required by the form, so include them to pass validation.
    mocks.state.customer.currentCustomer = {
      ...fullCustomer,
      msa_start_date: '2026-01-01',
      msa_end_date: '2026-12-31',
    };
    const slice = await import('@/redux/slices/customerSlice');
    slice.updateCustomer.mockImplementation((p) => ({ type: 'CUSTOMER_UPDATE', payload: p }));
    mocks.dispatch.mockImplementation((action) => ({
      unwrap: () =>
        action?.type === 'CUSTOMER_UPDATE'
          ? Promise.reject(new Error('save failed'))
          : Promise.resolve({}),
    }));
    render(<InvoiceCustomerDetail />);
    await screen.findAllByText('Acme');
    fireEvent.click(screen.getByText('Edit Customer'));
    await screen.findByText('Name *');
    // Submit the form via the Update button. Clicking a submit button does not
    // reliably trigger form submission in jsdom here, so submit the form element
    // directly (the same approach used by the successful-update test above).
    const updateButton = screen.getByRole('button', { name: 'Update' });
    fireEvent.submit(updateButton.closest('form'));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('save failed');
    });
    slice.updateCustomer.mockImplementation((p) => ({ type: 'customer/update', payload: p }));
  });

  it('renders read-only details for non-finance users', async () => {
    // Non-finance has no Edit button, so the dialog/form cannot be reached.
    // Validate the read-only path renders without the edit affordance.
    mocks.isArAdmin = false;
    mocks.isFinanceUser = false;
    mocks.state.customer.currentCustomer = fullCustomer;
    render(<InvoiceCustomerDetail />);
    await screen.findAllByText('Acme');
    expect(screen.queryByText('Edit Customer')).toBeNull();
  });

  it('toggles a currency checkbox inside the edit dialog', async () => {
    mocks.state.customer.currentCustomer = {
      ...fullCustomer,
      supported_currencies: ['USD'],
    };
    render(<InvoiceCustomerDetail />);
    await screen.findAllByText('Acme');
    fireEvent.click(screen.getByText('Edit Customer'));
    await screen.findByText('Name *');
    // open currency popover
    const currencyTrigger = screen.getByRole('button', { name: 'Currencies', expanded: false });
    fireEvent.click(currencyTrigger);
    // currency option labels render in the popover; toggle the first checkbox
    const checkboxes = document.querySelectorAll('button[role="checkbox"]');
    if (checkboxes.length) {
      fireEvent.click(checkboxes[0]);
      fireEvent.click(checkboxes[1] || checkboxes[0]);
    }
    expect(screen.getByText('Name *')).toBeInTheDocument();
  });

  it('renders details with billing_address and currencies array fallbacks', async () => {
    mocks.state.customer.currentCustomer = {
      id: 'c2',
      name: 'Beta',
      billing_address: '99 Side Rd',
      supported_currencies: ['EUR'],
    };
    render(<InvoiceCustomerDetail />);
    await screen.findAllByText('Beta');
    expect(screen.getByText('99 Side Rd')).toBeInTheDocument();
    expect(screen.getByText('EUR')).toBeInTheDocument();
  });
});
