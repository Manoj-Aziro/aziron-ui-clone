import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  fetchInvoices: vi.fn((p) => ({ type: 'invoice/fetch', payload: p })),
  fetchCustomers: vi.fn(() => ({ type: 'customer/fetch' })),
  fetchProjects: vi.fn(() => ({ type: 'project/fetch' })),
  aggregate: vi.fn(() => []),
  state: {
    invoice: { invoices: [], loading: false, error: null },
    customer: { customers: [] },
    project: { projects: [] },
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('@/redux/slices/invoiceSlice', () => ({
  fetchInvoices: (...a) => mocks.fetchInvoices(...a),
}));
vi.mock('@/redux/slices/customerSlice', () => ({
  fetchCustomers: (...a) => mocks.fetchCustomers(...a),
}));
vi.mock('@/redux/slices/projectSlice', () => ({
  fetchProjects: (...a) => mocks.fetchProjects(...a),
}));

vi.mock('@/services/invoiceApiService', () => ({
  formatCurrency: (amount, currency) => `${currency} ${amount}`,
}));

vi.mock('@/lib/dateHelpers', () => ({
  getCurrentMonthInputValue: () => '2026-06',
}));

vi.mock('@/lib/getErrorMessage', () => ({
  getErrorMessage: (e, fb) => (typeof e === 'string' ? e : fb),
}));

vi.mock('@/pages/invoice/shared/queryParams', () => ({
  compactQueryParams: (p) => p,
}));

vi.mock('@/pages/invoice/shared/invoicePresentation', () => ({
  getInvoiceMonthValue: (inv) => inv?.month ?? '2026-06',
}));

vi.mock('@/pages/invoice/shared/divisionRevenue', () => ({
  aggregateDivisionRevenue: (...a) => mocks.aggregate(...a),
  buildDivisionRevenueCsvData: () => [{ Customer: 'Acme' }],
  formatDivisionRevenueContributionPercentage: (a, b) => `${a}/${b}`,
  isDivisionRevenueInvoiceIncluded: () => true,
  resolveDivisionRevenueMonthRange: ({ start_month, end_month }) => ({
    startMonth: start_month,
    endMonth: end_month,
  }),
}));

vi.mock('@/components/invoice/CurrencyDisplay', () => ({
  CurrencyDisplay: ({ amount, currency }) => (
    <span>
      {currency} {amount}
    </span>
  ),
}));

vi.mock('@/components/invoice/MonthSelect', () => ({
  MonthSelect: ({ value, onChange }) => (
    <input
      type="month"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

vi.mock('@/components/invoice/InvoicePageHeader', () => ({
  InvoicePageHeader: ({ title, actions }) => (
    <div>
      <h1>{title}</h1>
      {actions}
    </div>
  ),
}));

vi.mock('@/components/ui/CSVExportButton', () => ({
  default: ({ data }) => <button data-testid="csv-export">CSV {data?.length ?? 0}</button>,
}));

import DivisionRevenueReport from '../DivisionRevenueReport';

const CUSTOMER_ROWS = [
  {
    customerId: 'c1',
    customerName: 'Acme',
    projectCount: 2,
    invoiceCount: 3,
    totalRevenue: 1000,
    projects: [
      { projectId: 'p1', projectName: 'Alpha', invoiceCount: 2, revenue: 600 },
      { projectId: 'p2', projectName: 'Beta', invoiceCount: 1, revenue: 400 },
    ],
  },
];

describe('DivisionRevenueReport', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.aggregate.mockReset();
    mocks.aggregate.mockReturnValue([]);
    mocks.state = {
      invoice: { invoices: [], loading: false, error: null },
      customer: { customers: [] },
      project: { projects: [] },
    };
  });

  it('renders loading skeletons', () => {
    mocks.state.invoice.loading = true;
    const { container } = render(<DivisionRevenueReport />);
    expect(container.querySelector('.h-12')).toBeTruthy();
  });

  it('renders empty state when no aggregated rows', () => {
    render(<DivisionRevenueReport />);
    expect(screen.getByText('divisionRevenue.emptyTitle')).toBeInTheDocument();
    expect(mocks.fetchInvoices).toHaveBeenCalled();
    expect(mocks.fetchCustomers).toHaveBeenCalled();
    expect(mocks.fetchProjects).toHaveBeenCalled();
  });

  it('renders an error block when invoice fetch fails', () => {
    mocks.state.invoice.error = 'boom';
    render(<DivisionRevenueReport />);
    expect(screen.getByText('divisionRevenue.errorTitle')).toBeInTheDocument();
    expect(screen.getByText('boom')).toBeInTheDocument();
  });

  it('renders populated accordion rows with mixed currencies', () => {
    mocks.aggregate.mockReturnValue(CUSTOMER_ROWS);
    mocks.state.invoice.invoices = [
      { id: 'i1', currency: 'USD', month: '2026-06' },
      { id: 'i2', currency: 'EUR', month: '2026-06' },
    ];
    render(<DivisionRevenueReport />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('divisionRevenue.grandTotalRevenue')).toBeInTheDocument();
    // mixed currencies -> reportCurrency '' -> mixedCurrencies hint shown
    expect(screen.getByText('divisionRevenue.mixedCurrencies')).toBeInTheDocument();
  });

  it('renders a single resolved currency through CurrencyDisplay', () => {
    mocks.aggregate.mockReturnValue(CUSTOMER_ROWS);
    mocks.state.invoice.invoices = [{ id: 'i1', currency: 'USD', month: '2026-06' }];
    render(<DivisionRevenueReport />);
    expect(screen.getAllByText(/USD/).length).toBeGreaterThan(0);
  });

  it('applies and clears filters and updates month range', () => {
    mocks.aggregate.mockReturnValue(CUSTOMER_ROWS);
    render(<DivisionRevenueReport />);
    const monthInputs = document.querySelectorAll('input[type="month"]');
    expect(monthInputs).toHaveLength(2);
    fireEvent.change(monthInputs[0], { target: { value: '2026-01' } });
    fireEvent.change(monthInputs[1], { target: { value: '2026-05' } });
    fireEvent.click(screen.getByText('common.apply'));
    fireEvent.click(screen.getByText('common.clear'));
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });
});
