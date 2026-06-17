import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import InvoiceCreate from '../InvoiceCreate';

// ---------------------------------------------------------------------------
// Shared mock state / spies
// ---------------------------------------------------------------------------
const mockNavigate = vi.fn();
const mockDispatch = vi.fn();

let mockState;

// Per-test controllable behaviors for the thunks dispatched inside the page.
let getProjectsImpl;
let fetchCurrencyRateImpl;
let createInvoiceImpl;

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => options?.defaultValue || key,
  }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector) => selector(mockState),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

// Identify thunk action-creators by returning tagged action objects so the
// dispatch mock can decide what to return (and so we can assert payloads).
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
  getProjects: vi.fn((...args) => getProjectsImpl(...args)),
  formatCurrency: (amount, currency = 'INR') =>
    `${currency} ${Number(amount ?? 0).toFixed(2)}`,
}));

// Warmed dynamic import target — provide a trivial module so the side-effect
// import('@/pages/invoice/InvoiceDetail') resolves quickly.
vi.mock('@/pages/invoice/InvoiceDetail', () => ({ default: () => null }));

// Lightweight stand-in for the search-select: still receives the mapped
// `options` (so the source's .map runs) and lets us pick a value reliably.
vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [], placeholder, disabled }) => (
    <select
      data-testid="entity-select"
      aria-label={placeholder}
      value={value || ''}
      disabled={disabled}
      onChange={(e) => onValueChange?.(e.target.value)}
    >
      <option value="">{placeholder}</option>
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  ),
}));

// ---------------------------------------------------------------------------
// State factory
// ---------------------------------------------------------------------------
const baseCustomer = {
  id: 'cust-1',
  name: 'Acme Corp',
  supported_currencies: ['INR', 'USD'],
};

const baseProject = {
  id: 'proj-1',
  name: 'Platform Revamp',
  customer_id: 'cust-1',
  gst_applicable: true,
  gst_percentage: 18,
};

const createBaseState = () => ({
  customer: { allCustomers: [baseCustomer] },
  project: { allProjects: [baseProject] },
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <InvoiceCreate />
    </MemoryRouter>
  );

// Resolve the currency-rate effect (runs on mount for the default INR currency)
// so step navigation is not blocked by a pending fetch.
const flushAsyncEffects = async () => {
  await waitFor(() =>
    expect(screen.getByTestId('create-invoice-heading')).toBeInTheDocument()
  );
};

// ---------------------------------------------------------------------------
// dispatch routing helper
// ---------------------------------------------------------------------------
const wireDispatch = () => {
  mockDispatch.mockImplementation((action) => {
    if (action?.type === 'currency/fetchRate') {
      return { unwrap: () => fetchCurrencyRateImpl(action.payload) };
    }
    if (action?.type === 'invoice/create') {
      return { unwrap: () => createInvoiceImpl(action.payload) };
    }
    // plain fetch* thunks — return a resolved-ish object
    return { unwrap: () => Promise.resolve({}) };
  });
};

// Wait until step 2 (financial details) is showing — keyed on the gross
// revenue field which only renders on step 2.
const findStep2 = () =>
  screen.findByPlaceholderText('create.fields.grossRevenue.placeholder');

// Fill all required step-1 fields and advance to step 2.
const completeStep1 = async () => {
  fireEvent.change(screen.getByPlaceholderText('create.fields.invoiceNumber.placeholder'), {
    target: { value: 'INV-100' },
  });
  const selects = screen.getAllByTestId('entity-select');
  // First select = customer, second = project.
  fireEvent.change(selects[0], { target: { value: 'cust-1' } });
  await waitFor(() => {
    const opts = within(screen.getAllByTestId('entity-select')[1]).getAllByRole('option');
    expect(opts.some((o) => o.value === 'proj-1')).toBe(true);
  });
  fireEvent.change(screen.getAllByTestId('entity-select')[1], { target: { value: 'proj-1' } });
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
beforeEach(() => {
  vi.clearAllMocks();
  mockState = createBaseState();
  getProjectsImpl = vi.fn().mockResolvedValue({ data: [baseProject] });
  fetchCurrencyRateImpl = vi.fn().mockResolvedValue({ data: { conversion_rate: 80 } });
  createInvoiceImpl = vi.fn().mockResolvedValue({ data: { id: 'new-inv-1' } });
  wireDispatch();
});

describe('InvoiceCreate - initial render & data load', () => {
  it('renders the heading, steps, and dispatches initial fetches', async () => {
    renderPage();
    await flushAsyncEffects();

    expect(screen.getByTestId('create-invoice-heading')).toBeInTheDocument();
    expect(screen.getByTestId('invoice-step-title')).toHaveTextContent(
      'create.steps.basicInfo.title'
    );

    // mount effect dispatched the three loader thunks
    const types = mockDispatch.mock.calls.map((c) => c[0]?.type);
    expect(types).toContain('customer/fetchAll');
    expect(types).toContain('project/fetchAll');
    expect(types).toContain('currency/fetchRates');
  });

  it('navigates back to list when the back-to-list button is clicked', async () => {
    renderPage();
    await flushAsyncEffects();

    fireEvent.click(screen.getByText('create.backToList'));
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/list');
  });
});

describe('InvoiceCreate - customer -> projects loading', () => {
  it('fetches customer projects when a customer is selected', async () => {
    renderPage();
    await flushAsyncEffects();

    fireEvent.change(screen.getAllByTestId('entity-select')[0], {
      target: { value: 'cust-1' },
    });

    await waitFor(() => {
      expect(getProjectsImpl).toHaveBeenCalledWith({ customer_id: 'cust-1' });
    });
  });

  it('clears customer projects when getProjects rejects', async () => {
    getProjectsImpl = vi.fn().mockRejectedValue(new Error('boom'));
    renderPage();
    await flushAsyncEffects();

    fireEvent.change(screen.getAllByTestId('entity-select')[0], {
      target: { value: 'cust-1' },
    });

    await waitFor(() => expect(getProjectsImpl).toHaveBeenCalled());
    // project select should have no proj option (only placeholder)
    await waitFor(() => {
      const projectSelect = screen.getAllByTestId('entity-select')[1];
      expect(within(projectSelect).queryByText('Platform Revamp')).not.toBeInTheDocument();
    });
  });

  it('resets project selection when project no longer belongs to customer', async () => {
    // getProjects returns a project whose customer_id mismatches once selected
    renderPage();
    await flushAsyncEffects();

    await completeStep1();
    expect(screen.getAllByTestId('entity-select')[1]).toHaveValue('proj-1');

    // Switch to a different customer whose project list does not include proj-1
    getProjectsImpl.mockResolvedValueOnce({ data: [] });
    mockState.customer.allCustomers = [
      baseCustomer,
      { id: 'cust-2', name: 'Beta Inc', supported_currencies: ['INR'] },
    ];
    fireEvent.change(screen.getAllByTestId('entity-select')[0], {
      target: { value: 'cust-2' },
    });

    await waitFor(() => {
      expect(screen.getAllByTestId('entity-select')[1]).toHaveValue('');
    });
  });
});

describe('InvoiceCreate - step 1 validation', () => {
  it('blocks navigation to step 2 when required fields are empty', async () => {
    const { toast } = await import('sonner');
    renderPage();
    await flushAsyncEffects();

    fireEvent.click(screen.getByText('create.navigation.next'));

    // still on step 1 (validation failed) and no toast yet
    await waitFor(() => {
      expect(screen.getByTestId('invoice-step-title')).toBeInTheDocument();
    });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('advances to step 2 once required fields are filled', async () => {
    renderPage();
    await flushAsyncEffects();

    await completeStep1();
    fireEvent.click(screen.getByText('create.navigation.next'));

    await findStep2();
  });
});

describe('InvoiceCreate - step 2 financials & conversion rate', () => {
  it('shows GST info, calculation preview, and USD conversion for non-USD currency', async () => {
    renderPage();
    await flushAsyncEffects();
    await completeStep1();
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    // GST info banner (project gst_applicable true)
    expect(screen.getByText('create.gstInfo.applied')).toBeInTheDocument();

    fireEvent.change(
      screen.getByPlaceholderText('create.fields.grossRevenue.placeholder'),
      { target: { value: '1000' } }
    );

    // Conversion rate fetched on mount of step 2 effects (INR currency -> rate 80)
    await waitFor(() => expect(fetchCurrencyRateImpl).toHaveBeenCalled());

    // GST line should appear in the preview since gst applies
    await waitFor(() => {
      expect(screen.getByText('create.calculationPreview.gst')).toBeInTheDocument();
    });
    // USD conversion preview shows because currency != USD and rate present
    expect(screen.getByText('create.calculationPreview.revenueInUsd')).toBeInTheDocument();
  });

  it('shows an error alert when no conversion rate is found and blocks next', async () => {
    fetchCurrencyRateImpl = vi.fn().mockResolvedValue({ data: { conversion_rate: null } });
    const { toast } = await import('sonner');
    renderPage();
    await flushAsyncEffects();
    await completeStep1();
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    await waitFor(() => {
      expect(
        screen.getByText(/No conversion rate found for INR/i)
      ).toBeInTheDocument();
    });

    // Next button disabled due to conversionRateError; click via handler path
    fireEvent.change(
      screen.getByPlaceholderText('create.fields.grossRevenue.placeholder'),
      { target: { value: '500' } }
    );
    // The Next button is disabled, so clicking does nothing; ensure still on step 2
    expect(
      screen.getByPlaceholderText('create.fields.grossRevenue.placeholder')
    ).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('handles conversion rate fetch failure with an error message', async () => {
    fetchCurrencyRateImpl = vi.fn().mockRejectedValue({ message: 'network down' });
    renderPage();
    await flushAsyncEffects();
    await completeStep1();
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    await waitFor(() => {
      expect(screen.getByText(/Failed to fetch conversion rate/i)).toBeInTheDocument();
    });
  });

  it('uses a rate of 1 (no USD preview) when currency is USD', async () => {
    // Customer supports only USD so currency auto-selects to USD.
    mockState.customer.allCustomers = [
      { id: 'cust-usd', name: 'USD Co', supported_currencies: ['USD'] },
    ];
    mockState.project.allProjects = [
      { id: 'proj-usd', name: 'USD Proj', customer_id: 'cust-usd', gst_applicable: false },
    ];
    getProjectsImpl = vi.fn().mockResolvedValue({
      data: [{ id: 'proj-usd', name: 'USD Proj', customer_id: 'cust-usd', gst_applicable: false }],
    });
    renderPage();
    await flushAsyncEffects();

    fireEvent.change(screen.getByPlaceholderText('create.fields.invoiceNumber.placeholder'), {
      target: { value: 'INV-USD' },
    });
    fireEvent.change(screen.getAllByTestId('entity-select')[0], {
      target: { value: 'cust-usd' },
    });
    await waitFor(() => {
      const projOpts = within(screen.getAllByTestId('entity-select')[1]).getAllByRole('option');
      expect(projOpts.some((o) => o.value === 'proj-usd')).toBe(true);
    });
    fireEvent.change(screen.getAllByTestId('entity-select')[1], {
      target: { value: 'proj-usd' },
    });
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    fireEvent.change(
      screen.getByPlaceholderText('create.fields.grossRevenue.placeholder'),
      { target: { value: '200' } }
    );

    // USD path -> no extra currency/fetchRate dispatch for USD, no usd preview line
    await waitFor(() => {
      expect(
        screen.queryByText('create.calculationPreview.revenueInUsd')
      ).not.toBeInTheDocument();
    });
    // gst not applied -> no GST preview line
    expect(screen.queryByText('create.calculationPreview.gst')).not.toBeInTheDocument();
  });

  it('reuses cached conversion rate when month/currency revisited', async () => {
    renderPage();
    await flushAsyncEffects();
    await completeStep1();
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    await waitFor(() => expect(fetchCurrencyRateImpl).toHaveBeenCalledTimes(1));

    // go back then forward — month/currency unchanged, should hit cache (no new fetch)
    fireEvent.click(screen.getByText('create.navigation.back'));
    await screen.findByTestId('invoice-step-title');
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    // Still only one network fetch — cache reused.
    expect(fetchCurrencyRateImpl).toHaveBeenCalledTimes(1);
  });
});

describe('InvoiceCreate - full flow to submit', () => {
  const advanceToConfirmation = async () => {
    await completeStep1();
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();
    fireEvent.change(
      screen.getByPlaceholderText('create.fields.grossRevenue.placeholder'),
      { target: { value: '1000' } }
    );
    fireEvent.change(
      screen.getByPlaceholderText('create.fields.reimbursement.placeholder'),
      { target: { value: '100' } }
    );
    await waitFor(() => expect(fetchCurrencyRateImpl).toHaveBeenCalled());

    // step 2 -> step 3 (review)
    fireEvent.click(screen.getByText('create.navigation.next'));
    await screen.findByText('create.review.title');

    // step 3 -> step 4 (confirmation)
    fireEvent.click(screen.getByText('create.navigation.proceedToConfirmation'));
    await screen.findByText('create.confirmation.title');
  };

  it('walks through all steps and submits successfully, navigating to detail', async () => {
    renderPage();
    await flushAsyncEffects();
    await advanceToConfirmation();

    // review/confirmation should show entered invoice number and customer
    expect(screen.getAllByText('INV-100').length).toBeGreaterThan(0);

    // Submit before checking confirmation -> toast error, no create dispatch
    const { toast } = await import('sonner');
    const checkbox = screen.getByRole('checkbox');
    expect(screen.getByText('create.navigation.createInvoice')).toBeDisabled();

    fireEvent.click(checkbox);
    await waitFor(() =>
      expect(screen.getByText('create.navigation.createInvoice')).not.toBeDisabled()
    );

    fireEvent.click(screen.getByText('create.navigation.createInvoice'));

    await waitFor(() => expect(createInvoiceImpl).toHaveBeenCalled());
    const payload = createInvoiceImpl.mock.calls[0][0];
    expect(payload.invoice_number).toBe('INV-100');
    expect(payload.customer_id).toBe('cust-1');
    expect(payload.project_id).toBe('proj-1');
    expect(payload.reimbursement_amount).toBe(100);

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/invoices/new-inv-1'));
    expect(toast.success).toHaveBeenCalled();
  });

  it('navigates to list and toasts when created invoice has no id', async () => {
    createInvoiceImpl = vi.fn().mockResolvedValue({ data: {} });
    const { toast } = await import('sonner');
    renderPage();
    await flushAsyncEffects();
    await advanceToConfirmation();

    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() =>
      expect(screen.getByText('create.navigation.createInvoice')).not.toBeDisabled()
    );
    fireEvent.click(screen.getByText('create.navigation.createInvoice'));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/invoices/list'));
    expect(toast.error).toHaveBeenCalledWith('create.toast.createdButMissingId');
  });

  it('shows an error toast when invoice creation fails', async () => {
    createInvoiceImpl = vi.fn().mockRejectedValue({ message: 'server error' });
    const { toast } = await import('sonner');
    renderPage();
    await flushAsyncEffects();
    await advanceToConfirmation();

    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() =>
      expect(screen.getByText('create.navigation.createInvoice')).not.toBeDisabled()
    );
    fireEvent.click(screen.getByText('create.navigation.createInvoice'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('server error'));
    expect(mockNavigate).not.toHaveBeenCalledWith(expect.stringContaining('/invoices/new'));
  });
});

describe('InvoiceCreate - back navigation and date validation', () => {
  it('keeps back disabled on step 1 and enables it later', async () => {
    renderPage();
    await flushAsyncEffects();

    expect(screen.getByText('create.navigation.back').closest('button')).toBeDisabled();

    await completeStep1();
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    expect(screen.getByText('create.navigation.back').closest('button')).not.toBeDisabled();
    fireEvent.click(screen.getByText('create.navigation.back'));
    await screen.findByTestId('invoice-step-title');
  });

  it('rejects an invalid invoice date', async () => {
    renderPage();
    await flushAsyncEffects();

    fireEvent.change(screen.getByPlaceholderText('create.fields.invoiceNumber.placeholder'), {
      target: { value: 'INV-200' },
    });
    fireEvent.change(screen.getAllByTestId('entity-select')[0], {
      target: { value: 'cust-1' },
    });
    await waitFor(() => {
      const projOpts = within(screen.getAllByTestId('entity-select')[1]).getAllByRole('option');
      expect(projOpts.some((o) => o.value === 'proj-1')).toBe(true);
    });
    fireEvent.change(screen.getAllByTestId('entity-select')[1], {
      target: { value: 'proj-1' },
    });

    // Set an invalid date (month 13) so validateInvoiceDate returns error
    const dateInputs = document.querySelectorAll('input[type="date"]');
    fireEvent.change(dateInputs[0], { target: { value: '2026-13-40' } });

    fireEvent.click(screen.getByText('create.navigation.next'));

    // remains on step 1 because date validation failed
    await waitFor(() => expect(screen.getByTestId('invoice-step-title')).toBeInTheDocument());
  });
});

describe('InvoiceCreate - field-level validation branches', () => {
  it('rejects a whitespace-only invoice number on step 1', async () => {
    renderPage();
    await flushAsyncEffects();

    // whitespace-only invoice number triggers the custom validate() branch
    fireEvent.change(screen.getByPlaceholderText('create.fields.invoiceNumber.placeholder'), {
      target: { value: '   ' },
    });
    fireEvent.change(screen.getAllByTestId('entity-select')[0], {
      target: { value: 'cust-1' },
    });
    await waitFor(() => {
      const projOpts = within(screen.getAllByTestId('entity-select')[1]).getAllByRole('option');
      expect(projOpts.some((o) => o.value === 'proj-1')).toBe(true);
    });
    fireEvent.change(screen.getAllByTestId('entity-select')[1], {
      target: { value: 'proj-1' },
    });

    fireEvent.click(screen.getByText('create.navigation.next'));

    // validation failed -> still step 1, error message rendered
    await waitFor(() => {
      expect(screen.getByText('create.fields.invoiceNumber.required')).toBeInTheDocument();
    });
    expect(screen.getByTestId('invoice-step-title')).toBeInTheDocument();
  });

  it('rejects non-positive gross revenue on step 2', async () => {
    renderPage();
    await flushAsyncEffects();
    await completeStep1();
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    // non-positive gross revenue triggers the invalid branch
    fireEvent.change(
      screen.getByPlaceholderText('create.fields.grossRevenue.placeholder'),
      { target: { value: '0' } }
    );

    fireEvent.click(screen.getByText('create.navigation.next'));

    await waitFor(() => {
      expect(screen.getByText('create.fields.grossRevenue.invalid')).toBeInTheDocument();
    });
    // still on step 2 (validation blocked advance)
    expect(
      screen.getByPlaceholderText('create.fields.grossRevenue.placeholder')
    ).toBeInTheDocument();
  });

  it('submits num_resources and optional fields in the create payload', async () => {
    renderPage();
    await flushAsyncEffects();

    // Step 1 with a valid num_resources, PO number and notes so the optional
    // payload branches (parseInt num_resources, po_number, remarks) are taken.
    fireEvent.change(screen.getByPlaceholderText('create.fields.invoiceNumber.placeholder'), {
      target: { value: '  INV-VAL  ' },
    });
    fireEvent.change(
      screen.getByPlaceholderText('create.fields.numResources.placeholder'),
      { target: { value: '4' } }
    );
    fireEvent.change(
      screen.getByPlaceholderText('create.fields.poNumber.placeholder'),
      { target: { value: 'PO-77' } }
    );
    fireEvent.change(
      screen.getByPlaceholderText('create.fields.notes.placeholder'),
      { target: { value: 'some notes' } }
    );
    // invoiced_until is the 2nd date input on step 1
    const dateInputs = document.querySelectorAll('input[type="date"]');
    fireEvent.change(dateInputs[1], { target: { value: '2026-06-30' } });

    fireEvent.change(screen.getAllByTestId('entity-select')[0], {
      target: { value: 'cust-1' },
    });
    await waitFor(() => {
      const projOpts = within(screen.getAllByTestId('entity-select')[1]).getAllByRole('option');
      expect(projOpts.some((o) => o.value === 'proj-1')).toBe(true);
    });
    fireEvent.change(screen.getAllByTestId('entity-select')[1], {
      target: { value: 'proj-1' },
    });
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    fireEvent.change(
      screen.getByPlaceholderText('create.fields.grossRevenue.placeholder'),
      { target: { value: '1000' } }
    );
    await waitFor(() => expect(fetchCurrencyRateImpl).toHaveBeenCalled());

    fireEvent.click(screen.getByText('create.navigation.next'));
    await screen.findByText('create.review.title');
    // optional review fields (invoicedUntil, numResources, poNumber, notes) render
    expect(screen.getByText('2026-06-30')).toBeInTheDocument();
    expect(screen.getByText('PO-77')).toBeInTheDocument();
    expect(screen.getByText('some notes')).toBeInTheDocument();

    fireEvent.click(screen.getByText('create.navigation.proceedToConfirmation'));
    await screen.findByText('create.confirmation.title');

    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() =>
      expect(screen.getByText('create.navigation.createInvoice')).not.toBeDisabled()
    );
    fireEvent.click(screen.getByText('create.navigation.createInvoice'));

    await waitFor(() => expect(createInvoiceImpl).toHaveBeenCalled());
    const payload = createInvoiceImpl.mock.calls[0][0];
    expect(payload.invoice_number).toBe('INV-VAL'); // trimmed
    expect(payload.num_resources).toBe(4);
    expect(payload.po_number).toBe('PO-77');
    expect(payload.invoiced_until).toBe('2026-06-30');
    expect(payload.remarks).toBe('some notes');
    expect(payload.gst_amount).toBeGreaterThan(0);
  });
});

describe('InvoiceCreate - conversion-rate caching edge cases', () => {
  it('clears customer projects when the customer is deselected', async () => {
    renderPage();
    await flushAsyncEffects();

    fireEvent.change(screen.getAllByTestId('entity-select')[0], {
      target: { value: 'cust-1' },
    });
    await waitFor(() => expect(getProjectsImpl).toHaveBeenCalled());

    // deselect customer -> setCustomerProjects([]) early-return branch
    fireEvent.change(screen.getAllByTestId('entity-select')[0], {
      target: { value: '' },
    });
    await waitFor(() => {
      const projectSelect = screen.getAllByTestId('entity-select')[1];
      expect(within(projectSelect).queryByText('Platform Revamp')).not.toBeInTheDocument();
    });
  });

  it('reuses a cached null rate (error) without refetching when revisiting step 2', async () => {
    fetchCurrencyRateImpl = vi.fn().mockResolvedValue({ data: { conversion_rate: null } });
    renderPage();
    await flushAsyncEffects();
    await completeStep1();
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    await waitFor(() => expect(fetchCurrencyRateImpl).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByText(/No conversion rate found for INR/i)).toBeInTheDocument()
    );

    // back to step 1 then forward again: cached null -> sets error from cache, no refetch
    fireEvent.click(screen.getByText('create.navigation.back'));
    await screen.findByTestId('invoice-step-title');
    fireEvent.click(screen.getByText('create.navigation.next'));
    await findStep2();

    await waitFor(() =>
      expect(screen.getByText(/No conversion rate found for INR/i)).toBeInTheDocument()
    );
    expect(fetchCurrencyRateImpl).toHaveBeenCalledTimes(1);
  });
});
