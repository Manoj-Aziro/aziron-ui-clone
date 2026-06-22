import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { toast } from 'sonner';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ unwrap: () => Promise.resolve({ id: 'inv-1' }) })),
  navigate: vi.fn(),
  getProjects: vi.fn(),
  state: {
    customer: {
      allCustomers: [
        { id: 'c1', name: 'Acme', supported_currencies: ['INR', 'USD'] },
      ],
    },
    project: {
      allProjects: [
        { id: 'pr1', name: 'Proj A', customer_id: 'c1', gst_applicable: true, gst_percentage: 18 },
      ],
    },
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, opts) => (opts?.defaultValue ?? k) }),
}));

vi.mock('sonner', () => ({
  toast: { info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  createInvoice: vi.fn((payload) => ({ type: 'invoice/create', payload })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchAllProjects: vi.fn(() => ({ type: 'project/fetchAll' })),
}));

vi.mock('@/redux/slices/currencySlice', () => ({
  fetchCurrencyRates: vi.fn(() => ({ type: 'currency/fetchRates' })),
  fetchCurrencyRate: vi.fn((args) => ({ type: 'currency/fetchRate', payload: args })),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getProjects: (...args) => mocks.getProjects(...args),
}));

vi.mock('@/lib/getErrorMessage', () => ({
  getErrorMessage: (e, fb) => fb,
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount }) => <span>{amount}</span>,
}));

vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options }) => (
    <select
      data-testid="entity-select"
      value={value ?? ''}
      onChange={(e) => onValueChange(e.target.value)}
    >
      <option value="">--</option>
      {(options ?? []).map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));

// Avoid the real InvoiceDetail chunk being loaded via dynamic import.
vi.mock('@/pages/invoice/InvoiceDetail', () => ({ default: () => null }));

import InvoiceCreate from '../InvoiceCreate';

describe('InvoiceCreate', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset();
    mocks.dispatch.mockImplementation(() => ({ unwrap: () => Promise.resolve({ id: 'inv-1' }) }));
    mocks.navigate.mockClear();
    mocks.getProjects.mockReset();
    toast.error.mockClear();
    toast.success.mockClear();
    mocks.state.customer.allCustomers = [
      { id: 'c1', name: 'Acme', supported_currencies: ['INR', 'USD'] },
    ];
    mocks.state.project.allProjects = [
      { id: 'pr1', name: 'Proj A', customer_id: 'c1', gst_applicable: true, gst_percentage: 18 },
    ];
    mocks.getProjects.mockResolvedValue({ data: mocks.state.project.allProjects });
  });

  it('renders step 1 with the heading and basic info fields', async () => {
    render(<InvoiceCreate />);
    expect(screen.getByTestId('create-invoice-heading')).toBeTruthy();
    expect(screen.getByTestId('invoice-step-title')).toBeTruthy();
  });

  it('dispatches initial data fetches on mount', () => {
    render(<InvoiceCreate />);
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('navigates back to the list when back button is clicked', () => {
    render(<InvoiceCreate />);
    fireEvent.click(screen.getByRole('button', { name: /create.backToList/ }));
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/list');
  });

  it('renders progress steps for all four steps', () => {
    render(<InvoiceCreate />);
    expect(screen.getAllByText('create.steps.basicInfo.title').length).toBeGreaterThan(0);
    expect(screen.getByText('create.steps.financialDetails.title')).toBeTruthy();
    expect(screen.getByText('create.steps.review.title')).toBeTruthy();
    expect(screen.getByText('create.steps.confirmation.title')).toBeTruthy();
  });

  it('disables the Back button on the first step', () => {
    render(<InvoiceCreate />);
    const backBtn = screen.getByRole('button', { name: /create.navigation.back/ });
    expect(backBtn).toBeDisabled();
  });

  it('fetches customer projects when a customer is selected', async () => {
    render(<InvoiceCreate />);
    const selects = screen.getAllByTestId('entity-select');
    fireEvent.change(selects[0], { target: { value: 'c1' } });
    await waitFor(() => expect(mocks.getProjects).toHaveBeenCalledWith({ customer_id: 'c1' }));
  });

  it('walks through all steps and submits the invoice', async () => {
    mocks.state.customer.allCustomers = [
      { id: 'c1', name: 'Acme', supported_currencies: ['USD'] },
    ];
    render(<InvoiceCreate />);

    // Step 1: fill required fields
    fireEvent.change(screen.getByPlaceholderText('create.fields.invoiceNumber.placeholder'), {
      target: { value: 'INV-100' },
    });
    const selects = screen.getAllByTestId('entity-select');
    fireEvent.change(selects[0], { target: { value: 'c1' } });
    await waitFor(() => expect(mocks.getProjects).toHaveBeenCalled());
    // project select now has the project option
    const projectSelects = screen.getAllByTestId('entity-select');
    fireEvent.change(projectSelects[1], { target: { value: 'pr1' } });

    // Next -> Step 2
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.next/ }));
    await screen.findByText('create.steps.financialDetails.title');

    // Step 2: gross revenue
    fireEvent.change(screen.getByPlaceholderText('create.fields.grossRevenue.placeholder'), {
      target: { value: '1000' },
    });

    // Next -> Step 3 (review)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /create.navigation.next/ })).not.toBeDisabled()
    );
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.next/ }));
    await screen.findByText('create.review.title');

    // Proceed to confirmation -> Step 4
    fireEvent.click(
      screen.getByRole('button', { name: /create.navigation.proceedToConfirmation/ })
    );
    await screen.findByText('create.confirmation.title');

    // Check the confirmation checkbox then submit
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.createInvoice/ }));

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
  });

  it('fetches a conversion rate for a non-USD currency', async () => {
    // dispatch for fetchCurrencyRate must return an unwrappable promise
    mocks.dispatch.mockImplementation((action) => {
      if (action?.type === 'currency/fetchRate') {
        return { unwrap: () => Promise.resolve({ data: { conversion_rate: 80 } }) };
      }
      return { unwrap: () => Promise.resolve({ id: 'inv-1' }) };
    });
    mocks.state.customer.allCustomers = [
      { id: 'c1', name: 'Acme', supported_currencies: ['INR'] },
    ];
    render(<InvoiceCreate />);
    const selects = screen.getAllByTestId('entity-select');
    fireEvent.change(selects[0], { target: { value: 'c1' } });
    await waitFor(() =>
      expect(
        mocks.dispatch.mock.calls.some(([a]) => a?.type === 'currency/fetchRate')
      ).toBe(true)
    );
  });

  it('shows an error toast when invoice creation fails', async () => {
    mocks.dispatch.mockImplementation(() => ({
      unwrap: () => Promise.reject(new Error('create failed')),
    }));
    mocks.state.customer.allCustomers = [
      { id: 'c1', name: 'Acme', supported_currencies: ['USD'] },
    ];
    render(<InvoiceCreate />);
    fireEvent.change(screen.getByPlaceholderText('create.fields.invoiceNumber.placeholder'), {
      target: { value: 'INV-ERR' },
    });
    fireEvent.change(screen.getAllByTestId('entity-select')[0], { target: { value: 'c1' } });
    await waitFor(() => expect(mocks.getProjects).toHaveBeenCalled());
    fireEvent.change(screen.getAllByTestId('entity-select')[1], { target: { value: 'pr1' } });
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.next/ }));
    await screen.findByText('create.steps.financialDetails.title');
    fireEvent.change(screen.getByPlaceholderText('create.fields.grossRevenue.placeholder'), {
      target: { value: '500' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.next/ }));
    await screen.findByText('create.review.title');
    fireEvent.click(
      screen.getByRole('button', { name: /create.navigation.proceedToConfirmation/ })
    );
    await screen.findByText('create.confirmation.title');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.createInvoice/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });

  it('stays on step 1 when required fields are missing on Next', async () => {
    render(<InvoiceCreate />);
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.next/ }));
    // Validation fails so the step title for step 1 is still shown.
    await waitFor(() => {
      expect(screen.getByTestId('invoice-step-title')).toBeTruthy();
    });
    // Financial details (step 2) heading should not be the active step content.
    expect(screen.queryByPlaceholderText('create.fields.grossRevenue.placeholder')).toBeNull();
  });

  it('navigates to the list and warns when the created invoice has no id', async () => {
    mocks.dispatch.mockImplementation((action) => {
      if (action?.type === 'invoice/create') {
        // No id on the result triggers the createdButMissingId branch.
        return { unwrap: () => Promise.resolve({}) };
      }
      return { unwrap: () => Promise.resolve({ id: 'inv-1' }) };
    });
    mocks.state.customer.allCustomers = [
      { id: 'c1', name: 'Acme', supported_currencies: ['USD'] },
    ];
    render(<InvoiceCreate />);
    fireEvent.change(screen.getByPlaceholderText('create.fields.invoiceNumber.placeholder'), {
      target: { value: 'INV-NOID' },
    });
    fireEvent.change(screen.getAllByTestId('entity-select')[0], { target: { value: 'c1' } });
    await waitFor(() => expect(mocks.getProjects).toHaveBeenCalled());
    fireEvent.change(screen.getAllByTestId('entity-select')[1], { target: { value: 'pr1' } });
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.next/ }));
    await screen.findByText('create.steps.financialDetails.title');
    fireEvent.change(screen.getByPlaceholderText('create.fields.grossRevenue.placeholder'), {
      target: { value: '750' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.next/ }));
    await screen.findByText('create.review.title');
    fireEvent.click(
      screen.getByRole('button', { name: /create.navigation.proceedToConfirmation/ })
    );
    await screen.findByText('create.confirmation.title');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.createInvoice/ }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/invoices/list'));
    expect(toast.success).toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });

  it('can navigate back from step 2 to step 1', async () => {
    mocks.state.customer.allCustomers = [
      { id: 'c1', name: 'Acme', supported_currencies: ['USD'] },
    ];
    render(<InvoiceCreate />);
    fireEvent.change(screen.getByPlaceholderText('create.fields.invoiceNumber.placeholder'), {
      target: { value: 'INV-200' },
    });
    const selects = screen.getAllByTestId('entity-select');
    fireEvent.change(selects[0], { target: { value: 'c1' } });
    await waitFor(() => expect(mocks.getProjects).toHaveBeenCalled());
    fireEvent.change(screen.getAllByTestId('entity-select')[1], { target: { value: 'pr1' } });
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.next/ }));
    await screen.findByText('create.steps.financialDetails.title');
    fireEvent.click(screen.getByRole('button', { name: /create.navigation.back/ }));
    expect(screen.getByTestId('invoice-step-title')).toBeTruthy();
  });
});
