import { fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn((action) => action),
  navigate: vi.fn(),
  fetchReceivablesReport: vi.fn((params) => ({ type: 'report/fetchReceivables', payload: params })),
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
  fetchInvoices: vi.fn((params) => ({ type: 'invoice/fetch', payload: params })),
  setCurrency: vi.fn(),
  currency: 'USD',
  state: {
    report: { receivables: null, loading: false },
    customer: { allCustomers: [] },
    invoice: { invoices: [] },
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, opts) => opts?.defaultValue ?? k }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchReceivablesReport: (...args) => mocks.fetchReceivablesReport(...args),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: (...args) => mocks.fetchAllCustomers(...args),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoices: (...args) => mocks.fetchInvoices(...args),
}));

vi.mock('@/hooks/useCurrencyPreference', () => ({
  useCurrencyPreference: () => [mocks.currency, mocks.setCurrency],
}));

// Stub heavy/portal UI primitives so popover & accordion content render inline.
vi.mock('@/components/ui/popover', () => ({
  // Expose onOpenChange so tests can exercise handleOpenChange (open + close).
  Popover: ({ children, onOpenChange }) => (
    <div data-testid="popover">
      <button
        type="button"
        data-testid="popover-open"
        onClick={() => onOpenChange?.(true)}
      >
        open
      </button>
      <button
        type="button"
        data-testid="popover-close"
        onClick={() => onOpenChange?.(false)}
      >
        close
      </button>
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

vi.mock('@/components/ui/accordion', () => ({
  Accordion: ({ children }) => <div data-testid="accordion">{children}</div>,
  AccordionItem: ({ children, value }) => (
    <div data-testid="accordion-item" data-value={value}>
      {children}
    </div>
  ),
  AccordionTrigger: ({ children }) => <div data-testid="accordion-trigger">{children}</div>,
  AccordionContent: ({ children }) => <div data-testid="accordion-content">{children}</div>,
}));

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ checked, onCheckedChange, 'aria-label': ariaLabel }) => (
    <input
      type="checkbox"
      aria-label={ariaLabel}
      checked={!!checked}
      onChange={() => onCheckedChange?.(!checked)}
    />
  ),
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount, currency }) => (
    <span data-testid="currency">
      {amount}-{currency}
    </span>
  ),
}));

vi.mock('@/components/invoice/DateDisplay', () => ({
  DateDisplay: ({ date }) => <span data-testid="date">{date}</span>,
}));

vi.mock('@/components/invoice/CurrencySelector', () => ({
  CurrencySelector: ({ value, onChange }) => (
    <select
      data-testid="currency-selector"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="USD">USD</option>
      <option value="INR">INR</option>
    </select>
  ),
}));

vi.mock('@/components/ui/CSVExportButton', () => ({
  default: ({ data, filename }) => (
    <button type="button" data-testid="csv-export" data-filename={filename} data-rows={data.length}>
      Export CSV
    </button>
  ),
}));

import ReceivablesReport from '../ReceivablesReport';

const render = (ui) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

const setState = (overrides) => {
  mocks.state = {
    report: { receivables: null, loading: false, ...(overrides.report || {}) },
    customer: { allCustomers: [], ...(overrides.customer || {}) },
    invoice: { invoices: [], ...(overrides.invoice || {}) },
  };
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.dispatch.mockImplementation((action) => action);
  mocks.currency = 'USD';
  setState({});
  localStorage.clear();
});

afterEach(() => {
  setState({});
});

describe('ReceivablesReport - loading and initial dispatches', () => {
  it('renders skeleton placeholders when loading', () => {
    setState({ report: { receivables: null, loading: true } });
    const { container } = render(<ReceivablesReport />);

    // Heading is not rendered while loading
    expect(screen.queryByText('receivables.title')).toBeNull();
    expect(container.querySelectorAll('.space-y-6 > *').length).toBeGreaterThan(0);
  });

  it('dispatches initial fetches on mount (customers, invoices, receivables)', async () => {
    render(<ReceivablesReport />);

    await waitFor(() => {
      expect(mocks.fetchAllCustomers).toHaveBeenCalled();
    });
    expect(mocks.fetchInvoices).toHaveBeenCalledWith({ page: 1, limit: 1000 });
    expect(mocks.fetchReceivablesReport).toHaveBeenCalledWith(
      expect.objectContaining({
        currency: 'USD',
        customers: [],
        billing_books: [],
        as_of_date: expect.any(String),
      })
    );
  });

  it('does not re-fetch customers when allCustomers already populated', () => {
    setState({ customer: { allCustomers: [{ id: 'c1', name: 'Acme', billing_book: 'Aziro US' }] } });
    render(<ReceivablesReport />);
    expect(mocks.fetchAllCustomers).not.toHaveBeenCalled();
  });
});

describe('ReceivablesReport - empty state', () => {
  it('shows empty description (unfiltered) when no rows', () => {
    render(<ReceivablesReport />);
    expect(screen.getByText('receivables.emptyTitle')).toBeInTheDocument();
    expect(screen.getByText('receivables.emptyDescription')).toBeInTheDocument();
  });

  it('shows filtered empty description when a customer filter is applied', () => {
    setState({
      customer: { allCustomers: [{ id: 'c1', name: 'Acme', billing_book: 'Aziro US' }] },
    });
    render(<ReceivablesReport />);

    // Turn off implicit-all on the customer filter, then pick Acme only.
    const selectAll = screen.getAllByRole('checkbox', { name: 'Select all options' });
    fireEvent.click(selectAll[1]); // customer filter
    fireEvent.click(screen.getByRole('checkbox', { name: 'Acme' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));

    expect(screen.getByText('receivables.emptyDescriptionFiltered')).toBeInTheDocument();
  });
});

describe('ReceivablesReport - data rendering (receivables.data shape)', () => {
  const receivables = {
    currency: 'INR',
    data: [
      {
        customer_id: 'cust-1',
        customer_name: 'Globex',
        total_outstanding_amount: 500,
        total_revenue: 1200,
        total_invoices: 2,
        oldest_invoice_date: '2025-01-01',
        currency: 'INR',
        invoices: [
          {
            id: 'inv-1',
            invoice_no: 'INV-001',
            invoice_date: '2025-01-01',
            due_date: '2025-02-01',
            total_amount: 700,
            outstanding_amount: 300,
            days_overdue: 5,
            currency: 'INR',
          },
          {
            invoice_number: 'INV-002',
            invoice_date: '2025-03-01',
            total_amount: 500,
            outstanding_amount: 200,
            days_overdue: 0,
          },
        ],
      },
    ],
  };

  it('renders summary totals and table rows from receivables.data', () => {
    setState({
      report: { receivables, loading: false },
      invoice: { invoices: [{ id: 'inv-2-resolved', invoice_number: 'INV-002' }] },
    });
    render(<ReceivablesReport />);

    // Heading and description use report currency (INR from receivables.currency)
    expect(screen.getByTestId('invoice-page-heading')).toHaveTextContent('receivables.title');

    // Total customers = 1, total invoices = 2
    expect(screen.getByText('Globex')).toBeInTheDocument();

    // Two data rows + summary currency displays present
    const currencyDisplays = screen.getAllByTestId('currency');
    expect(currencyDisplays.length).toBeGreaterThan(0);

    // CSV export shows the row count
    expect(screen.getByTestId('csv-export')).toHaveAttribute('data-rows', '1');
    expect(screen.getByTestId('csv-export')).toHaveAttribute('data-filename', 'receivables_INR.csv');
  });

  it('navigates to invoice detail when invoice link is clicked (resolved id)', () => {
    setState({
      report: { receivables, loading: false },
      invoice: { invoices: [{ id: 'inv-2-resolved', invoice_number: 'INV-002' }] },
    });
    render(<ReceivablesReport />);

    // INV-001 has direct id 'inv-1'
    const link = screen.getByRole('button', { name: 'INV-001' });
    fireEvent.click(link);
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-1');

    // INV-002 has no invoice_no, so the label falls back to the resolved id;
    // its id is resolved from the invoiceIdByNumber map keyed on invoice_number.
    const link2 = screen.getByRole('button', { name: 'inv-2-resolved' });
    fireEvent.click(link2);
    expect(mocks.navigate).toHaveBeenCalledWith('/invoices/inv-2-resolved');
  });
});

describe('ReceivablesReport - array shape + missing/edge fields', () => {
  it('handles receivables as a bare array, missing dates, no invoices, fallback amounts', () => {
    const receivables = [
      {
        // no customer_id -> falls back to customer-0 key
        customer_name: 'NoInvoices Co',
        total_outstanding: 0,
        total_revenue: 0,
        invoices: [],
      },
      {
        customer_id: 'cust-2',
        customer_name: 'Fallback Co',
        // no total_outstanding_amount/total_outstanding -> falls back to total_revenue
        total_revenue: 999,
        invoices: [
          {
            // no invoice_no/invoice_number/id -> renders '-'
            invoice_date: undefined,
            due_date: undefined,
            total_amount: undefined,
            outstanding_amount: undefined,
          },
        ],
      },
    ];

    setState({ report: { receivables, loading: false } });
    render(<ReceivablesReport />);

    expect(screen.getByText('NoInvoices Co')).toBeInTheDocument();
    expect(screen.getByText('Fallback Co')).toBeInTheDocument();
    // The "no invoices" placeholder text appears for the first customer.
    expect(screen.getByText('receivables.noInvoices')).toBeInTheDocument();
  });

  it('derives oldest invoice date from invoices when not provided at customer level', () => {
    const receivables = {
      data: [
        {
          customer_id: 'cust-3',
          customer_name: 'Oldest Co',
          total_revenue: 10,
          invoices: [
            { invoice_no: 'B', invoice_date: '2025-06-01' },
            { invoice_no: 'A', invoice_date: '2025-01-15' },
            { invoice_no: 'C' }, // no invoice_date -> skipped in reduce
          ],
        },
      ],
    };
    setState({ report: { receivables, loading: false } });
    render(<ReceivablesReport />);

    // Oldest computed date should be the smallest string date.
    expect(screen.getAllByTestId('date').some((n) => n.textContent === '2025-01-15')).toBe(true);
  });
});

describe('ReceivablesReport - filters interactions', () => {
  const allCustomers = [
    { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
    { id: 'c2', name: 'Beta', billingBook: 'Aziro India' },
  ];

  // The customer filter is the 2nd MultiSelectFilter; selectAll[1] / its option
  // checkboxes belong to it. Initially "implicit all" is on, so clicking an
  // individual option deselects it from the full set. To select a single value
  // we first click Select All (which turns implicit-all off and clears to []),
  // then click the desired option to add it.
  it('applies and clears filters, dispatching receivables fetch with selected params', () => {
    setState({ customer: { allCustomers } });
    render(<ReceivablesReport />);

    mocks.fetchReceivablesReport.mockClear();

    // Change as-on date
    const dateInput = document.querySelector('input[type="date"]');
    fireEvent.change(dateInput, { target: { value: '2026-12-31' } });

    // Turn off implicit-all for the customer filter, then select Acme only.
    const selectAll = screen.getAllByRole('checkbox', { name: 'Select all options' });
    fireEvent.click(selectAll[1]); // customer filter Select All -> clears, implicit off
    fireEvent.click(screen.getByRole('checkbox', { name: 'Acme' }));

    // Apply
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));

    expect(mocks.fetchReceivablesReport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        as_of_date: '2026-12-31',
        customers: ['c1'],
      })
    );

    mocks.fetchReceivablesReport.mockClear();

    // Clear resets to defaults
    fireEvent.click(screen.getByRole('button', { name: 'common.clear' }));
    expect(mocks.fetchReceivablesReport).toHaveBeenLastCalledWith(
      expect.objectContaining({ customers: [], billing_books: [] })
    );
  });

  it('Select All toggles implicit-all off and back on', () => {
    setState({ customer: { allCustomers } });
    render(<ReceivablesReport />);

    const selectAll = () => screen.getAllByRole('checkbox', { name: 'Select all options' })[1];
    // Initially displayAll is true (implicit-all)
    expect(selectAll()).toBeChecked();

    // Click once -> turns implicit-all off, displayAll false
    fireEvent.click(selectAll());
    expect(selectAll()).not.toBeChecked();

    // Click again -> turns implicit-all back on, displayAll true
    fireEvent.click(selectAll());
    expect(selectAll()).toBeChecked();
  });

  it('billing book filter narrows customer options (applyBillingBookFilter)', () => {
    setState({ customer: { allCustomers } });
    render(<ReceivablesReport />);

    // Initially both customers visible in customer filter
    expect(screen.getByRole('checkbox', { name: 'Acme' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Beta' })).toBeInTheDocument();

    // Turn off implicit-all on the billing book filter (1st), then select only "Aziro India".
    const selectAll = screen.getAllByRole('checkbox', { name: 'Select all options' });
    fireEvent.click(selectAll[0]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Aziro India' }));

    // Only Beta (billingBook 'Aziro India') should remain in customer filter.
    expect(screen.queryByRole('checkbox', { name: 'Acme' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Beta' })).toBeInTheDocument();
  });

  it('search query filters options inside a MultiSelectFilter', () => {
    setState({ customer: { allCustomers } });
    render(<ReceivablesReport />);

    const searchInputs = screen.getAllByPlaceholderText('receivables.searchCustomers');
    fireEvent.change(searchInputs[0], { target: { value: 'beta' } });

    expect(screen.queryByRole('checkbox', { name: 'Acme' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Beta' })).toBeInTheDocument();
  });

  it('shows empty text when search matches nothing', () => {
    setState({ customer: { allCustomers } });
    render(<ReceivablesReport />);

    const searchInputs = screen.getAllByPlaceholderText('receivables.searchCustomers');
    fireEvent.change(searchInputs[0], { target: { value: 'zzzz-no-match' } });

    expect(screen.getByText('receivables.noCustomersFound')).toBeInTheDocument();
  });

  it('toggling a customer then unselecting it returns to empty selection', () => {
    setState({ customer: { allCustomers } });
    render(<ReceivablesReport />);

    // Turn off implicit-all on the customer filter first.
    const selectAll = screen.getAllByRole('checkbox', { name: 'Select all options' });
    fireEvent.click(selectAll[1]);

    const acme = () => screen.getByRole('checkbox', { name: 'Acme' });
    expect(acme()).not.toBeChecked();
    fireEvent.click(acme()); // select (else branch -> add)
    expect(acme()).toBeChecked();
    fireEvent.click(acme()); // unselect (selectedSet.has branch -> remove)
    expect(acme()).not.toBeChecked();
  });
});

describe('ReceivablesReport - MultiSelectFilter internal branches', () => {
  const allCustomers = [
    { id: 'c1', name: 'Acme', billing_book: 'Aziro US' },
    { id: 'c2', name: 'Beta', billingBook: 'Aziro India' },
  ];

  it('opening then closing the popover clears the search query (handleOpenChange)', () => {
    setState({ customer: { allCustomers } });
    render(<ReceivablesReport />);

    // Type into the customer filter search, then open + close its popover.
    const searchInputs = screen.getAllByPlaceholderText('receivables.searchCustomers');
    fireEvent.change(searchInputs[0], { target: { value: 'beta' } });
    expect(searchInputs[0]).toHaveValue('beta');

    const openButtons = screen.getAllByTestId('popover-open');
    const closeButtons = screen.getAllByTestId('popover-close');
    // open (nextOpen=true, no clear), then close (nextOpen=false, clears query)
    fireEvent.click(openButtons[1]);
    fireEvent.click(closeButtons[1]);

    const refreshedSearch = screen.getAllByPlaceholderText('receivables.searchCustomers')[0];
    expect(refreshedSearch).toHaveValue('');
  });

  it('deselecting one option while in implicit-all selects the remaining values', () => {
    setState({ customer: { allCustomers } });
    render(<ReceivablesReport />);

    mocks.fetchReceivablesReport.mockClear();

    // Customer filter starts in implicit-all. Clicking Acme (displayAll branch)
    // should produce the remaining set [c2], turning implicit-all off.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Acme' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));

    expect(mocks.fetchReceivablesReport).toHaveBeenLastCalledWith(
      expect.objectContaining({ customers: ['c2'] })
    );
  });

  it('changing billing books drops customers that no longer match (applyBillingBookFilter)', () => {
    setState({ customer: { allCustomers } });
    render(<ReceivablesReport />);

    // 1) On the customer filter, turn off implicit-all and select Acme (Aziro US).
    const selectAll = screen.getAllByRole('checkbox', { name: 'Select all options' });
    fireEvent.click(selectAll[1]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Acme' }));

    // 2) Now restrict billing books to "Aziro India" only. Acme's billing book is
    //    "Aziro US" so it must be removed from selected customerIds.
    const selectAllAfter = screen.getAllByRole('checkbox', { name: 'Select all options' });
    fireEvent.click(selectAllAfter[0]); // billing-book filter: implicit-all off
    fireEvent.click(screen.getByRole('checkbox', { name: 'Aziro India' }));

    // After narrowing, only Beta remains as a selectable customer (Acme filtered out).
    expect(screen.queryByRole('checkbox', { name: 'Acme' })).toBeNull();

    mocks.fetchReceivablesReport.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'common.applyFilter' }));
    // Acme (c1) was dropped because it doesn't belong to "Aziro India".
    expect(mocks.fetchReceivablesReport).toHaveBeenLastCalledWith(
      expect.objectContaining({ customers: [], billing_books: ['Aziro India'] })
    );
  });
});

describe('ReceivablesReport - currency selector', () => {
  it('changing currency triggers setCurrency from the hook', () => {
    render(<ReceivablesReport />);
    fireEvent.change(screen.getByTestId('currency-selector'), { target: { value: 'INR' } });
    expect(mocks.setCurrency).toHaveBeenCalledWith('INR');
  });
});
