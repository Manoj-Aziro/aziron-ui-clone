import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---- i18n: return defaultValue when provided, else interpolate count, else key ----
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => {
      // interpolation objects (count for expiry labels, label for selectLabel)
      if (opts && typeof opts === 'object') {
        if (typeof opts.count === 'number') {
          return `${key}:${opts.count}`;
        }
        if (opts.label) {
          return `${key}:${opts.label}`;
        }
        if (opts.defaultValue) {
          return opts.defaultValue;
        }
      }
      // getStatusLabel passes the raw status string as a default -> keep the key
      return key;
    },
  }),
}));

// ---- lucide-react icons -> simple stubs ----
vi.mock('lucide-react', () => ({
  ChevronsUpDown: (props) => <svg data-testid="icon-chevron" {...props} />,
  Search: (props) => <svg data-testid="icon-search" {...props} />,
  ArrowLeft: (props) => <svg data-testid="icon-arrow" {...props} />,
  Download: (props) => <svg data-testid="icon-download" {...props} />,
  Check: (props) => <svg data-testid="icon-check" {...props} />,
  Minus: (props) => <svg data-testid="icon-minus" {...props} />,
}));

// ---- react-router-dom Link used by InvoicePageHeader ----
vi.mock('react-router-dom', () => ({
  Link: ({ children, to }) => (
    <a href={to} data-testid="router-link">
      {children}
    </a>
  ),
}));

// ---- Popover: render content always (no portal) so filter UI is testable ----
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, onOpenChange }) => (
    <div data-testid="popover">
      {children}
      <button type="button" data-testid="popover-open" onClick={() => onOpenChange?.(true)}>
        open
      </button>
      <button type="button" data-testid="popover-close" onClick={() => onOpenChange?.(false)}>
        close
      </button>
    </div>
  ),
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

// ---- Checkbox: simple controlled input ----
vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ checked, onCheckedChange, 'aria-label': ariaLabel }) => (
    <input
      type="checkbox"
      aria-label={ariaLabel}
      checked={Boolean(checked)}
      onChange={(event) => onCheckedChange?.(event.target.checked)}
    />
  ),
}));

// ---- formatDate (used by DateDisplay) ----
vi.mock('@/services/invoiceApiService', () => ({
  formatDate: (date) => (date ? `FMT(${date})` : '-'),
}));

// ---- csv helpers (used by CsvExportButton) ----
const generateCsvMock = vi.fn(() => 'csv-content');
const downloadCsvMock = vi.fn();
vi.mock('@/utils/csvHelper', () => ({
  generateCsv: (...args) => generateCsvMock(...args),
  downloadCsv: (...args) => downloadCsvMock(...args),
}));

// ---- reportSlice thunks -> plain identifiable action creators ----
const fetchMsaMock = vi.fn(() => ({ type: 'report/fetchMsa' }));
const fetchSowMock = vi.fn(() => ({ type: 'report/fetchSow' }));
vi.mock('@/redux/slices/reportSlice', () => ({
  fetchMsaExpirationReport: (...args) => fetchMsaMock(...args),
  fetchSowExpirationReport: (...args) => fetchSowMock(...args),
}));

// ---- react-redux: controllable selector + dispatch ----
const dispatchMock = vi.fn();
let mockReportState;
vi.mock('react-redux', () => ({
  useDispatch: () => dispatchMock,
  useSelector: (selector) => selector({ report: mockReportState }),
}));

import ContractExpirationReport from '../ContractExpirationReport';

const baseState = (overrides = {}) => ({
  loading: false,
  error: null,
  msaExpirationReport: null,
  sowExpirationReport: null,
  ...overrides,
});

const sowRows = [
  {
    project_id: 'p1',
    project_name: 'Apollo',
    customer_id: 'c1',
    customer_name: 'Acme',
    start_date: '2024-01-01',
    end_date: '2024-12-31',
    days_to_expiry: -2,
    status: 'Expired',
  },
  {
    project_id: 'p2',
    project_name: 'Beacon',
    customer_id: 'c2',
    customer_name: 'Globex',
    start_date: '2025-01-01',
    end_date: '2025-06-30',
    days_to_expiry: 5,
    status: 'Expiring_Soon',
  },
  {
    project_id: 'p3',
    project_name: 'Cobalt',
    customer_id: 'c1',
    customer_name: 'Acme',
    start_date: '2025-02-01',
    end_date: '2026-02-01',
    days_to_expiry: 200,
    status: 'Active',
  },
];

const msaRows = [
  {
    customer_id: 'c1',
    customer_name: 'Acme',
    msa_start_date: '2024-01-01',
    msa_end_date: '2024-12-31',
    days_to_expiry: -1,
    status: 'Expired',
  },
  {
    customer_id: 'c2',
    customer_name: 'Globex',
    msa_start_date: '2025-01-01',
    msa_end_date: '2025-12-31',
    days_to_expiry: 0,
    status: 'Active',
  },
];

const renderProject = (props = {}) =>
  render(
    <ContractExpirationReport
      reportType="project"
      title="SOW Expiration"
      description="Project SOW expirations"
      {...props}
    />
  );

const renderCustomer = (props = {}) =>
  render(
    <ContractExpirationReport
      reportType="customer"
      title="MSA Expiration"
      description="Customer MSA expirations"
      {...props}
    />
  );

// Find a filter's section by its label text.
const sectionByLabel = (labelText) => screen.getByText(labelText).closest('.space-y-2');

// Toggle a specific option's checkbox within a section.
const toggleOption = (section, optionText) => {
  const option = within(section).getByText(optionText);
  fireEvent.click(option.closest('label').querySelector('input[type="checkbox"]'));
};

// Click the Select All checkbox within a section.
const clickSelectAll = (section) =>
  fireEvent.click(
    within(section).getByLabelText('reports.expiration.filters.selectAllAria')
  );

// Select exactly one option: clear implicit-all first, then add the target.
const selectOnly = (section, optionText) => {
  clickSelectAll(section); // displayAll -> false, onChange([])
  toggleOption(section, optionText); // add target
};

const applyFilters = () =>
  fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));

// Scope queries to the rendered table (names also appear in filter option lists).
const inTable = () => within(screen.getByRole('table'));

beforeEach(() => {
  mockReportState = baseState();
  fetchMsaMock.mockClear();
  fetchSowMock.mockClear();
  dispatchMock.mockClear();
  generateCsvMock.mockClear();
  downloadCsvMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('ContractExpirationReport - loading & fetch', () => {
  it('renders skeletons while loading with no rows', () => {
    mockReportState = baseState({ loading: true });
    const { container } = renderProject();

    // skeleton-only view: no page heading rendered
    expect(screen.queryByTestId('invoice-page-heading')).not.toBeInTheDocument();
    // three skeleton elements present
    expect(container.querySelectorAll('.h-12, .h-28, .\\[24rem\\]').length).toBeGreaterThan(0);
  });

  it('dispatches SOW fetch for project report', () => {
    renderProject();
    expect(fetchSowMock).toHaveBeenCalledTimes(1);
    expect(fetchMsaMock).not.toHaveBeenCalled();
    expect(dispatchMock).toHaveBeenCalledWith({ type: 'report/fetchSow' });
  });

  it('dispatches MSA fetch for customer report', () => {
    renderCustomer();
    expect(fetchMsaMock).toHaveBeenCalledTimes(1);
    expect(fetchSowMock).not.toHaveBeenCalled();
    expect(dispatchMock).toHaveBeenCalledWith({ type: 'report/fetchMsa' });
  });
});

describe('ContractExpirationReport - empty states', () => {
  it('shows empty (no data) description when there are no rows and no filters', () => {
    mockReportState = baseState({ sowExpirationReport: { data: [] } });
    renderProject();
    expect(screen.getByText('reports.expiration.emptyTitle')).toBeInTheDocument();
    expect(screen.getByText('reports.expiration.emptyDescription')).toBeInTheDocument();
  });

  it('renders error banner when error present', () => {
    mockReportState = baseState({ error: 'boom', sowExpirationReport: { data: [] } });
    renderProject();
    expect(screen.getByText('reports.expiration.loadError')).toBeInTheDocument();
  });
});

describe('ContractExpirationReport - populated project report', () => {
  beforeEach(() => {
    mockReportState = baseState({ sowExpirationReport: { data: sowRows } });
  });

  it('renders the page header, title and back link', () => {
    renderProject();
    expect(screen.getByTestId('invoice-page-heading')).toHaveTextContent('SOW Expiration');
    expect(screen.getByText('common.backToReports')).toBeInTheDocument();
    expect(screen.getByTestId('router-link')).toHaveAttribute('href', '/invoice-reports');
  });

  it('renders table rows sorted by daysToExpiry ascending', () => {
    renderProject();
    const rows = screen.getAllByRole('row');
    // header row + 3 data rows
    expect(rows).toHaveLength(4);
    // first data row = most overdue (Apollo, -2)
    expect(within(rows[1]).getByText('Apollo')).toBeInTheDocument();
    expect(within(rows[3]).getByText('Cobalt')).toBeInTheDocument();
  });

  it('renders project secondary customer column and date displays', () => {
    renderProject();
    // secondary customer name appears in rows
    expect(screen.getAllByText('Acme').length).toBeGreaterThan(0);
    expect(screen.getByText('FMT(2024-01-01)')).toBeInTheDocument();
  });

  it('renders expiry labels for overdue, today and remaining values', () => {
    mockReportState = baseState({
      sowExpirationReport: {
        data: [
          { ...sowRows[0], days_to_expiry: -1, project_id: 'a' },
          { ...sowRows[1], days_to_expiry: 0, project_id: 'b' },
          { ...sowRows[2], days_to_expiry: 1, project_id: 'c' },
          { ...sowRows[2], days_to_expiry: 9, project_id: 'd' },
        ],
      },
    });
    renderProject();
    expect(
      screen.getByText('reports.expiration.expiryLabel.overdue_singular:1')
    ).toBeInTheDocument();
    expect(screen.getByText('reports.expiration.expiryLabel.expirestoday')).toBeInTheDocument();
    expect(
      screen.getByText('reports.expiration.expiryLabel.remaining_singular:1')
    ).toBeInTheDocument();
    expect(
      screen.getByText('reports.expiration.expiryLabel.remaining_plural:9')
    ).toBeInTheDocument();
  });

  it('renders metric cards with computed counts', () => {
    renderProject();
    // total = 3
    expect(screen.getByText('reports.expiration.metrics.total')).toBeInTheDocument();
    // metric value rendered as toLocaleString of 3
    const totalCard = screen.getByText('reports.expiration.metrics.total').closest('div');
    expect(within(totalCard).getByText('3')).toBeInTheDocument();
  });

  it('renders status badges using mapped labels', () => {
    renderProject();
    // status labels appear both in the filter options and as table badges
    expect(screen.getAllByText('reports.expiration.status.expired').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('reports.expiration.status.expiring_soon').length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('reports.expiration.status.active').length).toBeGreaterThan(0);
  });
});

describe('ContractExpirationReport - populated customer report', () => {
  beforeEach(() => {
    mockReportState = baseState({ msaExpirationReport: { data: msaRows } });
  });

  it('renders customer rows without a project filter or project column', () => {
    renderCustomer();
    // customer column header
    expect(screen.getAllByText('reports.expiration.columns.customer').length).toBeGreaterThan(0);
    // no project filter label
    expect(screen.queryByText('reports.expiration.filters.project')).not.toBeInTheDocument();
    // two data rows
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(3); // header + 2
  });

  it('uses customer csv filename and exports filtered data', () => {
    renderCustomer();
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));
    expect(generateCsvMock).toHaveBeenCalled();
    expect(downloadCsvMock).toHaveBeenCalledWith(
      'csv-content',
      'customer_msa_expiration_report.csv'
    );
  });
});

describe('ContractExpirationReport - filters', () => {
  beforeEach(() => {
    mockReportState = baseState({ sowExpirationReport: { data: sowRows } });
  });

  it('applies a customer filter and narrows the table rows', () => {
    renderProject();

    selectOnly(sectionByLabel('reports.expiration.filters.customer'), 'Globex');
    applyFilters();

    const rows = screen.getAllByRole('row');
    // header + only Globex's project (Beacon)
    expect(rows).toHaveLength(2);
    expect(inTable().getByText('Beacon')).toBeInTheDocument();
    expect(inTable().queryByText('Apollo')).not.toBeInTheDocument();
  });

  it('applies a status filter via checkbox toggle', () => {
    renderProject();

    selectOnly(
      sectionByLabel('reports.expiration.filters.status'),
      'reports.expiration.status.expired'
    );
    applyFilters();

    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(2); // header + Apollo (expired)
    expect(inTable().getByText('Apollo')).toBeInTheDocument();
  });

  it('shows filtered-empty description when filters exclude all rows', () => {
    renderProject();

    // Globex (only expiring_soon) combined with status=active -> no overlap
    selectOnly(
      sectionByLabel('reports.expiration.filters.status'),
      'reports.expiration.status.active'
    );
    selectOnly(sectionByLabel('reports.expiration.filters.customer'), 'Globex');
    applyFilters();

    expect(screen.getByText('reports.expiration.emptyTitle')).toBeInTheDocument();
    expect(screen.getByText('reports.expiration.filteredEmptyDescription')).toBeInTheDocument();
  });

  it('clears filters and restores full table', () => {
    renderProject();

    selectOnly(
      sectionByLabel('reports.expiration.filters.status'),
      'reports.expiration.status.expired'
    );
    applyFilters();
    expect(screen.getAllByRole('row')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'common.clear' }));
    // all rows restored (header + 3)
    expect(screen.getAllByRole('row')).toHaveLength(4);
  });

  it('deselects a single option while implicit-all is active', () => {
    renderProject();
    const statusSection = sectionByLabel('reports.expiration.filters.status');

    // displayAll is initially true (no explicit selection). Clicking a specific
    // option removes it from the implicit-all set.
    toggleOption(statusSection, 'reports.expiration.status.expired');
    applyFilters();

    // expired excluded -> rows = header + expiring_soon + active = 3
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(inTable().queryByText('Apollo')).not.toBeInTheDocument();
  });

  it('toggles select-all off and back on', () => {
    renderProject();
    const statusSection = sectionByLabel('reports.expiration.filters.status');

    clickSelectAll(statusSection); // displayAll -> false (explicit empty)
    clickSelectAll(statusSection); // displayAll -> true again
    applyFilters();

    // back to all rows
    expect(screen.getAllByRole('row')).toHaveLength(4);
  });

  it('filters the option list via the search input', () => {
    renderProject();
    const customerSection = sectionByLabel('reports.expiration.filters.customer');
    const searchInput = within(customerSection).getByPlaceholderText(
      'reports.expiration.filters.searchCustomers'
    );

    fireEvent.change(searchInput, { target: { value: 'globex' } });
    expect(within(customerSection).getByText('Globex')).toBeInTheDocument();
    expect(within(customerSection).queryByText('Acme')).not.toBeInTheDocument();
  });

  it('shows empty option text when search matches nothing', () => {
    renderProject();
    const customerSection = sectionByLabel('reports.expiration.filters.customer');
    const searchInput = within(customerSection).getByPlaceholderText(
      'reports.expiration.filters.searchCustomers'
    );

    fireEvent.change(searchInput, { target: { value: 'zzzz-no-match' } });
    expect(
      within(customerSection).getByText('reports.expiration.filters.noCustomersFound')
    ).toBeInTheDocument();
  });

  it('narrows project options to the selected customer', () => {
    renderProject();

    // select only customer Acme
    selectOnly(sectionByLabel('reports.expiration.filters.customer'), 'Acme');

    // project filter should now only contain Acme's projects (Apollo, Cobalt), not Beacon
    const projectSection = sectionByLabel('reports.expiration.filters.project');
    expect(within(projectSection).getByText('Apollo')).toBeInTheDocument();
    expect(within(projectSection).getByText('Cobalt')).toBeInTheDocument();
    expect(within(projectSection).queryByText('Beacon')).not.toBeInTheDocument();
  });

  it('applies both customer and project filters together', () => {
    renderProject();

    selectOnly(sectionByLabel('reports.expiration.filters.customer'), 'Acme');
    // now project options are Apollo + Cobalt; pick only Cobalt
    selectOnly(sectionByLabel('reports.expiration.filters.project'), 'Cobalt');
    applyFilters();

    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(2); // header + Cobalt
    expect(inTable().getByText('Cobalt')).toBeInTheDocument();
    expect(inTable().queryByText('Apollo')).not.toBeInTheDocument();
  });

  it('applies a project filter with no customer filter selected', () => {
    renderProject();

    // pick a project directly without any customer filter -> appliedFilters has
    // projectIds but no customerIds (exercises the null allowedCustomerIds path)
    selectOnly(sectionByLabel('reports.expiration.filters.project'), 'Beacon');
    applyFilters();

    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(2); // header + Beacon
    expect(inTable().getByText('Beacon')).toBeInTheDocument();
    expect(inTable().queryByText('Apollo')).not.toBeInTheDocument();
  });

  it('removes an explicitly-selected value when toggled again', () => {
    renderProject();
    const statusSection = sectionByLabel('reports.expiration.filters.status');

    // explicitly select two statuses (clears implicit-all first)
    selectOnly(statusSection, 'reports.expiration.status.expired');
    toggleOption(statusSection, 'reports.expiration.status.active');
    // now toggle 'expired' off again -> hits the explicit-deselect branch
    toggleOption(statusSection, 'reports.expiration.status.expired');
    applyFilters();

    // only active remains -> header + Cobalt (active)
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(2);
    expect(inTable().getByText('Cobalt')).toBeInTheDocument();
    expect(inTable().queryByText('Apollo')).not.toBeInTheDocument();
  });

  it('resets the search query when the popover closes', () => {
    renderProject();
    const customerSection = sectionByLabel('reports.expiration.filters.customer');
    const searchInput = within(customerSection).getByPlaceholderText(
      'reports.expiration.filters.searchCustomers'
    );

    fireEvent.change(searchInput, { target: { value: 'acme' } });
    expect(searchInput).toHaveValue('acme');

    // open then close the popover -> handleOpenChange resets query on close
    fireEvent.click(within(customerSection).getByTestId('popover-open'));
    fireEvent.click(within(customerSection).getByTestId('popover-close'));
    expect(searchInput).toHaveValue('');
  });
});

describe('ContractExpirationReport - normalization fallbacks', () => {
  it('handles array payload, missing names and id fallbacks (project)', () => {
    mockReportState = baseState({
      sowExpirationReport: [
        // no project_id / customer_id / names -> fallback ids and '-' names
        { days_to_expiry: 3, status: 'active' },
      ],
    });
    renderProject();
    // '-' rendered as primary name in row
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(2);
    // dash placeholders present for name and dates
    expect(within(rows[1]).getAllByText('-').length).toBeGreaterThan(0);
  });

  it('handles nested customer/project objects (project)', () => {
    mockReportState = baseState({
      sowExpirationReport: {
        data: [
          {
            id: 'x1',
            customer: { id: 'cc', name: 'Nested Cust' },
            project: { name: 'Nested Proj' },
            sow_start_date: '2025-03-01',
            sow_end_date: '2025-09-01',
            days_to_expiry: 10,
            status: 'active',
          },
        ],
      },
    });
    renderProject();
    expect(inTable().getByText('Nested Proj')).toBeInTheDocument();
    expect(inTable().getByText('Nested Cust')).toBeInTheDocument();
    expect(inTable().getByText('FMT(2025-03-01)')).toBeInTheDocument();
  });

  it('handles nested customer object and id fallback (customer report)', () => {
    mockReportState = baseState({
      msaExpirationReport: {
        data: [
          {
            customer: { name: 'Only Nested' },
            // no customer_id/id -> customer-0 fallback
            days_to_expiry: 4,
            status: 'active',
          },
        ],
      },
    });
    renderCustomer();
    expect(inTable().getByText('Only Nested')).toBeInTheDocument();
  });

  it('treats non-array, non-data payload as empty', () => {
    mockReportState = baseState({ sowExpirationReport: { foo: 'bar' } });
    renderProject();
    expect(screen.getByText('reports.expiration.emptyTitle')).toBeInTheDocument();
  });
});
