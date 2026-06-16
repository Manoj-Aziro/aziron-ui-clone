import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { KHubUpload } from '../kh-upload';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {
    tableData: [],
    fileValidationError: null,
    isModalOpen: 'add',
    resource: null,
  },
  handleFileUpload: vi.fn(),
  handleInput: vi.fn(),
  uploadFiles: vi.fn(),
  initDB: vi.fn(),
  apiPut: vi.fn(),
  fetchMicrosoftConnections: vi.fn(),
  startMicrosoftConnection: vi.fn(),
  toastError: vi.fn(),
  setCloudConnections: vi.fn((c) => ({ type: 'setCloudConnections', payload: c })),
  setTabValue: vi.fn((v) => ({ type: 'setTabValue', payload: v })),
  invalidateQueries: vi.fn(),
  onSubmitFn: null,
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key, fallback) => fallback,
  }),
}));

vi.mock('../utils', () => ({
  handleFileUpload: (...args) => mocks.handleFileUpload(...args),
  iconsArr: [
    { src: '/gdrive.svg', alt: 'Google Drive' },
    { src: '/notion.svg', alt: 'Notion' },
    { src: '/onedrive.svg', alt: 'OneDrive' },
  ],
  initDB: (...args) => mocks.initDB(...args),
}));

vi.mock('../utils/form-utils', () => ({
  handleInput: (...args) => mocks.handleInput(...args),
  uploadFiles: (...args) => mocks.uploadFiles(...args),
}));

vi.mock('@/lib/appConnections', () => ({
  fetchMicrosoftConnections: (...args) => mocks.fetchMicrosoftConnections(...args),
  startMicrosoftConnection: (...args) => mocks.startMicrosoftConnection(...args),
}));

vi.mock('sonner', () => ({
  toast: { error: (...args) => mocks.toastError(...args) },
}));

vi.mock('../comp/editable-input', () => ({
  default: ({ name, placeholder }) => (
    <input data-testid="editable-input" name={name} placeholder={placeholder} />
  ),
}));

vi.mock('../comp/editable-textarea', () => ({
  default: ({ name, placeholder }) => (
    <textarea data-testid="editable-textarea" name={name} placeholder={placeholder} />
  ),
}));

vi.mock('../kh-footer', () => ({
  default: ({ loading }) => <div data-testid="kh-footer">Footer {loading ? '(loading)' : ''}</div>,
}));

vi.mock('react-hook-form', () => ({
  FormProvider: ({ children }) => <div data-testid="form-provider">{children}</div>,
  useForm: () => ({
    handleSubmit: (fn) => {
      mocks.onSubmitFn = fn;
      return (e) => {
        e.preventDefault();
        return fn({ name: 'New Name', description: 'New Description' });
      };
    },
    watch: () => ({ name: 'New Name', description: 'New Description' }),
  }),
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    put: (...args) => mocks.apiPut(...args),
    post: vi.fn(),
  },
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  toggleModal: vi.fn((p) => ({ type: 'toggleModal', payload: p })),
  setCloudConnections: (...args) => mocks.setCloudConnections(...args),
  setTabValue: (...args) => mocks.setTabValue(...args),
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: (...args) => mocks.invalidateQueries(...args),
  },
}));

vi.mock('@/components/drop-zone', () => ({
  default: ({ children, onDrop, ...props }) => (
    <div
      data-testid="drop-zone"
      role="button"
      tabIndex={0}
      onClick={() => onDrop?.({ target: { files: ['dropped-file'] } })}
      {...props}
    >
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/dialog', () => ({
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogDescription: ({ children }) => <p>{children}</p>,
}));

describe('KHubUpload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = {
      tableData: [],
      fileValidationError: null,
      isModalOpen: 'add',
      resource: null,
    };
    mocks.onSubmitFn = null;
  });

  it('renders add mode title and upload actions', () => {
    render(<KHubUpload />);

    expect(screen.getByText('Create Knowledge Hub')).toBeInTheDocument();
    expect(screen.getByText('Upload file')).toBeInTheDocument();
    expect(screen.getByAltText('Google Drive')).toBeInTheDocument();
    expect(screen.getByAltText('Notion')).toBeInTheDocument();
  });

  it('calls handleFileUpload on upload button click', () => {
    render(<KHubUpload />);

    const uploadButton = screen.getAllByRole('button', { name: /Upload file/i })[1];
    fireEvent.click(uploadButton);
    expect(mocks.handleFileUpload).toHaveBeenCalledTimes(1);
  });

  it('calls handleInput on drop and shows validation error', () => {
    mocks.selectorState.fileValidationError = 'Invalid file selected';

    render(<KHubUpload />);

    fireEvent.click(screen.getByTestId('drop-zone'));

    expect(mocks.handleInput).toHaveBeenCalled();
    expect(screen.getByText('Invalid file selected')).toBeInTheDocument();
  });

  it('navigates to cloud connections when OneDrive connections exist', async () => {
    mocks.fetchMicrosoftConnections.mockResolvedValue([{ id: 'c1' }]);
    render(<KHubUpload />);

    const oneDriveBtn = screen.getByAltText('OneDrive').closest('button');
    fireEvent.click(oneDriveBtn);

    await waitFor(() => {
      expect(mocks.setCloudConnections).toHaveBeenCalledWith([{ id: 'c1' }]);
      expect(mocks.setTabValue).toHaveBeenCalledWith('cloud-connections');
    });
  });

  it('starts a new OneDrive connection when none exist', async () => {
    mocks.fetchMicrosoftConnections.mockResolvedValue([]);
    mocks.startMicrosoftConnection.mockResolvedValue('https://login');
    delete window.location;
    window.location = { href: '' };
    render(<KHubUpload />);

    fireEvent.click(screen.getByAltText('OneDrive').closest('button'));

    await waitFor(() => {
      expect(mocks.startMicrosoftConnection).toHaveBeenCalled();
    });
  });

  it('shows error toast when OneDrive connection fails', async () => {
    mocks.fetchMicrosoftConnections.mockRejectedValue(new Error('boom'));
    render(<KHubUpload />);

    fireEvent.click(screen.getByAltText('OneDrive').closest('button'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to connect to OneDrive');
    });
  });

  it('renders editable name/description fields and footer in edit mode (empty hub)', () => {
    mocks.selectorState = {
      tableData: [],
      fileValidationError: null,
      isModalOpen: 'edit',
      resource: { id: 'r1', name: 'Hub', description: 'D', collections: [] },
    };
    render(<KHubUpload />);

    expect(screen.getByTestId('form-provider')).toBeInTheDocument();
    expect(screen.getByTestId('kh-footer')).toBeInTheDocument();
  });

  it('submits the edit form: puts resource and uploads stored files', async () => {
    mocks.selectorState = {
      tableData: [],
      fileValidationError: null,
      isModalOpen: 'edit',
      resource: { id: 'r1', name: 'Hub', description: 'D', collections: [], collection: 'col-x' },
    };
    mocks.apiPut.mockResolvedValue({});
    mocks.uploadFiles.mockResolvedValue({});
    mocks.initDB.mockResolvedValue({
      transaction: () => ({
        objectStore: () => ({ getAll: vi.fn().mockResolvedValue([{ name: 'a.csv' }]) }),
        done: Promise.resolve(),
      }),
    });

    const { container } = render(<KHubUpload />);
    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith(
        '/api/v1/vectordb/r1',
        expect.objectContaining({ name: 'New Name' })
      );
      expect(mocks.uploadFiles).toHaveBeenCalled();
      expect(mocks.invalidateQueries).toHaveBeenCalled();
    });
  });

  it('skips update when no stored files and no changes detected', async () => {
    mocks.selectorState = {
      tableData: [],
      fileValidationError: null,
      isModalOpen: 'edit',
      // resource name/description match the watched form values → hasChanges === false
      resource: {
        id: 'r1',
        name: 'New Name',
        description: 'New Description',
        collections: [],
      },
    };
    mocks.initDB.mockResolvedValue({
      transaction: () => ({
        objectStore: () => ({ getAll: vi.fn().mockResolvedValue([]) }),
        done: Promise.resolve(),
      }),
    });

    const { container } = render(<KHubUpload />);
    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(mocks.initDB).toHaveBeenCalled();
    });
    // The no-change guard throws before any PUT.
    expect(mocks.apiPut).not.toHaveBeenCalled();
  });
});
