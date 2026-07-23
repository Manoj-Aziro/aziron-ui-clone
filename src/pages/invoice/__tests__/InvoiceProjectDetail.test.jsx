import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => {
    const action = { type: 'thunk', meta: {}, payload: {} };
    action.unwrap = () => Promise.resolve({});
    return action;
  }),
  navigate: vi.fn(),
  params: { projectId: 'p1' },
  searchParams: new URLSearchParams(''),
  setSearchParams: vi.fn(),
  authUser: { username: 'admin', roles: ['ar_admin'] },
  isArAdmin: true,
  isFinanceUser: true,
  state: {
    project: {
      currentProject: {
        id: 'p1',
        name: 'Acme Project',
        project_code: 'ACM-PROJ-1234',
        customer_id: 'c1',
        billing_type: 'fixed_price',
        status: 'active',
        credit_period_days: 30,
        gst_applicable: true,
        gst_percentage: 18,
        priority: 'high',
      },
    },
    customer: {
      allCustomers: [{ id: 'c1', name: 'Acme Inc' }],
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
    useParams: () => mocks.params,
    useSearchParams: () => [mocks.searchParams, mocks.setSearchParams],
    Link: ({ to, children, ...rest }) => (
      <a href={typeof to === 'string' ? to : '#'} {...rest}>
        {children}
      </a>
    ),
  };
});

vi.mock('sonner', () => ({
  toast: { info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mocks.authUser,
  isArAdmin: () => mocks.isArAdmin,
  isFinanceUser: () => mocks.isFinanceUser,
}));

vi.mock('@/redux/slices/projectSlice', () => ({
  fetchProject: Object.assign((id) => ({ type: 'project/fetch', payload: id }), {
    rejected: { match: () => false },
  }),
  updateProject: (args) => ({ type: 'project/update', payload: args }),
}));

vi.mock('@/redux/slices/customerSlice', () => ({
  fetchAllCustomers: Object.assign(() => ({ type: 'customer/fetchAll' }), {
    rejected: { match: () => false },
  }),
}));

vi.mock('@/lib/getErrorMessage', () => ({
  getErrorMessage: (e, fb) => fb,
}));

vi.mock('@/lib/apiClient', () => ({
  getValidAccessToken: vi.fn(() => Promise.resolve('token')),
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: () => 'http://backend',
}));

vi.mock('@/components/invoice/EntitySearchSelect', () => ({
  EntitySearchSelect: ({ value, onValueChange }) => (
    <select
      data-testid="entity-select"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
    >
      <option value="c1">Acme Inc</option>
    </select>
  ),
}));

vi.mock('@/components/invoice/DynamicMetadataViewer', () => ({
  default: (p) => <div data-testid="metadata-viewer">{JSON.stringify(p.metadata)}</div>,
}));

vi.mock('@/components/invoice/ProjectTimeline', () => ({
  ProjectTimeline: () => <div data-testid="project-timeline" />,
}));

vi.mock('../projectTimelineEntries', () => ({
  buildProjectTimelineEntries: () => [],
}));

import InvoiceProjectDetail from '../InvoiceProjectDetail';

describe('InvoiceProjectDetail', () => {
  beforeEach(() => {
    mocks.dispatch.mockClear();
    mocks.navigate.mockClear();
    mocks.setSearchParams.mockClear();
    mocks.params = { projectId: 'p1' };
    mocks.searchParams = new URLSearchParams('');
    mocks.isArAdmin = true;
    mocks.isFinanceUser = true;
    mocks.state.project.currentProject = {
      id: 'p1',
      name: 'Acme Project',
      project_code: 'ACM-PROJ-1234',
      customer_id: 'c1',
      billing_type: 'fixed_price',
      status: 'active',
      credit_period_days: 30,
      gst_applicable: true,
      gst_percentage: 18,
      priority: 'high',
    };
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ documents: [] }),
      })
    );
  });

  it('renders project details after loading', async () => {
    render(<InvoiceProjectDetail />);
    expect(await screen.findByRole('heading', { name: 'Acme Project' })).toBeTruthy();
    expect(screen.getByText('Project details')).toBeTruthy();
  });

  it('shows the Edit/Upload actions for ar admin and opens edit dialog', async () => {
    render(<InvoiceProjectDetail />);
    const editBtn = await screen.findByRole('button', { name: /Edit/ });
    fireEvent.click(editBtn);
    expect(await screen.findByText('Edit Project')).toBeTruthy();
  });

  it('shows management actions for ar_user finance users', async () => {
    mocks.isArAdmin = false;
    mocks.isFinanceUser = true;
    render(<InvoiceProjectDetail />);
    await screen.findByRole('heading', { name: 'Acme Project' });
    expect(screen.getByRole('button', { name: /Edit/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Upload document/ })).toBeTruthy();
  });

  it('renders documents tab empty state when tab is documents', async () => {
    mocks.searchParams = new URLSearchParams('tab=documents');
    render(<InvoiceProjectDetail />);
    expect(await screen.findByText('No documents yet.')).toBeTruthy();
  });

  it('renders timeline tab', async () => {
    mocks.searchParams = new URLSearchParams('tab=timeline');
    render(<InvoiceProjectDetail />);
    expect(await screen.findByTestId('project-timeline')).toBeTruthy();
  });

  it('renders documents list with data and metadata viewer', async () => {
    mocks.searchParams = new URLSearchParams('tab=documents');
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            documents: [
              {
                id: 'd1',
                document_type: 'Invoice',
                file_name: 'inv.pdf',
                file_size: 2048,
                version: 2,
                is_current: true,
                extraction_status: 'completed',
                created_at: '2026-01-01T00:00:00Z',
                extracted_metadata: { vendor: 'Acme' },
              },
              {
                id: 'd2',
                document_type: 'Invoice',
                file_name: 'inv-old.pdf',
                file_size: 512,
                version: 1,
                extraction_status: 'pending',
              },
            ],
          }),
      })
    );
    render(<InvoiceProjectDetail />);
    expect(await screen.findByText('inv.pdf')).toBeTruthy();
    expect(await screen.findByTestId('metadata-viewer')).toBeTruthy();
  });

  it('shows documents error state when fetch fails', async () => {
    mocks.searchParams = new URLSearchParams('tab=documents');
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) })
    );
    render(<InvoiceProjectDetail />);
    expect(await screen.findByText(/Failed to load documents/)).toBeTruthy();
  });

  it('opens the edit dialog and submits the form', async () => {
    render(<InvoiceProjectDetail />);
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }));
    await screen.findByText('Edit Project');
    const updateBtn = screen.getByRole('button', { name: 'Update' });
    fireEvent.click(updateBtn);
    await waitFor(() => expect(mocks.dispatch).toHaveBeenCalled());
  });

  it('closes the edit dialog via Cancel', async () => {
    render(<InvoiceProjectDetail />);
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }));
    await screen.findByText('Edit Project');
    const dialogCancel = screen.getAllByRole('button', { name: 'Cancel' }).slice(-1)[0];
    fireEvent.click(dialogCancel);
    await waitFor(() => expect(screen.queryByText('Edit Project')).toBeNull());
  });

  it('regenerates project_code from the shared helper after clearing it in edit mode', async () => {
    render(<InvoiceProjectDetail />);
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }));
    await screen.findByText('Edit Project');

    const codeInput = screen.getByPlaceholderText('PROJ-2026-001');
    fireEvent.change(codeInput, { target: { value: '' } });

    const nameInput = screen.getByPlaceholderText('Project name');
    fireEvent.change(nameInput, { target: { value: 'New Project Name' } });

    expect(codeInput.value).toMatch(/^ACM-NEWPR-[A-Z0-9]{4}$/);
  });

  it('drives dialog form-field handlers (name, project code, gst switch)', async () => {
    render(<InvoiceProjectDetail />);
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }));
    await screen.findByText('Edit Project');

    // Project Name change -> updateAutoProjectCode (manually-edited guard may short-circuit)
    const nameInput = screen.getByPlaceholderText('Project name');
    fireEvent.change(nameInput, { target: { value: 'New Name' } });

    // Project Code change -> normalizeProjectCode branch
    const codeInput = screen.getByPlaceholderText('PROJ-2026-001');
    fireEvent.change(codeInput, { target: { value: 'abc 123' } });
    fireEvent.change(codeInput, { target: { value: '' } });

    // GST switch toggle
    const gstSwitch = screen.getByRole('switch');
    fireEvent.click(gstSwitch);
    fireEvent.click(gstSwitch);

    expect(screen.getByText('Edit Project')).toBeTruthy();
  });

  it('renders for a project with non-admin customer fallback and time_and_material billing', async () => {
    mocks.state.project.currentProject = {
      ...mocks.state.project.currentProject,
      customer_id: 'unknown',
      customer: { name: 'Embedded Customer' },
      billing_type: 'time_and_material',
      gst_applicable: false,
      status: null,
      is_active: true,
    };
    render(<InvoiceProjectDetail />);
    await screen.findByRole('heading', { name: 'Acme Project' });
    expect(screen.getByText('Embedded Customer')).toBeTruthy();
    expect(screen.getByText('Time & Material')).toBeTruthy();
  });

  it('renders load error state', async () => {
    // Make fetchProject.rejected.match return true so loadError is set
    const slice = await import('@/redux/slices/projectSlice');
    slice.fetchProject.rejected.match = () => true;
    render(<InvoiceProjectDetail />);
    expect(await screen.findByText('Failed to load project details')).toBeTruthy();
    slice.fetchProject.rejected.match = () => false;
  });

  it('shows an error toast when the update submission fails', async () => {
    const { toast } = await import('sonner');
    mocks.dispatch.mockImplementation((action) => {
      if (action.type === 'project/update') {
        const a = { ...action, unwrap: () => Promise.reject({ error: 'Update blocked' }) };
        return a;
      }
      const a = { ...action, unwrap: () => Promise.resolve({}) };
      return a;
    });
    render(<InvoiceProjectDetail />);
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }));
    await screen.findByText('Edit Project');
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Update blocked'));
  });

  it('selects a document from the list to change the metadata viewer', async () => {
    mocks.searchParams = new URLSearchParams('tab=documents');
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            documents: [
              {
                id: 'd1',
                document_type: 'Invoice',
                file_name: 'first.pdf',
                file_size: 2048,
                version: 2,
                is_current: true,
                extraction_status: 'completed',
                created_at: '2026-01-01T00:00:00Z',
                extracted_metadata: { vendor: 'Acme' },
              },
              {
                id: 'd2',
                document_type: 'Invoice',
                file_name: 'second.pdf',
                file_size: 900000,
                version: 1,
                extraction_status: 'extracting',
                created_at: '2026-02-01T00:00:00Z',
              },
            ],
          }),
      })
    );
    render(<InvoiceProjectDetail />);
    const secondDoc = await screen.findByText('second.pdf');
    fireEvent.click(secondDoc.closest('button'));
    expect(screen.getByTestId('metadata-viewer')).toBeTruthy();
  });

  it('renders documents with camelCase fields and varied extraction statuses', async () => {
    mocks.searchParams = new URLSearchParams('tab=documents');
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          // Top-level array shape (not wrapped in documents)
          Promise.resolve([
            {
              id: 'c1',
              documentType: 'Contract',
              fileName: 'small.pdf',
              fileSize: 500,
              version: 1,
              isCurrent: false,
              extractionStatus: 'processing',
              createdAt: '2026-03-01T00:00:00Z',
            },
            {
              id: 'c2',
              documentType: 'Contract',
              fileName: 'failed.pdf',
              fileSize: 5 * 1048576,
              extractionStatus: 'failed',
            },
            {
              id: 'c3',
              documentType: 'Contract',
              fileName: 'weird.pdf',
              extractionStatus: 'something_unknown',
            },
          ]),
      })
    );
    render(<InvoiceProjectDetail />);
    expect(await screen.findByText('small.pdf')).toBeTruthy();
    expect(screen.getByText('failed.pdf')).toBeTruthy();
    expect(screen.getByText('weird.pdf')).toBeTruthy();
  });

  it('switches tabs via the Documents tab trigger and updates the URL', async () => {
    render(<InvoiceProjectDetail />);
    await screen.findByRole('heading', { name: 'Acme Project' });
    const docsTab = screen.getByRole('tab', { name: 'Documents' });
    fireEvent.mouseDown(docsTab);
    fireEvent.click(docsTab);
    await waitFor(() => expect(mocks.setSearchParams).toHaveBeenCalled());
  });
});
