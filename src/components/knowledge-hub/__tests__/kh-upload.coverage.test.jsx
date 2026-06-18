import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { KHubUpload } from '../kh-upload';

// Hoisted mock holders so we can reconfigure per-test.
const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {},
  // react-hook-form controls
  watchValue: { name: '', description: '' },
  handleSubmitData: {},
  // utils
  handleFileUpload: vi.fn(),
  handleInput: vi.fn(),
  initDB: vi.fn(),
  uploadFiles: vi.fn(),
  // apiClient
  put: vi.fn(),
  // appConnections
  fetchMicrosoftConnections: vi.fn(),
  startMicrosoftConnection: vi.fn(),
  // slice actions
  toggleModal: vi.fn((v) => ({ type: 'toggleModal', payload: v })),
  setCloudConnections: vi.fn((v) => ({ type: 'setCloudConnections', payload: v })),
  setTabValue: vi.fn((v) => ({ type: 'setTabValue', payload: v })),
  // queryUtils
  invalidateQueries: vi.fn(),
  // toast
  toastError: vi.fn(),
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

// Source imports iconsArr/handleFileUpload from the @ alias specifier...
vi.mock('@/components/knowledge-hub/utils', () => ({
  handleFileUpload: (...args) => mocks.handleFileUpload(...args),
  iconsArr: [
    { src: '/onedrive.svg', alt: 'OneDrive' },
    { src: '/gdrive.svg', alt: 'Google Drive' },
    { src: '/notion.svg', alt: 'Notion' },
  ],
  initDB: (...args) => mocks.initDB(...args),
}));

// ...and initDB from the relative specifier (same module, different id).
vi.mock('../utils', () => ({
  handleFileUpload: (...args) => mocks.handleFileUpload(...args),
  iconsArr: [
    { src: '/onedrive.svg', alt: 'OneDrive' },
    { src: '/gdrive.svg', alt: 'Google Drive' },
    { src: '/notion.svg', alt: 'Notion' },
  ],
  initDB: (...args) => mocks.initDB(...args),
}));

vi.mock('../utils/form-utils', () => ({
  handleInput: (...args) => mocks.handleInput(...args),
  uploadFiles: (...args) => mocks.uploadFiles(...args),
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
  default: ({ loading }) => (
    <div data-testid="kh-footer">Footer {loading ? '(loading)' : '(idle)'}</div>
  ),
}));

vi.mock('react-hook-form', () => ({
  useFormContext: () => ({ register: () => ({}), formState: { errors: {} } }),
  FormProvider: ({ children }) => <div data-testid="form-provider">{children}</div>,
  useForm: () => ({
    handleSubmit: (fn) => (e) => {
      e?.preventDefault?.();
      return fn(mocks.handleSubmitData);
    },
    watch: () => mocks.watchValue,
  }),
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    put: (...args) => mocks.put(...args),
  },
}));

vi.mock('@/lib/appConnections', () => ({
  fetchMicrosoftConnections: (...args) => mocks.fetchMicrosoftConnections(...args),
  startMicrosoftConnection: (...args) => mocks.startMicrosoftConnection(...args),
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  toggleModal: (...args) => mocks.toggleModal(...args),
  setCloudConnections: (...args) => mocks.setCloudConnections(...args),
  setTabValue: (...args) => mocks.setTabValue(...args),
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: (...args) => mocks.invalidateQueries(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/components/drop-zone', () => ({
  default: ({ children, onDrop }) => (
    <div
      data-testid="drop-zone"
      role="button"
      tabIndex={0}
      onClick={() => onDrop?.({ target: { files: ['dropped-file'] } })}
    >
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/dialog', () => ({
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogDescription: ({ children }) => <p>{children}</p>,
}));

// Helper to build an EDIT-mode state that triggers showNameDescFields.
function editState(overrides = {}) {
  return {
    tableData: [],
    fileValidationError: null,
    isModalOpen: 'edit',
    resource: {
      id: 'res-1',
      name: 'My Hub',
      description: 'Desc',
      collection_name: 'coll-1',
      collections: [],
    },
    ...overrides,
  };
}

describe('KHubUpload (coverage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = {
      tableData: [],
      fileValidationError: null,
      isModalOpen: 'add',
      resource: null,
    };
    mocks.watchValue = { name: '', description: '' };
    mocks.handleSubmitData = { name: 'New Name', description: 'New Desc' };
    mocks.fetchMicrosoftConnections.mockReset();
    mocks.startMicrosoftConnection.mockReset();
    mocks.initDB.mockReset();
    mocks.uploadFiles.mockReset();
    mocks.put.mockReset();
  });

  it('renders OneDrive icon enabled and others disabled', () => {
    render(<KHubUpload />);

    const oneDriveBtn = screen.getByAltText('OneDrive').closest('button');
    const gdriveBtn = screen.getByAltText('Google Drive').closest('button');

    expect(oneDriveBtn).not.toBeDisabled();
    expect(oneDriveBtn).toHaveAttribute('title', 'Connect OneDrive');
    expect(gdriveBtn).toBeDisabled();
    expect(gdriveBtn).toHaveAttribute('title', 'Google Drive — coming soon');
  });

  it('handleCloudIconClick: OneDrive with existing connections dispatches cloud connections + tab', async () => {
    mocks.fetchMicrosoftConnections.mockResolvedValue([{ id: 'c1' }]);

    render(<KHubUpload />);
    fireEvent.click(screen.getByAltText('OneDrive').closest('button'));

    await waitFor(() => {
      expect(mocks.setCloudConnections).toHaveBeenCalledWith([{ id: 'c1' }]);
    });
    expect(mocks.setTabValue).toHaveBeenCalledWith('cloud-connections');
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('handleCloudIconClick: OneDrive with no connections starts connection and redirects', async () => {
    mocks.fetchMicrosoftConnections.mockResolvedValue([]);
    mocks.startMicrosoftConnection.mockResolvedValue('https://login.example/start');

    render(<KHubUpload />);
    fireEvent.click(screen.getByAltText('OneDrive').closest('button'));

    await waitFor(() => {
      expect(mocks.startMicrosoftConnection).toHaveBeenCalled();
    });
    expect(mocks.setCloudConnections).not.toHaveBeenCalled();
  });

  it('handleCloudIconClick: OneDrive failure shows toast error', async () => {
    mocks.fetchMicrosoftConnections.mockRejectedValue(new Error('network'));

    render(<KHubUpload />);
    fireEvent.click(screen.getByAltText('OneDrive').closest('button'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to connect to OneDrive');
    });
  });

  it('handleCloudIconClick: non-OneDrive icons are disabled so handler is not invoked', () => {
    render(<KHubUpload />);
    const gdriveBtn = screen.getByAltText('Google Drive').closest('button');
    fireEvent.click(gdriveBtn);

    expect(mocks.fetchMicrosoftConnections).not.toHaveBeenCalled();
  });

  it('EDIT mode with empty collections shows name/description fields and footer', () => {
    mocks.selectorState = editState();

    render(<KHubUpload />);

    expect(screen.getByTestId('form-provider')).toBeInTheDocument();
    expect(screen.getByTestId('editable-input')).toBeInTheDocument();
    expect(screen.getByTestId('editable-textarea')).toBeInTheDocument();
    expect(screen.getByTestId('kh-footer')).toHaveTextContent('(idle)');
    expect(screen.queryByText('Create Knowledge Hub')).not.toBeInTheDocument();
  });

  it('EDIT mode with collections AND table data renders plain div (no name/desc fields)', () => {
    mocks.selectorState = editState({
      tableData: [{ id: 1 }],
      resource: {
        id: 'res-2',
        name: 'Full Hub',
        description: 'd',
        collection_name: 'c',
        collections: [{ id: 'col-1' }],
      },
    });

    render(<KHubUpload />);

    expect(screen.queryByTestId('form-provider')).not.toBeInTheDocument();
    expect(screen.queryByTestId('editable-input')).not.toBeInTheDocument();
    expect(screen.queryByTestId('kh-footer')).not.toBeInTheDocument();
  });

  it('onSubmit: uploads files when IndexedDB has data, then closes modal and invalidates', async () => {
    mocks.selectorState = editState();
    const file = new File(['hello'], 'a.txt', { type: 'text/plain' });
    const getAll = vi.fn().mockResolvedValue([file]);
    const tx = {
      objectStore: vi.fn(() => ({ getAll })),
      done: Promise.resolve(),
    };
    mocks.initDB.mockResolvedValue({ transaction: vi.fn(() => tx) });
    mocks.put.mockResolvedValue({});
    mocks.uploadFiles.mockResolvedValue({});

    render(<KHubUpload />);
    fireEvent.submit(screen.getByTestId('form-provider').querySelector('form'));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith('/api/v1/vectordb/res-1', expect.any(Object));
    });

    await waitFor(() => {
      expect(mocks.uploadFiles).toHaveBeenCalled();
    });

    const [formArg, dbId] = mocks.uploadFiles.mock.calls[0];
    expect(formArg).toBeInstanceOf(FormData);
    expect(dbId).toBe('res-1');
    expect(formArg.get('collection_name')).toBe('coll-1');

    expect(mocks.toggleModal).toHaveBeenCalledWith(false);
    expect(mocks.invalidateQueries).toHaveBeenCalled();
  });

  it('onSubmit: with empty store and no changes throws and is caught (no upload, no close)', async () => {
    mocks.selectorState = editState();
    // hasChanges false: watch values match resource values
    mocks.watchValue = { name: 'My Hub', description: 'Desc' };

    const getAll = vi.fn().mockResolvedValue([]);
    const tx = {
      objectStore: vi.fn(() => ({ getAll })),
      done: Promise.resolve(),
    };
    mocks.initDB.mockResolvedValue({ transaction: vi.fn(() => tx) });

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(<KHubUpload />);
    fireEvent.submit(screen.getByTestId('form-provider').querySelector('form'));

    await waitFor(() => {
      expect(errSpy).toHaveBeenCalled();
    });
    expect(mocks.put).not.toHaveBeenCalled();
    expect(mocks.uploadFiles).not.toHaveBeenCalled();
    expect(mocks.toggleModal).not.toHaveBeenCalled();

    errSpy.mockRestore();
  });

  it('onSubmit: store empty but changes present -> PUT runs but no file upload', async () => {
    mocks.selectorState = editState();
    // hasChanges true: watch differs from resource
    mocks.watchValue = { name: 'Changed', description: 'Desc' };

    const getAll = vi.fn().mockResolvedValue([]);
    const tx = {
      objectStore: vi.fn(() => ({ getAll })),
      done: Promise.resolve(),
    };
    mocks.initDB.mockResolvedValue({ transaction: vi.fn(() => tx) });
    mocks.put.mockResolvedValue({});

    render(<KHubUpload />);
    fireEvent.submit(screen.getByTestId('form-provider').querySelector('form'));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalled();
    });
    expect(mocks.uploadFiles).not.toHaveBeenCalled();
    expect(mocks.toggleModal).toHaveBeenCalledWith(false);
  });

  it('onSubmit: API failure is caught and modal stays open', async () => {
    mocks.selectorState = editState();
    mocks.watchValue = { name: 'Changed', description: 'Desc' };

    const getAll = vi.fn().mockResolvedValue([]);
    const tx = {
      objectStore: vi.fn(() => ({ getAll })),
      done: Promise.resolve(),
    };
    mocks.initDB.mockResolvedValue({ transaction: vi.fn(() => tx) });
    mocks.put.mockRejectedValue(new Error('boom'));

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(<KHubUpload />);
    fireEvent.submit(screen.getByTestId('form-provider').querySelector('form'));

    await waitFor(() => {
      expect(errSpy).toHaveBeenCalledWith('Error updating knowledge hub:', expect.any(Error));
    });
    expect(mocks.toggleModal).not.toHaveBeenCalled();

    errSpy.mockRestore();
  });

  it('onSubmit: uses resource.collection fallback when collection_name absent', async () => {
    mocks.selectorState = editState({
      resource: {
        id: 'res-9',
        name: 'My Hub',
        description: 'Desc',
        collection: 'fallback-coll',
        collections: [],
      },
    });
    const file = new File(['x'], 'b.txt', { type: 'text/plain' });
    const getAll = vi.fn().mockResolvedValue([file]);
    const tx = {
      objectStore: vi.fn(() => ({ getAll })),
      done: Promise.resolve(),
    };
    mocks.initDB.mockResolvedValue({ transaction: vi.fn(() => tx) });
    mocks.put.mockResolvedValue({});
    mocks.uploadFiles.mockResolvedValue({});

    render(<KHubUpload />);
    fireEvent.submit(screen.getByTestId('form-provider').querySelector('form'));

    await waitFor(() => {
      expect(mocks.uploadFiles).toHaveBeenCalled();
    });
    const [formArg, dbId] = mocks.uploadFiles.mock.calls[0];
    expect(formArg.get('collection_name')).toBe('fallback-coll');
    expect(dbId).toBe('res-9');
  });

  it('renders validation error text when present in plain (non-form) view', () => {
    mocks.selectorState = editState({
      tableData: [{ id: 1 }],
      fileValidationError: 'too big',
      resource: {
        id: 'r',
        name: 'n',
        description: 'd',
        collection_name: 'c',
        collections: [{ id: 'x' }],
      },
    });

    render(<KHubUpload />);
    expect(screen.getByText('too big')).toBeInTheDocument();
  });
});
