import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import EditList from '../edit-list';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {},
  apiPut: vi.fn(),
  uploadFiles: vi.fn(),
  initDB: vi.fn(),
  invalidateQueries: vi.fn(),
  startMicrosoftConnection: vi.fn(),
  setSelectedConnection: vi.fn((p) => ({ type: 'kHub/setSelectedConnection', payload: p })),
  toggleModal: vi.fn((p) => ({ type: 'kHub/toggleModal', payload: p })),
  toastError: vi.fn(),
  formValues: { name: 'Hub Edit', description: 'Desc' },
  submitData: { name: 'Hub Edit', description: 'Desc' },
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
    handleSubmit: (cb) => (e) => {
      e?.preventDefault?.();
      return cb(mocks.submitData);
    },
    watch: () => mocks.formValues,
  }),
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    put: (...args) => mocks.apiPut(...args),
  },
}));

vi.mock('../utils', () => ({
  initDB: (...args) => mocks.initDB(...args),
  formatToDDMMYYYY: (input) => `formatted(${input})`,
}));

vi.mock('../utils/form-utils', () => ({
  uploadFiles: (...args) => mocks.uploadFiles(...args),
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: (...args) => mocks.invalidateQueries(...args),
  },
}));

vi.mock('@/lib/appConnections', () => ({
  startMicrosoftConnection: (...args) => mocks.startMicrosoftConnection(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  toggleModal: (...args) => mocks.toggleModal(...args),
  setSelectedConnection: (...args) => mocks.setSelectedConnection(...args),
}));

vi.mock('../comp/editable-input', () => ({
  default: ({ name }) => <input aria-label={`editable-${name}`} />,
}));
vi.mock('../comp/editable-textarea', () => ({
  default: ({ name }) => <textarea aria-label={`editable-${name}`} />,
}));
vi.mock('../comp/files-list-header', () => ({ default: () => <div>HeaderMock</div> }));
vi.mock('../files-list-table', () => ({ default: () => <div>TableMock</div> }));
vi.mock('../kh-footer', () => ({
  default: ({ loading }) => <div data-testid="footer">Footer:{String(loading)}</div>,
}));
vi.mock('../KhOneDriveFilePicker', () => ({
  default: ({ onSuccess }) => (
    <button type="button" onClick={onSuccess} data-testid="file-picker">
      FilePicker
    </button>
  ),
}));

vi.mock('@/assets/svg/onedrive-icon.svg', () => ({ default: 'onedrive.svg' }));

// radix Dialog primitives require a Dialog context - stub them out
vi.mock('@/components/ui/dialog', () => ({
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogDescription: ({ children }) => <p>{children}</p>,
}));

const buildStore = (overrides = {}) => ({
  resource: { id: 'r1', name: 'Hub Edit', description: 'Desc', collection_name: 'col1' },
  tableData: [],
  isLoading: false,
  isModalOpen: 'edit',
  selectedConnection: null,
  cloudConnections: [],
  ...overrides,
});

const makeDb = (rows) => ({
  transaction: () => ({
    objectStore: () => ({ getAll: vi.fn().mockResolvedValue(rows) }),
    done: Promise.resolve(),
  }),
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.selectorState = buildStore();
  mocks.formValues = { name: 'Hub Edit', description: 'Desc' };
  mocks.submitData = { name: 'Hub Edit', description: 'Desc' };
  mocks.initDB.mockResolvedValue(makeDb([]));
  mocks.apiPut.mockResolvedValue({});
  mocks.uploadFiles.mockResolvedValue({});
  mocks.startMicrosoftConnection.mockResolvedValue('https://login.example');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('EditList - add mode', () => {
  it('renders the create title and description in ADD mode', () => {
    mocks.selectorState = buildStore({ isModalOpen: 'add', resource: null });
    render(<EditList />);

    expect(
      screen.getByText(
        'Store the files and knowledge your AI agents will use for answering questions, reasoning, and workflows.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('editable-name')).not.toBeInTheDocument();
    expect(screen.getByText('HeaderMock')).toBeInTheDocument();
    expect(screen.getByText('TableMock')).toBeInTheDocument();
  });
});

describe('EditList - edit mode toggle + badge', () => {
  it('shows the tableData count badge when files are attached', () => {
    mocks.selectorState = buildStore({ tableData: [{ name: 'a' }, { name: 'b' }] });
    render(<EditList />);

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Attached Files')).toBeInTheDocument();
    expect(screen.getByText('Add from Cloud')).toBeInTheDocument();
  });

  it('switches to the cloud view and back to attached', () => {
    mocks.selectorState = buildStore();
    render(<EditList />);

    expect(screen.getByText('HeaderMock')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Add from Cloud'));
    expect(screen.getByText('No OneDrive connections yet')).toBeInTheDocument();
    expect(screen.queryByText('HeaderMock')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Attached Files'));
    expect(screen.getByText('HeaderMock')).toBeInTheDocument();
  });
});

describe('EditList - CloudAddView empty state', () => {
  it('connects OneDrive via the primary button (success path)', async () => {
    delete window.location;
    window.location = { href: '' };
    mocks.selectorState = buildStore({ cloudConnections: [] });
    render(<EditList />);

    fireEvent.click(screen.getByText('Add from Cloud'));
    fireEvent.click(screen.getByText('Connect OneDrive'));

    await waitFor(() => {
      expect(mocks.startMicrosoftConnection).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(window.location.href).toBe('https://login.example');
    });
  });

  it('shows a toast when starting the connection fails', async () => {
    mocks.startMicrosoftConnection.mockRejectedValueOnce(new Error('nope'));
    mocks.selectorState = buildStore({ cloudConnections: [] });
    render(<EditList />);

    fireEvent.click(screen.getByText('Add from Cloud'));
    fireEvent.click(screen.getByText('Connect OneDrive'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to start OneDrive connection');
    });
  });
});

describe('EditList - CloudAddView with connections', () => {
  beforeEach(() => {
    mocks.selectorState = buildStore({
      cloudConnections: [
        { id: 'c1', account_email: 'a@x.com', created_at: '2024-01-01' },
        { id: 'c2', account_email: 'b@x.com', created_at: '2024-02-01' },
      ],
    });
  });

  it('lists available connections and selects one', () => {
    render(<EditList />);
    fireEvent.click(screen.getByText('Add from Cloud'));

    expect(screen.getByText('a@x.com')).toBeInTheDocument();
    expect(screen.getByText('b@x.com')).toBeInTheDocument();
    expect(screen.getByText('Connected formatted(2024-01-01)')).toBeInTheDocument();

    fireEvent.click(screen.getByText('a@x.com'));
    expect(mocks.setSelectedConnection).toHaveBeenCalledWith({
      id: 'c1',
      account_email: 'a@x.com',
      created_at: '2024-01-01',
    });
    expect(mocks.dispatch).toHaveBeenCalledWith(
      mocks.setSelectedConnection.mock.results[0].value
    );
  });

  it('connects another OneDrive account via the dashed button', async () => {
    delete window.location;
    window.location = { href: '' };
    render(<EditList />);
    fireEvent.click(screen.getByText('Add from Cloud'));

    fireEvent.click(screen.getByText('+ Connect another OneDrive account'));
    await waitFor(() => {
      expect(mocks.startMicrosoftConnection).toHaveBeenCalled();
    });
  });
});

describe('EditList - CloudAddView with a selected connection', () => {
  it('renders the connection bar + file picker and supports Change/onSuccess', () => {
    mocks.selectorState = buildStore({
      selectedConnection: { account_email: 'sel@x.com' },
    });
    render(<EditList />);
    fireEvent.click(screen.getByText('Add from Cloud'));

    expect(screen.getByText('sel@x.com')).toBeInTheDocument();
    expect(screen.getByTestId('file-picker')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Change'));
    expect(mocks.setSelectedConnection).toHaveBeenCalledWith(null);
    expect(mocks.dispatch).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('file-picker'));
    expect(screen.getByText('HeaderMock')).toBeInTheDocument();
  });
});

describe('EditList - submit paths', () => {
  it('uploads files and invalidates queries when IndexedDB has data', async () => {
    const fileRows = [new File(['x'], 'a.txt'), new File(['y'], 'b.txt')];
    mocks.initDB.mockResolvedValue(makeDb(fileRows));
    mocks.selectorState = buildStore({
      resource: { id: 'r1', name: 'Hub Edit', description: 'Desc', collection: 'fallbackCol' },
    });
    const { container } = render(<EditList />);

    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalledWith(
        '/api/v1/vectordb/r1',
        expect.objectContaining({ name: 'Hub Edit', description: 'Desc' })
      );
    });
    await waitFor(() => {
      expect(mocks.uploadFiles).toHaveBeenCalled();
    });
    const [formArg, dbId] = mocks.uploadFiles.mock.calls[0];
    expect(formArg).toBeInstanceOf(FormData);
    expect(dbId).toBe('r1');
    expect(formArg.get('collection_name')).toBe('fallbackCol');
    expect(formArg.getAll('files')).toHaveLength(2);

    expect(mocks.invalidateQueries).toHaveBeenCalled();
    expect(mocks.dispatch).toHaveBeenCalledWith(mocks.toggleModal.mock.results[0].value);
  });

  it('throws and is caught when no store data and no changes (no upload)', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.initDB.mockResolvedValue(makeDb([]));
    mocks.formValues = { name: 'Hub Edit', description: 'Desc' };
    mocks.selectorState = buildStore();
    const { container } = render(<EditList />);

    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(errSpy).toHaveBeenCalledWith('Failed to update Knowledge Hub:', expect.any(Error));
    });
    expect(mocks.apiPut).not.toHaveBeenCalled();
    expect(mocks.uploadFiles).not.toHaveBeenCalled();
  });

  it('still calls the API when there are changes but no store data', async () => {
    mocks.initDB.mockResolvedValue(makeDb([]));
    mocks.formValues = { name: 'Changed Name', description: 'Desc' };
    mocks.submitData = { name: 'Changed Name', description: 'Desc' };
    mocks.selectorState = buildStore();
    const { container } = render(<EditList />);

    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(mocks.apiPut).toHaveBeenCalled();
    });
    expect(mocks.uploadFiles).not.toHaveBeenCalled();
    expect(mocks.invalidateQueries).toHaveBeenCalled();
  });

  it('catches API errors during submit', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.initDB.mockResolvedValue(makeDb([new File(['x'], 'a.txt')]));
    mocks.apiPut.mockRejectedValueOnce(new Error('api boom'));
    mocks.selectorState = buildStore();
    const { container } = render(<EditList />);

    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(errSpy).toHaveBeenCalledWith('Failed to update Knowledge Hub:', expect.any(Error));
    });
    expect(mocks.invalidateQueries).not.toHaveBeenCalled();
  });
});

describe('EditList - footer loading', () => {
  it('passes loading=true to the footer when redux is loading', () => {
    mocks.selectorState = buildStore({ isLoading: true });
    render(<EditList />);
    expect(screen.getByTestId('footer')).toHaveTextContent('Footer:true');
  });
});
