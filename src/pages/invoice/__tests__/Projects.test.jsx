import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ unwrap: () => Promise.resolve({}) })),
  state: {
    project: {
      projects: [],
      allProjects: [],
      allProjectsLoading: false,
      allProjectsError: null,
      loading: false,
      error: null,
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
    },
    customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
  },
  isArAdmin: true,
  isFinanceUser: true,
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
  getProjects: vi.fn(() => Promise.resolve({ data: [] })),
  generateCsv: vi.fn(() => 'csv'),
  downloadCsv: vi.fn(),
  downloadExcel: vi.fn(),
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

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchProjects: vi.fn((p) => ({ type: 'project/fetch', payload: p })),
  fetchAllProjects: vi.fn(() => ({ type: 'project/fetchAll' })),
  createProject: vi.fn((p) => ({ type: 'project/create', payload: p })),
  updateProject: vi.fn((p) => ({ type: 'project/update', payload: p })),
  setPagination: vi.fn((p) => ({ type: 'project/setPagination', payload: p })),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: vi.fn(() => ({ type: 'customer/fetchAll' })),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getProjects: (...a) => mocks.getProjects(...a),
}));

vi.mock('@/utils/csvHelper', () => ({
  generateCsv: (...a) => mocks.generateCsv(...a),
  downloadCsv: (...a) => mocks.downloadCsv(...a),
  downloadExcel: (...a) => mocks.downloadExcel(...a),
}));

vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange, options = [] }) => (
    <select
      data-testid="entity-select"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
    >
      <option value="" />
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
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

vi.mock('@/components/ui/pagination', () => ({
  DataTablePagination: () => <div data-testid="pagination" />,
}));

import Projects from '../Projects';

const sampleProjects = [
  {
    id: 'p1',
    name: 'Alpha',
    project_code: 'AC-ALPHA-1234',
    customer_id: 'c1',
    billing_type: 'fixed_price',
    gst_applicable: true,
    gst_percentage: 18,
    credit_period_days: 30,
    status: 'active',
  },
  {
    id: 'p2',
    name: 'Beta',
    billing_type: 'time_and_material',
    gst_applicable: false,
    status: 'completed',
    customer_id: 'c1',
  },
];

describe('Projects page', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.dispatch.mockImplementation(() => ({ unwrap: () => Promise.resolve({}) }));
    mocks.state = {
      project: {
        projects: [],
        allProjects: [],
        allProjectsLoading: false,
        allProjectsError: null,
        loading: false,
        error: null,
        pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
      },
      customer: { allCustomers: [{ id: 'c1', name: 'Acme' }] },
    };
    mocks.isArAdmin = true;
    mocks.isFinanceUser = true;
    mocks.toastError.mockClear();
    mocks.toastSuccess.mockClear();
    mocks.toastInfo.mockClear();
    mocks.downloadExcel.mockClear();
    mocks.getProjects.mockResolvedValue({ data: [] });
  });

  it('renders empty state with add button for admin', () => {
    render(<Projects />);
    expect(screen.getByText('projects.title')).toBeInTheDocument();
    expect(screen.getByText('projects.empty.title')).toBeInTheDocument();
  });

  it('renders ar_user finance empty state with add button', () => {
    mocks.isArAdmin = false;
    mocks.isFinanceUser = true;
    render(<Projects />);
    expect(screen.getByText('projects.empty.title')).toBeInTheDocument();
    expect(screen.getAllByText('projects.addButton').length).toBeGreaterThan(0);
  });

  it('renders loading spinner', () => {
    mocks.state.project.loading = true;
    render(<Projects />);
    expect(screen.getByText('Loading projects...')).toBeInTheDocument();
  });

  it('renders error banner', () => {
    mocks.state.project.error = 'boom';
    render(<Projects />);
    expect(screen.getByText('projects.errors.loadErrorText')).toBeInTheDocument();
  });

  it('renders populated table with project rows', () => {
    mocks.state.project.projects = sampleProjects;
    mocks.state.project.pagination.total = 2;
    render(<Projects />);
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
    expect(screen.getByText('Time & Material')).toBeInTheDocument();
  });

  it('opens create dialog for admin', () => {
    render(<Projects />);
    fireEvent.click(screen.getAllByText('projects.addButton')[0]);
    expect(screen.getByText('Create Project')).toBeInTheDocument();
  });

  it('renders populated table for non-finance users without management actions', () => {
    mocks.isArAdmin = false;
    mocks.isFinanceUser = false;
    mocks.state.project.projects = sampleProjects;
    const { container } = render(<Projects />);
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(container.querySelectorAll('table button').length).toBe(0);
  });

  it('filters projects via search input', () => {
    mocks.state.project.projects = sampleProjects;
    render(<Projects />);
    const input = screen.getByLabelText('projects.searchLabel');
    fireEvent.change(input, { target: { value: 'alp' } });
    expect(input.value).toBe('alp');
  });

  it('triggers CSV export', async () => {
    mocks.state.project.projects = sampleProjects;
    mocks.getProjects.mockResolvedValue({ data: sampleProjects });
    render(<Projects />);
    fireEvent.click(screen.getByText('Export CSV'));
    await Promise.resolve();
    expect(mocks.getProjects).toHaveBeenCalled();
  });

  it('triggers Excel export', async () => {
    mocks.state.project.projects = sampleProjects;
    mocks.getProjects.mockResolvedValue({ data: sampleProjects });
    render(<Projects />);
    fireEvent.click(screen.getByText('Export Excel'));
    await waitFor(() => {
      expect(mocks.downloadExcel).toHaveBeenCalledWith(expect.any(Array), 'projects.xlsx');
    });
  });

  it('opens edit dialog from action button and renders full form', () => {
    mocks.state.project.projects = sampleProjects;
    const { container } = render(<Projects />);
    // The actions column edit button is a ghost button inside table rows
    const buttons = container.querySelectorAll('table button');
    expect(buttons.length).toBeGreaterThan(0);
    // First row (Alpha) is gst_applicable
    fireEvent.click(buttons[0]);
    expect(screen.getByText('Edit Project')).toBeInTheDocument();
    // Full form renders: customer, name, project code, billing type, status fields
    expect(screen.getByText('Customer *')).toBeInTheDocument();
    expect(screen.getByText('Project Name *')).toBeInTheDocument();
    expect(screen.getByText('Project Code *')).toBeInTheDocument();
    // GST percentage field visible because sample project is gst_applicable
    expect(screen.getByText('GST Percentage *')).toBeInTheDocument();
  });

  it('opens create dialog and edits form fields including code, name and switches', () => {
    render(<Projects />);
    fireEvent.click(screen.getAllByText('projects.addButton')[0]);
    expect(screen.getByText('Create Project')).toBeInTheDocument();

    // Type a project name -> triggers auto project code generation
    const nameInput = screen.getByPlaceholderText('Project name');
    fireEvent.change(nameInput, { target: { value: 'My Project' } });

    // Edit the project code manually
    const codeInput = screen.getByPlaceholderText('PROJ-2026-001');
    fireEvent.change(codeInput, { target: { value: 'CUST-MYPRO-1234' } });
    expect(codeInput).toBeInTheDocument();

    // Clear the code (regenerates auto code)
    fireEvent.change(codeInput, { target: { value: '' } });

    // Toggle the GST switch on
    const gstSwitch = screen.getByRole('switch');
    fireEvent.click(gstSwitch);
    expect(screen.getByText('GST Percentage *')).toBeInTheDocument();
    // Toggle off again
    fireEvent.click(gstSwitch);

    // Cancel the dialog
    fireEvent.click(screen.getByText('Cancel'));
  });

  it('submits the edit form and updates the project', async () => {
    mocks.state.project.projects = sampleProjects;
    const { container } = render(<Projects />);
    const buttons = container.querySelectorAll('table button');
    fireEvent.click(buttons[buttons.length - 1]);
    expect(screen.getByText('Edit Project')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Update'));
    await waitFor(() => {
      expect(mocks.dispatch).toHaveBeenCalled();
    });
  });

  it('hides create affordance for non-finance users', () => {
    mocks.isArAdmin = false;
    mocks.isFinanceUser = false;
    render(<Projects />);
    expect(screen.getByText('projects.empty.title')).toBeInTheDocument();
    expect(screen.queryByText('projects.addButton')).not.toBeInTheDocument();
  });

  it('shows info toast when CSV export returns no projects', async () => {
    mocks.state.project.projects = sampleProjects;
    mocks.getProjects.mockResolvedValue({ data: [] });
    render(<Projects />);
    fireEvent.click(screen.getByText('Export CSV'));
    await waitFor(() => {
      expect(mocks.toastInfo).toHaveBeenCalledWith('No projects found for export.');
    });
  });

  it('shows error toast when CSV export fails', async () => {
    mocks.state.project.projects = sampleProjects;
    mocks.getProjects.mockRejectedValue(new Error('network'));
    render(<Projects />);
    fireEvent.click(screen.getByText('Export CSV'));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalled();
    });
  });

  it('filters projects to matching rows by search', async () => {
    mocks.state.project.projects = sampleProjects;
    mocks.state.project.allProjects = sampleProjects;
    render(<Projects />);
    const input = screen.getByLabelText('projects.searchLabel');
    fireEvent.change(input, { target: { value: 'beta' } });
    await waitFor(() => {
      expect(screen.getByText('Beta')).toBeInTheDocument();
    });
  });

  it('shows empty-with-search state and clears search', async () => {
    mocks.state.project.projects = sampleProjects;
    render(<Projects />);
    const input = screen.getByLabelText('projects.searchLabel');
    fireEvent.change(input, { target: { value: 'zzz-nomatch' } });
    await waitFor(() => {
      expect(screen.getByText('projects.empty.descriptionWithSearch')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('projects.clearSearch'));
    expect(input.value).toBe('');
  });

  it('renders hourly rate field for time_and_material billing on edit', () => {
    mocks.state.project.projects = sampleProjects;
    const { container } = render(<Projects />);
    const buttons = container.querySelectorAll('table button');
    // Second row (Beta) is time_and_material
    fireEvent.click(buttons[buttons.length - 1]);
    expect(screen.getByText('Edit Project')).toBeInTheDocument();
    expect(screen.getByText('Hourly Rate')).toBeInTheDocument();
  });

  it('edits the GST percentage field value', () => {
    mocks.state.project.projects = sampleProjects;
    const { container } = render(<Projects />);
    const buttons = container.querySelectorAll('table button');
    fireEvent.click(buttons[0]); // Alpha, gst applicable
    const gstInput = screen.getByPlaceholderText('18.00');
    fireEvent.change(gstInput, { target: { value: '12.50' } });
    expect(gstInput.value).toBe('12.50');
    // invalid characters are ignored
    fireEvent.change(gstInput, { target: { value: 'abc' } });
  });

  it('auto-populates project_code from the shared helper when customer and name are entered', () => {
    render(<Projects />);
    fireEvent.click(screen.getAllByText('projects.addButton')[0]);

    fireEvent.change(screen.getByTestId('entity-select'), { target: { value: 'c1' } });
    fireEvent.change(screen.getByPlaceholderText('Project name'), {
      target: { value: 'My Project' },
    });

    const codeInput = screen.getByPlaceholderText('PROJ-2026-001');
    expect(codeInput.value).toMatch(/^ACM-MYPRO-[A-Z0-9]{4}$/);
  });

  it('creates a new project successfully through the dialog form', async () => {
    render(<Projects />);
    fireEvent.click(screen.getAllByText('projects.addButton')[0]);
    expect(screen.getByText('Create Project')).toBeInTheDocument();

    // pick a customer
    fireEvent.change(screen.getByTestId('entity-select'), { target: { value: 'c1' } });
    // name + project code
    fireEvent.change(screen.getByPlaceholderText('Project name'), {
      target: { value: 'New Project' },
    });
    fireEvent.change(screen.getByPlaceholderText('PROJ-2026-001'), {
      target: { value: 'AC-NEWPR-1234' },
    });

    fireEvent.click(screen.getByText('Create'));
    await waitFor(() => {
      expect(mocks.dispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'project/create' })
      );
    });
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Project created successfully')
    );
  });

  it('shows error toast when the create submission fails (api error object)', async () => {
    mocks.dispatch.mockImplementation((action) => {
      if (action.type === 'project/create') {
        return { unwrap: () => Promise.reject({ error: 'Duplicate project code' }) };
      }
      return { unwrap: () => Promise.resolve({}) };
    });
    render(<Projects />);
    fireEvent.click(screen.getAllByText('projects.addButton')[0]);
    fireEvent.change(screen.getByTestId('entity-select'), { target: { value: 'c1' } });
    fireEvent.change(screen.getByPlaceholderText('Project name'), {
      target: { value: 'Dup Project' },
    });
    fireEvent.change(screen.getByPlaceholderText('PROJ-2026-001'), {
      target: { value: 'AC-DUPPR-1234' },
    });
    fireEvent.click(screen.getByText('Create'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Duplicate project code'));
  });

  it('shows the generic error toast when update rejects with no message', async () => {
    mocks.state.project.projects = sampleProjects;
    mocks.dispatch.mockImplementation((action) => {
      if (action.type === 'project/update') {
        return { unwrap: () => Promise.reject({}) };
      }
      return { unwrap: () => Promise.resolve({}) };
    });
    const { container } = render(<Projects />);
    const buttons = container.querySelectorAll('table button');
    fireEvent.click(buttons[buttons.length - 1]);
    expect(screen.getByText('Edit Project')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Update'));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to save project'));
  });

  it('renders status badges for on_hold and unknown statuses', () => {
    mocks.state.project.projects = [
      {
        id: 'h1',
        name: 'HoldProj',
        customer_id: 'c1',
        billing_type: 'fixed_price',
        status: 'on_hold',
      },
      {
        id: 'u1',
        name: 'UnknownProj',
        customer_id: 'c1',
        billing_type: 'fixed_price',
        status: 'weird',
      },
    ];
    mocks.state.project.pagination.total = 2;
    render(<Projects />);
    expect(screen.getByText('HoldProj')).toBeInTheDocument();
    expect(screen.getByText('UnknownProj')).toBeInTheDocument();
  });

  it('renders the table with a project that has no id (plain name span)', () => {
    mocks.state.project.projects = [
      { name: 'NoIdProject', customer_id: 'c1', billing_type: 'fixed_price', status: 'active' },
    ];
    mocks.state.project.pagination.total = 1;
    render(<Projects />);
    expect(screen.getByText('NoIdProject')).toBeInTheDocument();
  });
});
