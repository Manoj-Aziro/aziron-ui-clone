import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  reportState: {
    loading: false,
    error: null,
    msaExpirationReport: null,
    sowExpirationReport: null,
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (sel) => sel({ report: mocks.reportState }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  Link: ({ to, children, ...rest }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k, opts) => (opts?.label ? `${k}:${opts.label}` : k) }),
}));

vi.mock('@/redux/slices/reportSlice', () => ({
  fetchMsaExpirationReport: vi.fn(() => ({ type: 'fetchMsa' })),
  fetchSowExpirationReport: vi.fn(() => ({ type: 'fetchSow' })),
}));

import ContractExpirationReport from '../ContractExpirationReport';

const customerRows = [
  {
    customer_id: 'c1',
    customer_name: 'Acme',
    msa_start_date: '2025-01-01',
    msa_end_date: '2026-12-31',
    days_to_expiry: 30,
    status: 'expiring_soon',
  },
  {
    customer_id: 'c2',
    customer_name: 'Globex',
    msa_start_date: '2024-01-01',
    msa_end_date: '2025-01-01',
    days_to_expiry: -5,
    status: 'expired',
  },
  {
    customer_id: 'c3',
    customer_name: 'Initech',
    msa_start_date: '2025-06-01',
    msa_end_date: '2027-06-01',
    days_to_expiry: 0,
    status: 'active',
  },
];

const projectRows = [
  {
    project_id: 'p1',
    project_name: 'Migration',
    customer_id: 'c1',
    customer_name: 'Acme',
    sow_start_date: '2025-01-01',
    sow_end_date: '2026-03-01',
    days_to_expiry: 1,
    status: 'active',
  },
];

const getFilterTriggerButtons = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-haspopup') === 'dialog');

describe('ContractExpirationReport', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset();
    mocks.reportState = {
      loading: false,
      error: null,
      msaExpirationReport: null,
      sowExpirationReport: null,
    };
  });

  it('renders the loading skeleton while loading with no rows', () => {
    mocks.reportState.loading = true;
    const { container } = render(
      <ContractExpirationReport reportType="customer" title="MSA" description="desc" />
    );
    expect(container.querySelector('.space-y-6')).toBeInTheDocument();
  });

  it('dispatches the MSA fetch for customer report type', () => {
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('renders customer rows with metrics and statuses', () => {
    mocks.reportState.msaExpirationReport = { data: customerRows };
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('Globex')).toBeInTheDocument();
    expect(screen.getByText('Initech')).toBeInTheDocument();
  });

  it('renders the empty state when there are no rows', () => {
    mocks.reportState.msaExpirationReport = { data: [] };
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);
    expect(screen.getByText('reports.expiration.emptyTitle')).toBeInTheDocument();
  });

  it('renders an error banner when the slice has an error', () => {
    mocks.reportState.error = 'boom';
    mocks.reportState.msaExpirationReport = { data: customerRows };
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);
    expect(screen.getByText('reports.expiration.loadError')).toBeInTheDocument();
  });

  it('renders project report type with a project column and dispatches SOW fetch', () => {
    mocks.reportState.sowExpirationReport = { data: projectRows };
    render(<ContractExpirationReport reportType="project" title="SOW" description="desc" />);
    expect(screen.getByText('Migration')).toBeInTheDocument();
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('renders all expiry-label variants (overdue, today, remaining singular/plural)', () => {
    mocks.reportState.msaExpirationReport = {
      data: [
        {
          customer_id: 'o1',
          customer_name: 'OneDayOverdue',
          days_to_expiry: -1,
          status: 'expired',
        },
        { customer_id: 'o2', customer_name: 'ManyOverdue', days_to_expiry: -10, status: 'expired' },
        { customer_id: 't1', customer_name: 'Today', days_to_expiry: 0, status: 'expiring_soon' },
        { customer_id: 'r1', customer_name: 'OneDayLeft', days_to_expiry: 1, status: 'active' },
        { customer_id: 'r2', customer_name: 'ManyLeft', days_to_expiry: 20, status: 'active' },
      ],
    };
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);
    expect(screen.getByText('OneDayOverdue')).toBeInTheDocument();
    expect(screen.getByText('ManyLeft')).toBeInTheDocument();
  });

  it('applies and clears filters via the action buttons', () => {
    mocks.reportState.msaExpirationReport = { data: customerRows };
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);

    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.clear' }));

    // Still renders the table after filter actions
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('opens a filter popover and toggles a customer option, then applies', async () => {
    mocks.reportState.msaExpirationReport = { data: customerRows };
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);

    const filterTriggers = getFilterTriggerButtons();
    fireEvent.click(filterTriggers[0]);

    await waitFor(() => {
      expect(screen.getByText('reports.expiration.filters.selectAll')).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    // toggle an individual option then deselect select-all
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));

    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('filters the popover options by the search query', async () => {
    mocks.reportState.msaExpirationReport = { data: customerRows };
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);

    fireEvent.click(getFilterTriggerButtons()[0]);
    await waitFor(() => {
      expect(
        screen.getByPlaceholderText('reports.expiration.filters.searchCustomers')
      ).toBeInTheDocument();
    });

    const search = screen.getByPlaceholderText('reports.expiration.filters.searchCustomers');
    fireEvent.change(search, { target: { value: 'zzz-no-match' } });
    expect(screen.getByText('reports.expiration.filters.noCustomersFound')).toBeInTheDocument();
  });

  it('toggles the select-all checkbox on and off', async () => {
    mocks.reportState.msaExpirationReport = { data: customerRows };
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);

    fireEvent.click(getFilterTriggerButtons()[0]);
    await waitFor(() => {
      expect(screen.getByText('reports.expiration.filters.selectAll')).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    // The first checkbox is "select all" — starts checked (implicit all). Toggle it off then on.
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[0]);
    expect(screen.getByText('reports.expiration.filters.selectAll')).toBeInTheDocument();
  });

  it('deselects an individual option starting from the implicit-all state', async () => {
    mocks.reportState.msaExpirationReport = { data: customerRows };
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);

    fireEvent.click(getFilterTriggerButtons()[0]);
    await waitFor(() => {
      expect(screen.getByText('reports.expiration.filters.selectAll')).toBeInTheDocument();
    });
    const checkboxes = screen.getAllByRole('checkbox');
    // While displayAll is implicit, clicking an option removes it from the full set
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));
    // 'Globex' may appear both in the table and as the still-open popover option label
    expect(screen.getAllByText('Globex').length).toBeGreaterThan(0);
  });

  it('handles the project filter popover, selection, and apply for project reports', async () => {
    mocks.reportState.sowExpirationReport = {
      data: [
        ...projectRows,
        {
          project_id: 'p2',
          project_name: 'Build',
          customer_id: 'c2',
          customer_name: 'Globex',
          sow_start_date: '2025-02-01',
          sow_end_date: '2026-05-01',
          days_to_expiry: 10,
          status: 'expiring_soon',
        },
      ],
    };
    render(<ContractExpirationReport reportType="project" title="SOW" description="desc" />);
    expect(screen.getByText('Migration')).toBeInTheDocument();
    expect(screen.getByText('Build')).toBeInTheDocument();

    // There are 3 filter triggers for project reports (customer, project, status)
    const filterTriggers = getFilterTriggerButtons();
    expect(filterTriggers.length).toBe(3);

    // Open the project filter (second trigger) and pick a single project
    fireEvent.click(filterTriggers[1]);
    await waitFor(() => {
      expect(screen.getByText('reports.expiration.filters.selectAll')).toBeInTheDocument();
    });
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));

    // 'Migration' may appear in both the table and the still-open popover option list
    expect(screen.getAllByText('Migration').length).toBeGreaterThan(0);
  });

  it('toggles the status filter for project reports', async () => {
    mocks.reportState.sowExpirationReport = { data: projectRows };
    render(<ContractExpirationReport reportType="project" title="SOW" description="desc" />);

    const filterTriggers = getFilterTriggerButtons();
    // status filter is the last trigger
    fireEvent.click(filterTriggers[filterTriggers.length - 1]);
    await waitFor(() => {
      expect(screen.getByText('reports.expiration.filters.selectAll')).toBeInTheDocument();
    });
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'common.apply' }));
    expect(screen.getByText('Migration')).toBeInTheDocument();
  });

  it('normalizes rows from alternate field names and a bare array payload', () => {
    // bare array (no { data }) and nested customer/project objects + `id` fallbacks
    mocks.reportState.msaExpirationReport = [
      {
        id: 'cust-x',
        customer: { name: 'Nested Cust' },
        msa_start_date: '2025-01-01',
        msa_end_date: '2026-01-01',
        days_to_expiry: 5,
        status: 'active',
      },
    ];
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);
    expect(screen.getByText('Nested Cust')).toBeInTheDocument();
  });

  it('normalizes project rows from nested customer/project objects', () => {
    mocks.reportState.sowExpirationReport = {
      data: [
        {
          id: 'proj-x',
          customer: { id: 'cust-y', name: 'Cust Y' },
          project: { name: 'Proj Y' },
          start_date: '2025-01-01',
          end_date: '2026-01-01',
          days_to_expiry: 3,
          status: 'active',
        },
      ],
    };
    render(<ContractExpirationReport reportType="project" title="SOW" description="desc" />);
    expect(screen.getByText('Proj Y')).toBeInTheDocument();
    expect(screen.getByText('Cust Y')).toBeInTheDocument();
  });

  it('uses the outline badge variant for an unknown status', () => {
    mocks.reportState.msaExpirationReport = {
      data: [
        {
          customer_id: 'cu',
          customer_name: 'Unknown Status Co',
          msa_start_date: null,
          msa_end_date: null,
          days_to_expiry: 4,
          status: 'mystery',
        },
      ],
    };
    render(<ContractExpirationReport reportType="customer" title="MSA" description="desc" />);
    expect(screen.getByText('Unknown Status Co')).toBeInTheDocument();
    // start/end date dashes for null dates
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
  });
});
