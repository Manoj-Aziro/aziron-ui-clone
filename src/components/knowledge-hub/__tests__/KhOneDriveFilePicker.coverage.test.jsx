import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// --- Mocks --------------------------------------------------------------

vi.mock('@/assets/svg/onedrive-icon.svg', () => ({ default: 'onedrive-icon.svg' }));

const h = vi.hoisted(() => {
  const toast = { success: vi.fn(), error: vi.fn() };
  const state = { unwrapImpl: () => Promise.resolve(undefined), selectorState: null };
  const dispatch = vi.fn(() => ({ unwrap: () => state.unwrapImpl() }));
  return { toast, dispatch, state };
});
const toast = h.toast;
const dispatch = h.dispatch;

vi.mock('sonner', () => ({ toast: h.toast }));

vi.mock('react-redux', () => ({
  useDispatch: () => h.dispatch,
  useSelector: (selector) => selector({ kHub: h.state.selectorState }),
}));

// DialogClose needs a Dialog context; render children directly instead.
vi.mock('@/components/ui/dialog', () => ({
  DialogClose: ({ children }) => <>{children}</>,
}));

// Mock the slice so each action creator returns an identifiable object and
// the thunks become controllable mocks (avoids the real apiClient/network).
vi.mock('@/redux/slices/kHubSlice', () => {
  const make = (type) => vi.fn((payload) => ({ type, payload }));
  return {
    clearCloudItems: make('clearCloudItems'),
    fetchCloudFiles: make('fetchCloudFiles'),
    ingestCloudFiles: make('ingestCloudFiles'),
    navigateCloudFolder: make('navigateCloudFolder'),
    navigateCloudFolderBack: make('navigateCloudFolderBack'),
    setAllCloudItemsSelected: make('setAllCloudItemsSelected'),
    setCloudLocation: make('setCloudLocation'),
    setSelectedConnection: make('setSelectedConnection'),
    setTabValue: make('setTabValue'),
    toggleCloudItemSelection: make('toggleCloudItemSelection'),
  };
});

import {
  clearCloudItems,
  fetchCloudFiles,
  ingestCloudFiles,
  navigateCloudFolder,
  navigateCloudFolderBack,
  setAllCloudItemsSelected,
  setCloudLocation,
  setSelectedConnection,
  setTabValue,
  toggleCloudItemSelection,
} from '@/redux/slices/kHubSlice';

import KhOneDriveFilePicker from '../KhOneDriveFilePicker';

// --- Helpers ------------------------------------------------------------

const baseState = (overrides = {}) => ({
  selectedConnection: { id: 'conn-1', account_email: 'a@x.com' },
  cloudConnections: [
    { id: 'conn-1', account_email: 'a@x.com' },
    { id: 'conn-2' }, // no email -> falls back to id label
  ],
  cloudFiles: [],
  selectedCloudItems: [],
  isFetchingCloudFiles: false,
  cloudFolderPath: '/',
  cloudFolderItemId: '',
  cloudFolderDriveId: '',
  cloudFolderHistory: [],
  cloudLocation: 'my-drive',
  resource: null,
  ...overrides,
});

const renderPicker = (state, props) => {
  h.state.selectorState = state;
  return render(<KhOneDriveFilePicker {...props} />);
};

const dispatchedTypes = () =>
  dispatch.mock.calls.map((c) => c[0]?.type).filter(Boolean);

beforeEach(() => {
  dispatch.mockClear();
  h.state.unwrapImpl = vi.fn().mockResolvedValue(undefined);
  toast.success.mockClear();
  toast.error.mockClear();
  [
    clearCloudItems,
    fetchCloudFiles,
    ingestCloudFiles,
    navigateCloudFolder,
    navigateCloudFolderBack,
    setAllCloudItemsSelected,
    setCloudLocation,
    setSelectedConnection,
    setTabValue,
    toggleCloudItemSelection,
  ].forEach((m) => m.mockClear());
});

// --- Tests --------------------------------------------------------------

describe('KhOneDriveFilePicker', () => {
  it('fetches files on mount for a selected connection', () => {
    renderPicker(
      baseState({
        cloudFolderItemId: 'it-1',
        cloudFolderPath: '/sub',
        cloudFolderDriveId: 'dr-1',
        cloudLocation: 'shared',
      })
    );
    expect(fetchCloudFiles).toHaveBeenCalledWith({
      connectionId: 'conn-1',
      itemId: 'it-1',
      path: '/sub',
      driveId: 'dr-1',
      location: 'shared',
    });
    expect(dispatchedTypes()).toContain('fetchCloudFiles');
  });

  it('does not fetch when there is no selected connection', () => {
    renderPicker(baseState({ selectedConnection: null }));
    expect(fetchCloudFiles).not.toHaveBeenCalled();
  });

  it('renders connection options using account_email or id fallback', () => {
    renderPicker(baseState());
    expect(screen.getByRole('option', { name: 'a@x.com' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'conn-2' })).toBeInTheDocument();
  });

  it('changes the selected connection', () => {
    renderPicker(baseState());
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'conn-2' } });
    expect(setSelectedConnection).toHaveBeenCalledWith({ id: 'conn-2' });
  });

  it('ignores connection change for an unknown id', () => {
    renderPicker(baseState());
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'nope' } });
    expect(setSelectedConnection).not.toHaveBeenCalled();
  });

  it('shows loading state when fetching', () => {
    renderPicker(baseState({ isFetchingCloudFiles: true }));
    expect(screen.getByText('Loading files…')).toBeInTheDocument();
  });

  it('shows empty state when there are no cloud files', () => {
    renderPicker(baseState({ cloudFiles: [] }));
    expect(screen.getByText('This folder is empty.')).toBeInTheDocument();
  });

  it('switches location to shared and refetches', () => {
    renderPicker(baseState({ cloudLocation: 'my-drive' }));
    fireEvent.click(screen.getByText('Shared with me'));
    expect(setCloudLocation).toHaveBeenCalledWith('shared');
    expect(fetchCloudFiles).toHaveBeenLastCalledWith({
      connectionId: 'conn-1',
      itemId: '',
      path: '/',
      driveId: '',
      location: 'shared',
    });
  });

  it('switches location to my-drive (non-shared) and refetches', () => {
    renderPicker(baseState({ cloudLocation: 'shared' }));
    fireEvent.click(screen.getByText('My Files'));
    expect(setCloudLocation).toHaveBeenCalledWith('my-drive');
    expect(fetchCloudFiles).toHaveBeenLastCalledWith(
      expect.objectContaining({ location: '' })
    );
  });

  it('does nothing when clicking the already active location', () => {
    renderPicker(baseState({ cloudLocation: 'my-drive' }));
    setCloudLocation.mockClear();
    fireEvent.click(screen.getByText('My Files'));
    expect(setCloudLocation).not.toHaveBeenCalled();
  });

  it('does nothing on location change without a connection', () => {
    renderPicker(baseState({ selectedConnection: null, cloudLocation: 'my-drive' }));
    fireEvent.click(screen.getByText('Shared with me'));
    expect(setCloudLocation).not.toHaveBeenCalled();
  });

  it('renders folders and files with correct icons and sizes', () => {
    renderPicker(
      baseState({
        cloudFiles: [
          { id: 'f1', name: 'docs', is_folder: true },
          { id: 'pdf', name: 'a.pdf', is_folder: false, size: 1024 },
          { id: 'xls', name: 'b.xlsx', is_folder: false, size: 2 * 1024 * 1024 },
          { id: 'ppt', name: 'c.pptx', is_folder: false, size: 0 },
          { id: 'doc', name: 'd.docx', is_folder: false, size: 5000 },
          { id: 'other', name: 'e.zip', is_folder: false, size: 100 },
          { id: 'noext', name: 'README', is_folder: false, size: undefined },
        ],
      })
    );
    expect(screen.getByText('docs')).toBeInTheDocument();
    expect(screen.getByText('a.pdf')).toBeInTheDocument();
    expect(screen.getByText('README')).toBeInTheDocument();
    // folder size shows an em dash placeholder
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    // formatted size for the pdf (1024 bytes -> 1.00 KB)
    expect(screen.getByText('1.00 KB')).toBeInTheDocument();
  });

  it('navigates into a folder on row click', () => {
    renderPicker(
      baseState({
        cloudFiles: [{ id: 'f1', name: 'docs', is_folder: true, drive_id: 'dr-9' }],
      })
    );
    fireEvent.click(screen.getByText('docs'));
    expect(navigateCloudFolder).toHaveBeenCalledWith({
      path: 'docs',
      itemId: 'f1',
      name: 'docs',
      driveId: 'dr-9',
    });
    expect(fetchCloudFiles).toHaveBeenLastCalledWith({
      connectionId: 'conn-1',
      itemId: 'f1',
      path: 'docs',
      driveId: 'dr-9',
    });
  });

  it('navigates into a folder with no drive_id (defaults to empty)', () => {
    renderPicker(
      baseState({ cloudFiles: [{ id: 'f1', name: 'docs', is_folder: true }] })
    );
    fireEvent.click(screen.getByText('docs'));
    expect(navigateCloudFolder).toHaveBeenCalledWith(
      expect.objectContaining({ driveId: '' })
    );
  });

  it('toggles file selection when clicking a file row', () => {
    const file = { id: 'pdf', name: 'a.pdf', is_folder: false, size: 1024 };
    renderPicker(baseState({ cloudFiles: [file] }));
    fireEvent.click(screen.getByText('a.pdf'));
    expect(toggleCloudItemSelection).toHaveBeenCalledWith(file);
  });

  it('toggles file selection via the row checkbox', () => {
    const file = { id: 'pdf', name: 'a.pdf', is_folder: false, size: 1024 };
    renderPicker(baseState({ cloudFiles: [file] }));
    fireEvent.click(screen.getByLabelText('Select a.pdf'));
    expect(toggleCloudItemSelection).toHaveBeenCalledWith(file);
  });

  it('selects all files when none selected', () => {
    const files = [
      { id: 'f1', name: 'a.pdf', is_folder: false, size: 1 },
      { id: 'f2', name: 'b.pdf', is_folder: false, size: 2 },
    ];
    renderPicker(baseState({ cloudFiles: files, selectedCloudItems: [] }));
    fireEvent.click(screen.getByLabelText('Select all files'));
    expect(setAllCloudItemsSelected).toHaveBeenCalledWith(files);
  });

  it('clears all when everything is already selected', () => {
    const files = [
      { id: 'f1', name: 'a.pdf', is_folder: false, size: 1 },
      { id: 'f2', name: 'b.pdf', is_folder: false, size: 2 },
    ];
    renderPicker(
      baseState({ cloudFiles: files, selectedCloudItems: [{ id: 'f1' }, { id: 'f2' }] })
    );
    fireEvent.click(screen.getByLabelText('Select all files'));
    expect(clearCloudItems).toHaveBeenCalled();
  });

  it('reflects an indeterminate (some) selection state in the header checkbox', () => {
    const files = [
      { id: 'f1', name: 'a.pdf', is_folder: false, size: 1 },
      { id: 'f2', name: 'b.pdf', is_folder: false, size: 2 },
    ];
    renderPicker(
      baseState({ cloudFiles: files, selectedCloudItems: [{ id: 'f1' }] })
    );
    // someSelected branch: select-all checkbox should not be fully checked
    expect(screen.getByLabelText('Select all files')).toBeInTheDocument();
    // footer shows the selected count
    expect(screen.getByText('1 file selected')).toBeInTheDocument();
  });

  it('shows folder/file counts in the footer when nothing is selected', () => {
    renderPicker(
      baseState({
        cloudFiles: [
          { id: 'f1', name: 'docs', is_folder: true },
          { id: 'f2', name: 'more', is_folder: true },
          { id: 'a', name: 'a.pdf', is_folder: false, size: 1 },
        ],
        selectedCloudItems: [],
      })
    );
    expect(screen.getByText(/2 folders/)).toBeInTheDocument();
    expect(screen.getByText(/1 file/)).toBeInTheDocument();
  });

  it('pluralizes selected count correctly', () => {
    renderPicker(
      baseState({
        cloudFiles: [{ id: 'a', name: 'a.pdf', is_folder: false, size: 1 }],
        selectedCloudItems: [{ id: 'a' }, { id: 'b' }],
      })
    );
    expect(screen.getByText('2 files selected')).toBeInTheDocument();
  });

  it('renders breadcrumbs from folder history and navigates on click', () => {
    renderPicker(
      baseState({
        cloudFolderHistory: [
          { name: 'Level1', itemId: 'i1', path: 'Level1', driveId: 'd1' },
          { name: '', itemId: 'i2', path: 'Level2', driveId: 'd2' }, // falls back to "Folder"
        ],
      })
    );
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Level1')).toBeInTheDocument();
    expect(screen.getByText('Folder')).toBeInTheDocument();

    // Click the first (non-home) crumb -> index 1
    fireEvent.click(screen.getByText('Level1'));
    expect(navigateCloudFolderBack).toHaveBeenCalled();
    // index===1 -> target = history[0]
    expect(fetchCloudFiles).toHaveBeenLastCalledWith({
      connectionId: 'conn-1',
      itemId: 'i1',
      path: 'Level1',
      driveId: 'd1',
      location: '',
    });
  });

  it('navigates home via breadcrumb and uses shared location at index 0', () => {
    renderPicker(
      baseState({
        cloudLocation: 'shared',
        cloudFolderHistory: [{ name: 'Level1', itemId: 'i1', path: 'Level1', driveId: 'd1' }],
      })
    );
    fireEvent.click(screen.getByText('Home'));
    expect(navigateCloudFolderBack).toHaveBeenCalledTimes(1);
    expect(fetchCloudFiles).toHaveBeenLastCalledWith({
      connectionId: 'conn-1',
      itemId: '',
      path: '/',
      driveId: '',
      location: 'shared',
    });
  });

  it('disables Load Files when nothing is selected', () => {
    renderPicker(baseState({ selectedCloudItems: [] }));
    expect(screen.getByRole('button', { name: /Load Files/ })).toBeDisabled();
  });

  it('does nothing when Load Files clicked with empty selection (guard)', () => {
    // Force enabled button to verify the early return path even if clicked.
    renderPicker(baseState({ selectedCloudItems: [] }));
    const btn = screen.getByRole('button', { name: /Load Files/ });
    btn.removeAttribute('disabled');
    fireEvent.click(btn);
    expect(ingestCloudFiles).not.toHaveBeenCalled();
    expect(setTabValue).not.toHaveBeenCalled();
  });

  it('ADD mode: Load Files navigates to the form tab', () => {
    renderPicker(
      baseState({
        resource: null,
        selectedCloudItems: [{ id: 'a', name: 'a.pdf' }],
      })
    );
    fireEvent.click(screen.getByRole('button', { name: /Load Files/ }));
    expect(ingestCloudFiles).not.toHaveBeenCalled();
    expect(setTabValue).toHaveBeenCalledWith('form');
  });

  it('EDIT mode: ingests, toasts success, clears and calls onSuccess', async () => {
    const onSuccess = vi.fn();
    h.state.unwrapImpl = vi.fn().mockResolvedValue({ ok: true });
    renderPicker(
      baseState({
        resource: { id: 'hub-1' },
        selectedCloudItems: [{ id: 'a', name: 'a.pdf' }],
      }),
      { onSuccess }
    );
    fireEvent.click(screen.getByRole('button', { name: /Load Files/ }));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(ingestCloudFiles).toHaveBeenCalledWith(
      expect.objectContaining({
        vectorDBId: 'hub-1',
        connectionId: 'conn-1',
        items: [{ id: 'a', name: 'a.pdf' }],
        config: expect.objectContaining({ collection_strategy: 'separate' }),
      })
    );
    expect(toast.success).toHaveBeenCalledWith('1 file(s) queued for processing');
    expect(clearCloudItems).toHaveBeenCalled();
    expect(onSuccess).toHaveBeenCalled();
    // returns early after onSuccess -> does not also dispatch setTabValue
    expect(setTabValue).not.toHaveBeenCalled();
  });

  it('EDIT mode without onSuccess falls through to the form tab', async () => {
    h.state.unwrapImpl = vi.fn().mockResolvedValue({ ok: true });
    renderPicker(
      baseState({
        resource: { id: 'hub-1' },
        selectedCloudItems: [{ id: 'a', name: 'a.pdf' }],
      })
    );
    fireEvent.click(screen.getByRole('button', { name: /Load Files/ }));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(clearCloudItems).toHaveBeenCalled();
    expect(setTabValue).toHaveBeenCalledWith('form');
  });

  it('EDIT mode: ingest failure shows an error toast and returns', async () => {
    h.state.unwrapImpl = vi.fn().mockRejectedValue('boom');
    renderPicker(
      baseState({
        resource: { id: 'hub-1' },
        selectedCloudItems: [{ id: 'a', name: 'a.pdf' }],
      })
    );
    fireEvent.click(screen.getByRole('button', { name: /Load Files/ }));
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith('boom');
    expect(setTabValue).not.toHaveBeenCalled();
  });

  it('EDIT mode: ingest failure with null reason uses the default error message', async () => {
    h.state.unwrapImpl = vi.fn().mockRejectedValue(undefined);
    renderPicker(
      baseState({
        resource: { id: 'hub-1' },
        selectedCloudItems: [{ id: 'a', name: 'a.pdf' }],
      })
    );
    fireEvent.click(screen.getByRole('button', { name: /Load Files/ }));
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith('Failed to ingest files');
  });

  it('renders a Cancel button inside the dialog footer', () => {
    renderPicker(baseState());
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('header select-all checkbox is disabled when there are no selectable files', () => {
    renderPicker(
      baseState({ cloudFiles: [{ id: 'f1', name: 'only-folder', is_folder: true }] })
    );
    const header = screen.getByLabelText('Select all files');
    expect(header).toBeDisabled();
  });
});
