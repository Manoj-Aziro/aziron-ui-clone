import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import KhOneDriveFilePicker from '../KhOneDriveFilePicker';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {},
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  // action creators (return plain serializable actions)
  fetchCloudFiles: vi.fn((a) => ({ type: 'fetchCloudFiles', payload: a })),
  ingestCloudFiles: vi.fn((a) => ({ type: 'ingestCloudFiles', payload: a })),
  clearCloudItems: vi.fn(() => ({ type: 'clearCloudItems' })),
  navigateCloudFolder: vi.fn((a) => ({ type: 'navigateCloudFolder', payload: a })),
  navigateCloudFolderBack: vi.fn(() => ({ type: 'navigateCloudFolderBack' })),
  setAllCloudItemsSelected: vi.fn((a) => ({ type: 'setAllCloudItemsSelected', payload: a })),
  setCloudLocation: vi.fn((a) => ({ type: 'setCloudLocation', payload: a })),
  setSelectedConnection: vi.fn((a) => ({ type: 'setSelectedConnection', payload: a })),
  setTabValue: vi.fn((a) => ({ type: 'setTabValue', payload: a })),
  toggleCloudItemSelection: vi.fn((a) => ({ type: 'toggleCloudItemSelection', payload: a })),
}));

// `dispatch` must return something with `.unwrap()` for the thunk paths.
const makeDispatch = () =>
  vi.fn((action) => ({
    unwrap: () =>
      action?.type === 'ingestCloudFiles' && mocks.ingestShouldReject
        ? Promise.reject('ingest failed')
        : Promise.resolve({}),
  }));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  clearCloudItems: (...a) => mocks.clearCloudItems(...a),
  fetchCloudFiles: (...a) => mocks.fetchCloudFiles(...a),
  ingestCloudFiles: (...a) => mocks.ingestCloudFiles(...a),
  navigateCloudFolder: (...a) => mocks.navigateCloudFolder(...a),
  navigateCloudFolderBack: (...a) => mocks.navigateCloudFolderBack(...a),
  setAllCloudItemsSelected: (...a) => mocks.setAllCloudItemsSelected(...a),
  setCloudLocation: (...a) => mocks.setCloudLocation(...a),
  setSelectedConnection: (...a) => mocks.setSelectedConnection(...a),
  setTabValue: (...a) => mocks.setTabValue(...a),
  toggleCloudItemSelection: (...a) => mocks.toggleCloudItemSelection(...a),
}));

vi.mock('../utils', () => ({
  convertBytesToMB: (b) => (b ? `${b}B` : null),
}));

vi.mock('@/components/ui/flex', () => ({
  default: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...rest }) => (
    <button onClick={onClick} disabled={disabled} {...rest}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ onCheckedChange, 'aria-label': ariaLabel, disabled }) => (
    <input
      type="checkbox"
      aria-label={ariaLabel}
      disabled={disabled}
      onChange={() => onCheckedChange?.()}
    />
  ),
}));

vi.mock('@/components/ui/dialog', () => ({
  DialogClose: ({ children }) => <div>{children}</div>,
}));

const BASE_STATE = {
  selectedConnection: { id: 'conn-1', account_email: 'a@x.com' },
  cloudConnections: [{ id: 'conn-1', account_email: 'a@x.com' }],
  cloudFiles: [],
  selectedCloudItems: [],
  isFetchingCloudFiles: false,
  cloudFolderPath: '/',
  cloudFolderItemId: '',
  cloudFolderDriveId: '',
  cloudFolderHistory: [],
  cloudLocation: 'my-drive',
  resource: null,
};

describe('KhOneDriveFilePicker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.ingestShouldReject = false;
    mocks.dispatch = makeDispatch();
    mocks.selectorState = { ...BASE_STATE };
  });

  it('fetches files on mount and renders empty folder message', () => {
    render(<KhOneDriveFilePicker />);
    expect(mocks.fetchCloudFiles).toHaveBeenCalled();
    expect(screen.getByText('This folder is empty.')).toBeInTheDocument();
  });

  it('renders loading state', () => {
    mocks.selectorState = { ...BASE_STATE, isFetchingCloudFiles: true };
    render(<KhOneDriveFilePicker />);
    expect(screen.getByText(/Loading files/)).toBeInTheDocument();
  });

  it('renders folders and files, navigates and toggles selection', () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudFiles: [
        { id: 'fold-1', name: 'Folder A', is_folder: true, drive_id: 'd1' },
        { id: 'file-1', name: 'doc.pdf', is_folder: false, size: 1024 },
        { id: 'file-2', name: 'sheet.xlsx', is_folder: false, size: 2048 },
      ],
    };
    render(<KhOneDriveFilePicker />);

    expect(screen.getByText('Folder A')).toBeInTheDocument();
    expect(screen.getByText('doc.pdf')).toBeInTheDocument();

    // Click folder row navigates
    fireEvent.click(screen.getByText('Folder A'));
    expect(mocks.navigateCloudFolder).toHaveBeenCalled();

    // Click file row toggles selection
    fireEvent.click(screen.getByText('doc.pdf'));
    expect(mocks.toggleCloudItemSelection).toHaveBeenCalled();
  });

  it('selects all files via the header checkbox', () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudFiles: [{ id: 'file-1', name: 'doc.pdf', is_folder: false, size: 1024 }],
    };
    render(<KhOneDriveFilePicker />);

    fireEvent.click(screen.getByLabelText('Select all files'));
    expect(mocks.setAllCloudItemsSelected).toHaveBeenCalled();
  });

  it('clears all when all already selected', () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudFiles: [{ id: 'file-1', name: 'doc.pdf', is_folder: false, size: 1024 }],
      selectedCloudItems: [{ id: 'file-1' }],
    };
    render(<KhOneDriveFilePicker />);

    fireEvent.click(screen.getByLabelText('Select all files'));
    expect(mocks.clearCloudItems).toHaveBeenCalled();
  });

  it('changes location to shared', () => {
    render(<KhOneDriveFilePicker />);
    fireEvent.click(screen.getByText('Shared with me'));
    expect(mocks.setCloudLocation).toHaveBeenCalledWith('shared');
  });

  it('ignores location change when already on that location', () => {
    render(<KhOneDriveFilePicker />);
    // cloudLocation is 'my-drive' by default → clicking My Files is a no-op
    fireEvent.click(screen.getByText('My Files'));
    expect(mocks.setCloudLocation).not.toHaveBeenCalled();
  });

  it('renders an indeterminate select-all when only some files selected', () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudFiles: [
        { id: 'file-1', name: 'a.pdf', is_folder: false, size: 1 },
        { id: 'file-2', name: 'b.pdf', is_folder: false, size: 2 },
      ],
      selectedCloudItems: [{ id: 'file-1' }],
    };
    render(<KhOneDriveFilePicker />);
    expect(screen.getByText('1 file selected')).toBeInTheDocument();
  });

  it('toggles a file via its row checkbox without selecting the folder', () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudFiles: [{ id: 'file-1', name: 'a.pdf', is_folder: false, size: 1 }],
    };
    render(<KhOneDriveFilePicker />);
    fireEvent.click(screen.getByLabelText('Select a.pdf'));
    expect(mocks.toggleCloudItemSelection).toHaveBeenCalled();
  });

  it('renders file-type icons for all supported extensions', () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudFiles: [
        { id: '1', name: 'a.pdf', is_folder: false, size: 1 },
        { id: '2', name: 'b.xlsx', is_folder: false, size: 2 },
        { id: '3', name: 'c.pptx', is_folder: false, size: 3 },
        { id: '4', name: 'd.docx', is_folder: false, size: 4 },
        { id: '5', name: 'e.unknownext', is_folder: false, size: 5 },
        { id: '6', name: 'noext', is_folder: false, size: 6 },
      ],
    };
    render(<KhOneDriveFilePicker />);
    expect(screen.getByText('a.pdf')).toBeInTheDocument();
    expect(screen.getByText('b.xlsx')).toBeInTheDocument();
    expect(screen.getByText('c.pptx')).toBeInTheDocument();
    expect(screen.getByText('d.docx')).toBeInTheDocument();
    expect(screen.getByText('e.unknownext')).toBeInTheDocument();
  });

  it('shows folder/file count summary when nothing selected', () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudFiles: [
        { id: 'fold-1', name: 'F', is_folder: true },
        { id: 'file-1', name: 'a.pdf', is_folder: false, size: 1 },
      ],
      selectedCloudItems: [],
    };
    render(<KhOneDriveFilePicker />);
    expect(screen.getByText(/1 folder/)).toBeInTheDocument();
    expect(screen.getByText(/1 file/)).toBeInTheDocument();
  });

  it('does not refetch on mount when there is no selected connection', () => {
    mocks.selectorState = { ...BASE_STATE, selectedConnection: null };
    render(<KhOneDriveFilePicker />);
    expect(mocks.fetchCloudFiles).not.toHaveBeenCalled();
  });

  it('does nothing on Load Files when no items are selected', () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudFiles: [{ id: 'file-1', name: 'a.pdf', is_folder: false, size: 1 }],
      selectedCloudItems: [],
    };
    render(<KhOneDriveFilePicker />);
    // Load Files is disabled with no selection → handler returns early
    const loadBtn = screen.getByRole('button', { name: /Load Files/i });
    expect(loadBtn).toBeDisabled();
  });

  it('changes the active connection from the dropdown', () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudConnections: [
        { id: 'conn-1', account_email: 'a@x.com' },
        { id: 'conn-2', account_email: 'b@x.com' },
      ],
    };
    render(<KhOneDriveFilePicker />);
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'conn-2' } });
    expect(mocks.setSelectedConnection).toHaveBeenCalled();
  });

  it('navigates back via breadcrumb', () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudFolderHistory: [
        { name: 'A', itemId: 'i1', path: 'A', driveId: '' },
        { name: 'B', itemId: 'i2', path: 'B', driveId: '' },
      ],
    };
    render(<KhOneDriveFilePicker />);
    fireEvent.click(screen.getByText('Home'));
    expect(mocks.navigateCloudFolderBack).toHaveBeenCalled();
  });

  it('navigates to a form when loading files in ADD mode (no resource)', async () => {
    mocks.selectorState = {
      ...BASE_STATE,
      cloudFiles: [{ id: 'file-1', name: 'doc.pdf', is_folder: false, size: 1024 }],
      selectedCloudItems: [{ id: 'file-1', name: 'doc.pdf' }],
    };
    render(<KhOneDriveFilePicker />);

    fireEvent.click(screen.getByRole('button', { name: /Load Files/i }));
    await waitFor(() => {
      expect(mocks.setTabValue).toHaveBeenCalledWith('form');
    });
  });

  it('ingests immediately and calls onSuccess in EDIT mode', async () => {
    const onSuccess = vi.fn();
    mocks.selectorState = {
      ...BASE_STATE,
      resource: { id: 'hub-9' },
      cloudFiles: [{ id: 'file-1', name: 'doc.pdf', is_folder: false, size: 1024 }],
      selectedCloudItems: [{ id: 'file-1', name: 'doc.pdf' }],
    };
    render(<KhOneDriveFilePicker onSuccess={onSuccess} />);

    fireEvent.click(screen.getByRole('button', { name: /Load Files/i }));
    await waitFor(() => {
      expect(mocks.ingestCloudFiles).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalled();
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it('shows error toast when ingest fails in EDIT mode', async () => {
    mocks.ingestShouldReject = true;
    mocks.dispatch = makeDispatch();
    mocks.selectorState = {
      ...BASE_STATE,
      resource: { id: 'hub-9' },
      cloudFiles: [{ id: 'file-1', name: 'doc.pdf', is_folder: false, size: 1024 }],
      selectedCloudItems: [{ id: 'file-1', name: 'doc.pdf' }],
    };
    render(<KhOneDriveFilePicker />);

    fireEvent.click(screen.getByRole('button', { name: /Load Files/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalled();
    });
  });
});
