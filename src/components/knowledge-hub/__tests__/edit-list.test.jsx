import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import EditList from '../edit-list';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {
    resource: { id: 'r1', name: 'Hub Edit', description: 'Desc' },
    tableData: [],
    isLoading: false,
    isModalOpen: 'edit',
  },
  apiPut: vi.fn(),
  uploadFiles: vi.fn(),
  initDB: vi.fn(),
  invalidateQueries: vi.fn(),
  handleSubmitFn: null,
  toggleModal: vi.fn((payload) => ({ type: 'kHub/toggleModal', payload })),
  setSelectedConnection: vi.fn((c) => ({ type: 'setSelectedConnection', payload: c })),
  startMicrosoftConnection: vi.fn(),
  toastError: vi.fn(),
  formatToDDMMYYYY: vi.fn(() => '01/01/2026'),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback }),
}));

vi.mock('react-hook-form', () => ({
  FormProvider: ({ children }) => <>{children}</>,
  useForm: () => ({
    defaultValues: {},
    handleSubmit: (cb) => {
      mocks.handleSubmitFn = cb;
      return (e) => {
        e?.preventDefault?.();
        return cb({ name: 'Hub Edit', description: 'Desc' });
      };
    },
    watch: () => ({ name: 'Hub Edit', description: 'Desc' }),
  }),
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    put: (...args) => mocks.apiPut(...args),
  },
}));

vi.mock('../utils', () => ({
  initDB: (...args) => mocks.initDB(...args),
  formatToDDMMYYYY: (...args) => mocks.formatToDDMMYYYY(...args),
}));

vi.mock('../utils/form-utils', () => ({
  uploadFiles: (...args) => mocks.uploadFiles(...args),
}));

vi.mock('@/lib/appConnections', () => ({
  startMicrosoftConnection: (...args) => mocks.startMicrosoftConnection(...args),
}));

vi.mock('sonner', () => ({
  toast: { error: (...args) => mocks.toastError(...args) },
}));

vi.mock('../KhOneDriveFilePicker', () => ({
  default: () => <div data-testid="onedrive-picker" />,
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: (...args) => mocks.invalidateQueries(...args),
  },
}));

vi.mock('@/redux/slices/kHubSlice', async () => {
  const actual = await vi.importActual('@/redux/slices/kHubSlice');
  return {
    ...actual,
    toggleModal: (...args) => mocks.toggleModal(...args),
  };
});

vi.mock('../comp/editable-input', () => ({
  default: () => <input aria-label="editable-name" />,
}));

vi.mock('../comp/editable-textarea', () => ({
  default: () => <textarea aria-label="editable-description" />,
}));

vi.mock('../comp/files-list-header', () => ({ default: () => <div>HeaderMock</div> }));
vi.mock('../files-list-table', () => ({ default: () => <div>TableMock</div> }));
vi.mock('../kh-footer', () => ({ default: () => <div>FooterMock</div> }));

vi.mock('../../ui/dialog', () => ({
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogDescription: ({ children }) => <p>{children}</p>,
}));

describe('EditList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = {
      resource: { id: 'r1', name: 'Hub Edit', description: 'Desc' },
      tableData: [],
      isLoading: false,
      isModalOpen: 'edit',
      selectedConnection: null,
      cloudConnections: [],
    };
    mocks.initDB.mockResolvedValue({
      transaction: () => ({
        objectStore: () => ({ getAll: vi.fn().mockResolvedValue([]) }),
        done: Promise.resolve(),
      }),
    });
  });

  it('renders editable controls in edit mode', () => {
    render(<EditList />);

    expect(screen.getByLabelText('editable-name')).toBeInTheDocument();
    expect(screen.getByLabelText('editable-description')).toBeInTheDocument();
    expect(screen.getByText('HeaderMock')).toBeInTheDocument();
  });

  it('submits form and handles no-change path safely', async () => {
    const { container } = render(<EditList />);

    fireEvent.submit(container.querySelector('form'));

    expect(mocks.initDB).toHaveBeenCalled();
  });

  it('submits with stored files: puts resource and uploads files', async () => {
    mocks.apiPut.mockResolvedValue({});
    mocks.uploadFiles.mockResolvedValue({});
    mocks.initDB.mockResolvedValue({
      transaction: () => ({
        objectStore: () => ({ getAll: vi.fn().mockResolvedValue([{ name: 'f.csv' }]) }),
        done: Promise.resolve(),
      }),
    });
    mocks.selectorState = {
      resource: {
        id: 'r1',
        name: 'Hub Edit',
        description: 'Desc',
        collection: 'col-x',
      },
      tableData: [],
      isLoading: false,
      isModalOpen: 'edit',
      selectedConnection: null,
      cloudConnections: [],
    };

    const { container } = render(<EditList />);
    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith(
        '/api/v1/vectordb/r1',
        expect.objectContaining({ name: 'Hub Edit' })
      );
      expect(mocks.uploadFiles).toHaveBeenCalled();
      expect(mocks.invalidateQueries).toHaveBeenCalled();
    });
  });

  it('renders ADD mode title and description', () => {
    mocks.selectorState = {
      resource: null,
      tableData: [],
      isLoading: false,
      isModalOpen: 'add',
      selectedConnection: null,
      cloudConnections: [],
    };
    render(<EditList />);
    expect(screen.getByText('Create Knowledge Hub')).toBeInTheDocument();
  });

  it('shows the attached-files count badge when files exist', () => {
    mocks.selectorState = {
      resource: { id: 'r1', name: 'Hub Edit', description: 'Desc' },
      tableData: [{ id: 1 }, { id: 2 }],
      isLoading: false,
      isModalOpen: 'edit',
      selectedConnection: null,
      cloudConnections: [],
    };
    render(<EditList />);
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('switches to the cloud view and shows the connection picker', () => {
    mocks.selectorState = {
      resource: { id: 'r1', name: 'Hub Edit', description: 'Desc' },
      tableData: [],
      isLoading: false,
      isModalOpen: 'edit',
      selectedConnection: null,
      cloudConnections: [{ id: 'c1', account_email: 'a@x.com', created_at: '2026-01-01' }],
    };
    render(<EditList />);

    fireEvent.click(screen.getByText('Add from Cloud'));
    expect(screen.getByText(/Choose an OneDrive connection/)).toBeInTheDocument();
    expect(screen.getByText('a@x.com')).toBeInTheDocument();
  });

  it('selects a cloud connection from the picker', () => {
    mocks.selectorState = {
      resource: { id: 'r1', name: 'Hub Edit', description: 'Desc' },
      tableData: [],
      isLoading: false,
      isModalOpen: 'edit',
      selectedConnection: null,
      cloudConnections: [{ id: 'c1', account_email: 'a@x.com', created_at: '2026-01-01' }],
    };
    render(<EditList />);

    fireEvent.click(screen.getByText('Add from Cloud'));
    fireEvent.click(screen.getByText('a@x.com'));
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('shows the empty-connections state and connects a new account', async () => {
    mocks.startMicrosoftConnection.mockResolvedValue('https://login');
    delete window.location;
    window.location = { href: '' };
    mocks.selectorState = {
      resource: { id: 'r1', name: 'Hub Edit', description: 'Desc' },
      tableData: [],
      isLoading: false,
      isModalOpen: 'edit',
      selectedConnection: null,
      cloudConnections: [],
    };
    render(<EditList />);

    fireEvent.click(screen.getByText('Add from Cloud'));
    expect(screen.getByText('No OneDrive connections yet')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Connect OneDrive'));
    await waitFor(() => {
      expect(mocks.startMicrosoftConnection).toHaveBeenCalled();
    });
  });

  it('renders the file picker when a connection is selected', () => {
    mocks.selectorState = {
      resource: { id: 'r1', name: 'Hub Edit', description: 'Desc' },
      tableData: [],
      isLoading: false,
      isModalOpen: 'edit',
      selectedConnection: { id: 'c1', account_email: 'a@x.com' },
      cloudConnections: [{ id: 'c1', account_email: 'a@x.com', created_at: '2026-01-01' }],
    };
    render(<EditList />);

    fireEvent.click(screen.getByText('Add from Cloud'));
    expect(screen.getByTestId('onedrive-picker')).toBeInTheDocument();

    // "Change" button clears the selected connection
    fireEvent.click(screen.getByText('Change'));
    expect(mocks.dispatch).toHaveBeenCalled();
  });
});
