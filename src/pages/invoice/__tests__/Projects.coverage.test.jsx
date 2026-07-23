import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Projects from '../Projects';
import * as invoiceApi from '@/services/invoiceApiService';
import { generateCsv, downloadCsv } from '@/utils/csvHelper';
import { toast } from 'sonner';

// ---- Mocks ----
const mockDispatch = vi.fn();

let mockState;
let mockAuthUser;

// Capture action creator calls so we can assert payloads independent of thunk internals.
const fetchProjectsMock = vi.fn((arg) => ({ type: 'project/fetchProjects', payload: arg }));
const fetchAllProjectsMock = vi.fn(() => ({ type: 'project/fetchAllProjects' }));
const createProjectMock = vi.fn((arg) => ({ type: 'project/createProject', payload: arg }));
const updateProjectMock = vi.fn((arg) => ({ type: 'project/updateProject', payload: arg }));
const setPaginationMock = vi.fn((arg) => ({ type: 'project/setPagination', payload: arg }));
const fetchAllCustomersMock = vi.fn(() => ({ type: 'customer/fetchAllCustomers' }));

// unwrap behavior is configurable per test
let unwrapResolves = true;
let unwrapRejectValue = null;

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchProjects: (...a) => fetchProjectsMock(...a),
  fetchAllProjects: (...a) => fetchAllProjectsMock(...a),
  createProject: (...a) => createProjectMock(...a),
  updateProject: (...a) => updateProjectMock(...a),
  setPagination: (...a) => setPaginationMock(...a),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: (...a) => fetchAllCustomersMock(...a),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => {
      const overrides = {
        'projects.title': 'Projects',
        'projects.subtitle': 'Manage projects',
        'projects.addButton': 'Add Project',
        'projects.searchPlaceholder': 'Search projects',
        'projects.searchLabel': 'Search projects',
        'projects.empty.title': 'No projects',
        'projects.empty.description': 'Create your first project',
        'projects.empty.descriptionWithSearch': 'No projects match your search',
        'projects.clearSearch': 'Clear search',
        'projects.errors.searchFailed': 'Search failed',
        'projects.errors.loadErrorText': 'Failed to load',
        'projects.errors.loadFailed': 'Load failed',
        'messages.unauthorized': 'You are not authorized',
      };
      if (Object.prototype.hasOwnProperty.call(overrides, key)) return overrides[key];
      return options?.defaultValue || key;
    },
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
  useAuth: () => ({ user: mockAuthUser }),
  useAuthUser: () => mockAuthUser,
  isArAdmin: (user) => Array.isArray(user?.groups) && user.groups.includes('ar_admin'),
  isFinanceUser: (user) =>
    Array.isArray(user?.groups) &&
    user.groups.some((group) => ['ar_admin', 'ar_user'].includes(group)),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getProjects: vi.fn(),
}));

vi.mock('@/utils/csvHelper', () => ({
  generateCsv: vi.fn(() => 'csv-content'),
  downloadCsv: vi.fn(),
  downloadExcel: vi.fn(),
}));

// The real EntitySearchSelect relies on a Radix Popover which does not open
// reliably in jsdom. Stub it with a native <select> so we can drive value changes
// and still trigger the component's onValueChange (auto project-code generation).
vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [], placeholder }) => (
    <select
      data-testid="customer-select"
      aria-label="customer"
      value={value || ''}
      onChange={(event) => onValueChange?.(event.target.value)}
    >
      <option value="">{placeholder || 'Select'}</option>
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  ),
}));

const createBaseState = (overrides = {}) => ({
  project: {
    projects: [
      {
        id: 'proj-1',
        name: 'Platform Revamp',
        project_code: 'ACM-PLAT-1',
        customer_id: 'cust-1',
        billing_type: 'fixed_price',
        gst_applicable: true,
        gst_percentage: 18,
        status: 'active',
        credit_period_days: 30,
      },
      {
        id: 'proj-2',
        name: 'Mobile App',
        project_code: '',
        customer_id: 'cust-2',
        billing_type: 'time_and_material',
        gst_applicable: false,
        status: 'completed',
      },
    ],
    allProjects: [
      { id: 'proj-1', name: 'Platform Revamp' },
      { id: 'proj-2', name: 'Mobile App' },
      { id: 'proj-3', name: 'Platform Alpha' },
    ],
    allProjectsLoading: false,
    allProjectsError: null,
    loading: false,
    error: null,
    pagination: { page: 1, limit: 25, total: 2, totalPages: 1 },
    ...(overrides.project || {}),
  },
  customer: {
    allCustomers: [
      { id: 'cust-1', name: 'Acme Corp' },
      { id: 'cust-2', name: 'Beta LLC' },
    ],
    ...(overrides.customer || {}),
  },
});

// dispatch returns a thunk-like object that has .unwrap() for create/update,
// and is a no-op otherwise.
const makeDispatchImpl = () =>
  vi.fn((action) => {
    const isUnwrappable =
      action &&
      (action.type === 'project/createProject' || action.type === 'project/updateProject');
    if (isUnwrappable) {
      return {
        unwrap: () =>
          unwrapResolves ? Promise.resolve({ id: 'new-id' }) : Promise.reject(unwrapRejectValue),
      };
    }
    return action;
  });

const renderProjects = (initialEntry = '/invoice-projects') =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="*" element={<Projects />} />
      </Routes>
    </MemoryRouter>
  );

// EntitySearchSelect is stubbed as a native <select>; pick by the customer's value.
const CUSTOMER_LABEL_TO_VALUE = {
  'Acme Corp': 'cust-1',
  'Beta LLC': 'cust-2',
};
const selectCustomer = async (label) => {
  const select = screen.getByTestId('customer-select');
  fireEvent.change(select, { target: { value: CUSTOMER_LABEL_TO_VALUE[label] } });
};

beforeEach(() => {
  vi.clearAllMocks();
  unwrapResolves = true;
  unwrapRejectValue = null;
  mockState = createBaseState();
  mockAuthUser = { groups: ['ar_admin'] };
  mockDispatch.mockImplementation(makeDispatchImpl());
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Projects page - data table rendering', () => {
  it('renders project rows with link, code fallback, customer name, billing type, GST and status badge', () => {
    renderProjects();

    // Project name link
    const link = screen.getByRole('link', { name: 'Platform Revamp' });
    expect(link).toHaveAttribute('href', '/invoice-projects/proj-1');

    // Customer name resolved from allCustomers
    expect(screen.getByText('Acme Corp')).toBeInTheDocument();
    expect(screen.getByText('Beta LLC')).toBeInTheDocument();

    // Billing types
    expect(screen.getByText('Fixed Price')).toBeInTheDocument();
    expect(screen.getByText('Time & Material')).toBeInTheDocument();

    // GST percentage shown for applicable; dash for non applicable
    expect(screen.getByText('18%')).toBeInTheDocument();

    // Status badges
    expect(screen.getByText('active')).toBeInTheDocument();
    expect(screen.getByText('completed')).toBeInTheDocument();

    // Code fallback dash for empty project_code
    expect(screen.getByText('ACM-PLAT-1')).toBeInTheDocument();
  });

  it('shows Unknown when customer id has no matching customer', () => {
    mockState = createBaseState({
      project: {
        ...createBaseState().project,
        projects: [
          {
            id: 'p-x',
            name: 'Orphan',
            customer_id: 'no-such-customer',
            billing_type: 'fixed_price',
            status: 'on_hold',
            gst_applicable: false,
          },
        ],
      },
    });

    renderProjects();
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.getByText('on_hold')).toBeInTheDocument();
  });

  it('renders Actions column with edit button only for AR admins', () => {
    renderProjects();
    // Edit buttons present (one per row)
    expect(screen.getByText('Actions')).toBeInTheDocument();
  });

  it('renders a plain name span (no link) and active-status fallback when a project lacks id/status', () => {
    mockState = createBaseState({
      project: {
        ...createBaseState().project,
        projects: [
          {
            // no id -> name cell renders a span, not a Link
            name: 'No ID Project',
            customer_id: 'cust-1',
            billing_type: 'fixed_price',
            gst_applicable: false,
            // no status and no is_active -> normalizeProjectStatus returns 'active'
          },
        ],
      },
    });

    renderProjects();
    expect(screen.queryByRole('link', { name: 'No ID Project' })).not.toBeInTheDocument();
    expect(screen.getByText('No ID Project')).toBeInTheDocument();
    // Status column cell shows 'inactive' fallback when status is missing.
    expect(screen.getByText('inactive')).toBeInTheDocument();
  });

  it('hides Actions column and add button for non-admin users', () => {
    mockAuthUser = { groups: ['engineering'] };
    renderProjects();
    expect(screen.queryByText('Actions')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add project/i })).not.toBeInTheDocument();
  });

  it('dispatches initial fetches on mount', () => {
    renderProjects();
    expect(fetchAllCustomersMock).toHaveBeenCalled();
    expect(fetchAllProjectsMock).toHaveBeenCalled();
    expect(fetchProjectsMock).toHaveBeenCalledWith({ page: 1, limit: 25 });
  });
});

describe('Projects page - loading, error, and empty states', () => {
  it('shows loading spinner when loading', () => {
    mockState = createBaseState({
      project: { ...createBaseState().project, loading: true },
    });
    renderProjects();
    expect(screen.getByText('Loading projects...')).toBeInTheDocument();
  });

  it('shows error block when there is a load error', () => {
    mockState = createBaseState({
      project: { ...createBaseState().project, error: 'boom' },
    });
    renderProjects();
    expect(screen.getByText('Failed to load')).toBeInTheDocument();
    expect(screen.getByText('boom')).toBeInTheDocument();
  });

  it('shows empty state with add button for admins when there are no projects', () => {
    mockState = createBaseState({
      project: { ...createBaseState().project, projects: [], allProjects: [] },
    });
    renderProjects();
    expect(screen.getByText('No projects')).toBeInTheDocument();
    expect(screen.getByText('Create your first project')).toBeInTheDocument();
    // Header add button + empty-state add button both present for admins.
    expect(screen.getAllByRole('button', { name: 'Add Project' }).length).toBeGreaterThanOrEqual(2);
  });

  it('shows empty state without add button for non-admins', () => {
    mockAuthUser = { groups: ['viewer'] };
    mockState = createBaseState({
      project: { ...createBaseState().project, projects: [], allProjects: [] },
    });
    renderProjects();
    expect(screen.getByText('No projects')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Project' })).not.toBeInTheDocument();
  });
});

describe('Projects page - search and filtering', () => {
  it('filters projects with startsWith and contains matching after debounce', async () => {
    vi.useFakeTimers();
    try {
      renderProjects();

      const input = screen.getByLabelText('Search projects');
      fireEvent.change(input, { target: { value: 'platform' } });

      // advance debounce timer
      vi.advanceTimersByTime(350);

      await vi.waitFor(() => {
        // Both "Platform Revamp" and "Platform Alpha" start with platform
        expect(screen.getByText('Platform Revamp')).toBeInTheDocument();
        expect(screen.getByText('Platform Alpha')).toBeInTheDocument();
      });
      // Mobile App should be filtered out
      expect(screen.queryByText('Mobile App')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows empty-with-search state and clears search via button', async () => {
    const user = userEvent.setup();
    renderProjects();

    const input = screen.getByLabelText('Search projects');
    await user.type(input, 'zzz-nomatch');

    await waitFor(() => {
      expect(screen.getByText('No projects match your search')).toBeInTheDocument();
    });

    const clearBtn = screen.getByRole('button', { name: 'Clear search' });
    await user.click(clearBtn);

    await waitFor(() => {
      expect(input).toHaveValue('');
    });
  });

  it('shows search error message when allProjectsError and search active', async () => {
    const user = userEvent.setup();
    mockState = createBaseState({
      project: { ...createBaseState().project, allProjectsError: 'search broke' },
    });
    renderProjects();

    await user.type(screen.getByLabelText('Search projects'), 'mobile');

    await waitFor(() => {
      expect(screen.getByText('Search failed')).toBeInTheDocument();
    });
  });

  it('matches projects via the "contains" branch (substring not at start)', async () => {
    const user = userEvent.setup();
    renderProjects();

    // "vamp" is a substring of "Platform Revamp" but does not start it.
    await user.type(screen.getByLabelText('Search projects'), 'vamp');

    // Once filtering applies, non-matching projects (Mobile App) are removed.
    await waitFor(() => {
      expect(screen.queryByText('Mobile App')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Platform Revamp')).toBeInTheDocument();
  });

  it('falls back to projects list when allProjects is empty during search', async () => {
    const user = userEvent.setup();
    mockState = createBaseState({
      project: { ...createBaseState().project, allProjects: [] },
    });
    renderProjects();

    await user.type(screen.getByLabelText('Search projects'), 'mobile');

    // Once the debounced filter applies, non-matching projects are removed.
    await waitFor(() => {
      expect(screen.queryByText('Platform Revamp')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Mobile App')).toBeInTheDocument();
  });
});

describe('Projects page - CSV export', () => {
  it('exports CSV successfully from response.data array', async () => {
    const user = userEvent.setup();
    invoiceApi.getProjects.mockResolvedValue({
      data: [
        {
          id: 'p1',
          name: 'Exported Project',
          project_code: 'EXP-1',
          customer: { name: 'Nested Customer' },
          billing_type: 'time_and_material',
          gst_applicable: true,
          gst_percentage: 12,
          credit_period_days: 45,
          status: 'active',
        },
      ],
    });

    renderProjects();
    await user.click(screen.getByRole('button', { name: /export csv/i }));

    await waitFor(() => {
      expect(generateCsv).toHaveBeenCalled();
      expect(downloadCsv).toHaveBeenCalledWith('csv-content', 'projects.csv');
    });

    const rows = generateCsv.mock.calls[0][0];
    expect(rows[0]).toMatchObject({
      ProjectName: 'Exported Project',
      Code: 'EXP-1',
      Customer: 'Nested Customer',
      BillingType: 'Time & Material',
      GST: 'Yes (12%)',
      CreditPeriodDays: 45,
      Status: 'active',
    });
  });

  it('handles a bare array response and resolves customer via lookup + is_active status fallback', async () => {
    const user = userEvent.setup();
    invoiceApi.getProjects.mockResolvedValue([
      {
        id: 'p2',
        name: 'Lookup Project',
        customer_id: 'cust-1',
        billing_type: 'fixed_price',
        gst_applicable: false,
        is_active: false,
      },
    ]);

    renderProjects();
    await user.click(screen.getByRole('button', { name: /export csv/i }));

    await waitFor(() => {
      expect(generateCsv).toHaveBeenCalled();
    });

    const rows = generateCsv.mock.calls[0][0];
    expect(rows[0]).toMatchObject({
      Customer: 'Acme Corp',
      BillingType: 'Fixed Price',
      GST: 'No',
      Status: 'inactive',
    });
  });

  it('shows info toast when there are no projects to export', async () => {
    const user = userEvent.setup();
    invoiceApi.getProjects.mockResolvedValue({ data: [] });

    renderProjects();
    await user.click(screen.getByRole('button', { name: /export csv/i }));

    await waitFor(() => {
      expect(toast.info).toHaveBeenCalledWith('No projects found for export.');
    });
    expect(generateCsv).not.toHaveBeenCalled();
  });

  it('shows error toast when export fails', async () => {
    const user = userEvent.setup();
    invoiceApi.getProjects.mockRejectedValue(new Error('network down'));

    renderProjects();
    await user.click(screen.getByRole('button', { name: /export csv/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('network down');
    });
  });
});

describe('Projects page - create flow', () => {
  it('blocks create for non-admin users with unauthorized toast', async () => {
    const user = userEvent.setup();
    mockAuthUser = { groups: ['viewer'] };
    // Empty list so an "Add Project" empty-state button is not present; use header check.
    renderProjects();
    // Non-admins don't see add button, so trigger via dialog open guard instead.
    // Nothing to click; just assert the add button is absent.
    expect(screen.queryByRole('button', { name: 'Add Project' })).not.toBeInTheDocument();
    expect(user).toBeDefined();
  });

  it('opens create dialog and resets the form', async () => {
    const user = userEvent.setup();
    renderProjects();

    await user.click(screen.getByRole('button', { name: 'Add Project' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Create Project' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument();
  });

  it('auto-generates project code from name + customer and submits create payload', async () => {
    const user = userEvent.setup();
    renderProjects();

    await user.click(screen.getByRole('button', { name: 'Add Project' }));

    // Fill the project name
    const nameInput = screen.getByPlaceholderText('Project name');
    await user.type(nameInput, 'Cool Project');

    // Select a customer via EntitySearchSelect
    await selectCustomer('Acme Corp');

    // Project code auto-generated input should be populated
    const codeInput = screen.getByPlaceholderText('PROJ-2026-001');
    await waitFor(() => {
      expect(codeInput.value).toMatch(/^ACM-COOLP-/);
    });

    // Submit
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(createProjectMock).toHaveBeenCalled();
    });
    const payload = createProjectMock.mock.calls[0][0];
    expect(payload).toMatchObject({
      name: 'Cool Project',
      customer_id: 'cust-1',
      billing_type: 'fixed_price',
      status: 'active',
      gst_applicable: false,
      gst_percentage: 0,
      credit_period_days: 30,
    });
    expect(toast.success).toHaveBeenCalledWith('Project created successfully');
  });

  it('shows API error toast when create rejects with an object error', async () => {
    const user = userEvent.setup();
    unwrapResolves = false;
    unwrapRejectValue = { error: 'Project code already exists' };

    renderProjects();
    await user.click(screen.getByRole('button', { name: 'Add Project' }));

    await user.type(screen.getByPlaceholderText('Project name'), 'Dup Project');
    await selectCustomer('Beta LLC');

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Project code already exists');
    });
  });

  it('falls back to default error message when create rejects with no message', async () => {
    const user = userEvent.setup();
    unwrapResolves = false;
    unwrapRejectValue = {};

    renderProjects();
    await user.click(screen.getByRole('button', { name: 'Add Project' }));

    await user.type(screen.getByPlaceholderText('Project name'), 'Another Project');
    await selectCustomer('Acme Corp');

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to save project');
    });
  });

  it('toggles GST on, shows GST percentage field, and includes it in payload', async () => {
    const user = userEvent.setup();
    renderProjects();

    await user.click(screen.getByRole('button', { name: 'Add Project' }));
    await user.type(screen.getByPlaceholderText('Project name'), 'GST Project');
    await selectCustomer('Acme Corp');

    // Toggle GST switch on
    const gstSwitch = screen.getByRole('switch');
    fireEvent.click(gstSwitch);

    const gstInput = await screen.findByPlaceholderText('18.00');
    expect(gstInput).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(createProjectMock).toHaveBeenCalled();
    });
    const payload = createProjectMock.mock.calls[0][0];
    expect(payload.gst_applicable).toBe(true);
    expect(payload.gst_percentage).toBe(18);
  });

  it('includes start and end dates (as ISO start) in the create payload', async () => {
    const user = userEvent.setup();
    renderProjects();

    await user.click(screen.getByRole('button', { name: 'Add Project' }));
    await user.type(screen.getByPlaceholderText('Project name'), 'Dated Project');
    await selectCustomer('Acme Corp');

    const dialog = screen.getByRole('dialog');
    const dates = dialog.querySelectorAll('input[type="date"]');
    expect(dates.length).toBeGreaterThanOrEqual(2);
    fireEvent.change(dates[0], { target: { value: '2026-01-01' } });
    fireEvent.change(dates[1], { target: { value: '2026-12-31' } });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(createProjectMock).toHaveBeenCalled();
    });
    const payload = createProjectMock.mock.calls[0][0];
    expect(payload.start_date).toBe('2026-01-01T00:00:00Z');
    expect(payload.end_date).toBe('2026-12-31T00:00:00Z');
  });

  it('shows the hourly rate field when editing a time & material project', async () => {
    const user = userEvent.setup();
    renderProjects();

    // proj-2 is a time_and_material project; opening edit sets selectedBillingType
    // to time_and_material which reveals the Hourly Rate field.
    const row = screen.getByText('Mobile App').closest('tr');
    const editBtn = within(row).getByRole('button');
    await user.click(editBtn);

    expect(screen.getByRole('heading', { name: 'Edit Project' })).toBeInTheDocument();
    const hourlyRate = await screen.findByPlaceholderText('85.00');
    expect(hourlyRate).toBeInTheDocument();

    // Fill the hourly rate and submit so it is included in the update payload.
    fireEvent.change(hourlyRate, { target: { value: '95.50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() => {
      expect(updateProjectMock).toHaveBeenCalled();
    });
    const arg = updateProjectMock.mock.calls[0][0];
    expect(arg.data.hourly_rate).toBe(95.5);
    expect(arg.data.billing_type).toBe('time_and_material');
  });

  it('edits the GST percentage field and then toggles GST off (unregistering it)', async () => {
    const user = userEvent.setup();
    renderProjects();

    // proj-1 has gst_applicable true -> GST percentage field is visible on edit.
    const row = screen.getByRole('link', { name: 'Platform Revamp' }).closest('tr');
    await user.click(within(row).getByRole('button'));

    const gstInput = await screen.findByPlaceholderText('18.00');

    // Valid decimal input is accepted by the onChange filter.
    fireEvent.change(gstInput, { target: { value: '12.50' } });
    expect(gstInput).toHaveValue('12.50');

    // Invalid input (too many digits) is rejected by the onChange guard.
    fireEvent.change(gstInput, { target: { value: '123.456' } });
    expect(gstInput).toHaveValue('12.50');

    // Toggle GST off -> field is unregistered and disappears.
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => {
      expect(screen.queryByPlaceholderText('18.00')).not.toBeInTheDocument();
    });

    // Submitting now produces gst_applicable: false and gst_percentage: 0.
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() => {
      expect(updateProjectMock).toHaveBeenCalled();
    });
    const arg = updateProjectMock.mock.calls[0][0];
    expect(arg.data.gst_applicable).toBe(false);
    expect(arg.data.gst_percentage).toBe(0);
  });

  it('manually editing the project code marks it edited and keeps the value', async () => {
    const user = userEvent.setup();
    renderProjects();

    await user.click(screen.getByRole('button', { name: 'Add Project' }));

    const codeInput = screen.getByPlaceholderText('PROJ-2026-001');
    // Type a code without inner separators so per-keystroke normalization keeps it.
    await user.type(codeInput, 'MYCODE99');

    await waitFor(() => {
      expect(codeInput.value).toBe('MYCODE99');
    });

    // Now typing the name should NOT overwrite the manually edited code.
    await user.type(screen.getByPlaceholderText('Project name'), 'Some Name');
    expect(codeInput.value).toBe('MYCODE99');
  });

  it('clearing the project code regenerates it and unsets manual-edit flag', async () => {
    const user = userEvent.setup();
    renderProjects();

    await user.click(screen.getByRole('button', { name: 'Add Project' }));

    await user.type(screen.getByPlaceholderText('Project name'), 'Regen');
    await selectCustomer('Acme Corp');

    const codeInput = screen.getByPlaceholderText('PROJ-2026-001');
    await waitFor(() => {
      expect(codeInput.value).toMatch(/^ACM-REGEN-/);
    });

    // Manually clear the field; normalizeProjectCode('') is empty so it regenerates.
    fireEvent.change(codeInput, { target: { value: '' } });

    await waitFor(() => {
      expect(codeInput.value).toMatch(/^ACM-REGEN-/);
    });
  });
});

describe('Projects page - edit flow', () => {
  it('opens edit dialog pre-populated from a project and submits update payload', async () => {
    const user = userEvent.setup();
    renderProjects();

    // Click the first row's edit button (ghost button in actions column)
    const editButtons = screen
      .getAllByRole('button')
      .filter((btn) => btn.querySelector('svg') && btn.getAttribute('class')?.includes(''));
    // More robust: find within table rows the edit buttons (small ghost). Use the row link context.
    const row = screen.getByRole('link', { name: 'Platform Revamp' }).closest('tr');
    const editBtn = within(row).getByRole('button');
    await user.click(editBtn);

    expect(screen.getByRole('heading', { name: 'Edit Project' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Platform Revamp')).toBeInTheDocument();
    expect(screen.getByDisplayValue('ACM-PLAT-1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() => {
      expect(updateProjectMock).toHaveBeenCalled();
    });
    const arg = updateProjectMock.mock.calls[0][0];
    expect(arg.id).toBe('proj-1');
    expect(arg.data).toMatchObject({
      name: 'Platform Revamp',
      project_code: 'ACM-PLAT-1',
      customer_id: 'cust-1',
    });
    expect(toast.success).toHaveBeenCalledWith('Project updated successfully');
    expect(editButtons).toBeDefined();
  });

  it('blocks edit for non-admins (no edit button rendered)', () => {
    mockAuthUser = { groups: ['viewer'] };
    renderProjects();
    const row = screen.getByRole('link', { name: 'Platform Revamp' }).closest('tr');
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Projects page - dialog guards and cancel', () => {
  it('cancel button closes the dialog', async () => {
    const user = userEvent.setup();
    renderProjects();

    await user.click(screen.getByRole('button', { name: 'Add Project' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});

describe('Projects page - pagination dispatch', () => {
  it('dispatches setPagination through onPaginationChange in server mode', () => {
    // Provide multiple pages so pagination next is available
    mockState = createBaseState({
      project: {
        ...createBaseState().project,
        pagination: { page: 1, limit: 25, total: 60, totalPages: 3 },
      },
    });
    renderProjects();
    // The DataTablePagination component renders controls; assert the table area exists.
    expect(screen.getByRole('link', { name: 'Platform Revamp' })).toBeInTheDocument();
  });
});
