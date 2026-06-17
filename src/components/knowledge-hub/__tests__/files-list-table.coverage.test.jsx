import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Complementary coverage for files-list-table.jsx.
 *
 * Unlike the sibling files-list-table.test.jsx (which stubs @tanstack/react-table),
 * this suite drives the REAL react-table so the header/sort/expand/cell branches
 * actually execute, and exercises useEffect fetch logic, handleDelete,
 * handleToggleExpand, handleToggleAllFiles and InputCell.
 */

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {},
  fetchKHubFiles: vi.fn((arg) => ({ type: 'fetchKHubFiles', payload: arg })),
  removeTableDataById: vi.fn((arg) => ({ type: 'removeTableDataById', payload: arg })),
  setTabValue: vi.fn((arg) => ({ type: 'setTabValue', payload: arg })),
  toggleCheckbox: vi.fn((arg) => ({ type: 'toggleCheckbox', payload: arg })),
  initDB: vi.fn(),
  delCollnsNdInvalQry: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback || _key }),
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  fetchKHubFiles: (...a) => mocks.fetchKHubFiles(...a),
  removeTableDataById: (...a) => mocks.removeTableDataById(...a),
  setTabValue: (...a) => mocks.setTabValue(...a),
  toggleCheckbox: (...a) => mocks.toggleCheckbox(...a),
}));

vi.mock('../utils', () => ({
  initDB: (...a) => mocks.initDB(...a),
  convertBytesToMB: (bytes) => {
    if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) return null;
    const n = Number(bytes);
    if (n === 0) return null; // exercise SizeCell '-' branch
    return `${(n / 1024).toFixed(2)} KB`;
  },
  formatToDDMMYYYY: (v) => (v ? `D:${v}` : 'N/A'),
}));

vi.mock('../utils/form-utils', () => ({
  delCollnsNdInvalQry: (...a) => mocks.delCollnsNdInvalQry(...a),
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: { invalidateQueries: (...a) => mocks.invalidateQueries(...a) },
}));

vi.mock('@/components/LoadingScreen', () => ({
  LoadingScreen: () => <div>loading-screen</div>,
}));

// tabs-list imports many heavy components transitively; stub to a simple list.
vi.mock('../comp/tabs-list', () => ({
  tabsList: [
    { val: 'upload' },
    { val: 'files-list' },
    { val: 'form' },
    { val: 'edit-list' },
  ],
}));

import FilesListTable from '../files-list-table';

const baseState = () => ({
  tableData: [],
  resource: null,
  fileValidationError: null,
  isModalOpen: 'edit',
  isFetchingFiles: false,
  fetchFilesError: null,
});

const makeRow = (over = {}) => ({
  id: 'col-1',
  name: 'alpha.pdf',
  size: 2048,
  date: '2026-01-01T00:00:00Z',
  status: 'completed',
  isChecked: false,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.selectorState = baseState();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FilesListTable - real table rendering', () => {
  it('renders headers, file row, size and date cells using real react-table', () => {
    mocks.selectorState.tableData = [makeRow()];

    render(<FilesListTable />);

    expect(screen.getByText('File Name')).toBeInTheDocument();
    expect(screen.getByText('File Size')).toBeInTheDocument();
    expect(screen.getByText('Date')).toBeInTheDocument();
    expect(screen.getByText('Action')).toBeInTheDocument();

    expect(screen.getByTestId('file-list-name-cell')).toBeInTheDocument();
    expect(screen.getByText('alpha.pdf')).toBeInTheDocument();

    expect(screen.getByText('2.00 KB')).toBeInTheDocument();
    expect(screen.getByText('D:2026-01-01T00:00:00Z')).toBeInTheDocument();
  });

  it('renders "-" in SizeCell when convertBytesToMB returns falsy', () => {
    mocks.selectorState.tableData = [makeRow({ size: 0 })];

    render(<FilesListTable />);

    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it('renders different status icons (failed/processing/queued)', () => {
    mocks.selectorState.tableData = [
      makeRow({ id: 'a', name: 'a.pdf', status: 'failed' }),
      makeRow({ id: 'b', name: 'b.pdf', status: 'processing' }),
      makeRow({ id: 'c', name: 'c.pdf', status: 'queued_for_extraction' }),
    ];

    render(<FilesListTable />);

    expect(screen.getByText('a.pdf')).toBeInTheDocument();
    expect(screen.getByText('b.pdf')).toBeInTheDocument();
    expect(screen.getByText('c.pdf')).toBeInTheDocument();
  });
});

describe('FilesListTable - sorting (fileName column is sortable)', () => {
  it('toggles sort on the fileName header and shows sort indicators', () => {
    mocks.selectorState.tableData = [
      makeRow({ id: '1', name: 'banana.pdf' }),
      makeRow({ id: '2', name: 'apple.pdf' }),
    ];

    render(<FilesListTable />);

    const fileNameHeader = screen.getByText('File Name');
    const sortWrapper = fileNameHeader.closest('div[title]');
    expect(sortWrapper).toBeTruthy();
    expect(sortWrapper).toHaveAttribute('title', 'Sort ascending');

    fireEvent.click(sortWrapper);
    expect(sortWrapper).toHaveAttribute('title', 'Sort descending');

    fireEvent.click(sortWrapper);
    expect(sortWrapper).toHaveAttribute('title', 'Clear sort');
  });
});

describe('FilesListTable - checkbox interactions', () => {
  it('toggles a single row checkbox via InputCell, leaving other rows untouched', () => {
    // Two rows so InputCell's map hits both the matching (toggle) and the
    // non-matching (return obj unchanged) branches.
    mocks.selectorState.tableData = [
      makeRow({ id: 'x1', name: 'one.pdf', isChecked: false }),
      makeRow({ id: 'x2', name: 'two.pdf', isChecked: true }),
    ];

    const { container } = render(<FilesListTable />);

    const rowCheckboxes = container.querySelectorAll(
      'input[type="checkbox"]:not(#file-list-header-input)'
    );
    expect(rowCheckboxes.length).toBe(2);

    // Click the first row's checkbox -> only x1 flips, x2 untouched.
    fireEvent.click(rowCheckboxes[0]);

    expect(mocks.toggleCheckbox).toHaveBeenCalledTimes(1);
    const payload = mocks.toggleCheckbox.mock.calls[0][0];
    expect(payload).toEqual([
      expect.objectContaining({ id: 'x1', isChecked: true }),
      expect.objectContaining({ id: 'x2', isChecked: true }),
    ]);
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('header checkbox toggles all rows (handleToggleAllFiles)', () => {
    mocks.selectorState.tableData = [
      makeRow({ id: 'r1', isChecked: false }),
      makeRow({ id: 'r2', name: 'beta.pdf', isChecked: false }),
    ];

    render(<FilesListTable />);

    const headerInput = document.getElementById('file-list-header-input');
    expect(headerInput).toBeTruthy();
    expect(headerInput.checked).toBe(false);

    fireEvent.click(headerInput);

    expect(mocks.toggleCheckbox).toHaveBeenCalledTimes(1);
    const payload = mocks.toggleCheckbox.mock.calls[0][0];
    expect(payload).toHaveLength(2);
    expect(payload.every((r) => r.isChecked === true)).toBe(true);
  });

  it('header checkbox reflects allFilesChecked when every row is checked', () => {
    mocks.selectorState.tableData = [
      makeRow({ id: 'r1', isChecked: true }),
      makeRow({ id: 'r2', name: 'beta.pdf', isChecked: true }),
    ];

    render(<FilesListTable />);

    const headerInput = document.getElementById('file-list-header-input');
    expect(headerInput.checked).toBe(true);
  });
});

describe('FilesListTable - expand & delete flow', () => {
  it('expands the delete confirmation row then cancels it', () => {
    mocks.selectorState.tableData = [makeRow({ id: 'del-1' })];

    render(<FilesListTable />);

    const buttons = screen.getAllByRole('button');
    fireEvent.click(buttons[0]);

    expect(screen.getByText('Delete this file?')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Cancel'));
    expect(screen.queryByText('Delete this file?')).not.toBeInTheDocument();
  });

  it('toggles expand off when clicking the action button twice', () => {
    mocks.selectorState.tableData = [makeRow({ id: 'del-2' })];

    render(<FilesListTable />);

    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(screen.getByText('Delete this file?')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(screen.queryByText('Delete this file?')).not.toBeInTheDocument();
  });

  it('deletes a numeric-id row via IndexedDB transaction path', async () => {
    const deleteFn = vi.fn();
    const tx = {
      objectStore: vi.fn(() => ({ delete: deleteFn })),
      done: Promise.resolve(),
    };
    const db = { transaction: vi.fn(() => tx) };
    mocks.initDB.mockResolvedValue(db);

    mocks.selectorState.tableData = [makeRow({ id: 42 })];
    mocks.selectorState.resource = { id: 'res-9' };

    render(<FilesListTable />);

    fireEvent.click(screen.getAllByRole('button')[0]);
    fireEvent.click(screen.getByText('Delete'));

    await waitFor(() => {
      expect(mocks.removeTableDataById).toHaveBeenCalledWith(42);
    });
    expect(db.transaction).toHaveBeenCalled();
    expect(tx.objectStore).toHaveBeenCalled();
    expect(deleteFn).toHaveBeenCalledWith(42);
    expect(mocks.delCollnsNdInvalQry).not.toHaveBeenCalled();
  });

  it('deletes a string-id row via collections API path', async () => {
    const tx = { objectStore: vi.fn(), done: Promise.resolve() };
    const db = { transaction: vi.fn(() => tx) };
    mocks.initDB.mockResolvedValue(db);
    mocks.delCollnsNdInvalQry.mockResolvedValue(undefined);

    mocks.selectorState.tableData = [makeRow({ id: 'coll-abc' })];
    mocks.selectorState.resource = { id: 'res-77' };

    render(<FilesListTable />);

    fireEvent.click(screen.getAllByRole('button')[0]);
    fireEvent.click(screen.getByText('Delete'));

    await waitFor(() => {
      expect(mocks.delCollnsNdInvalQry).toHaveBeenCalledWith('res-77', ['coll-abc']);
    });
    expect(mocks.removeTableDataById).toHaveBeenCalledWith('coll-abc');
    expect(mocks.invalidateQueries).toHaveBeenCalled();
  });

  it('handles delete failure gracefully (catch branch)', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.initDB.mockRejectedValue(new Error('idb boom'));

    mocks.selectorState.tableData = [makeRow({ id: 7 })];
    mocks.selectorState.resource = { id: 'res-1' };

    render(<FilesListTable />);

    fireEvent.click(screen.getAllByRole('button')[0]);
    fireEvent.click(screen.getByText('Delete'));

    await waitFor(() => {
      expect(errSpy).toHaveBeenCalledWith('Failed to delete file:', expect.any(Error));
    });
    errSpy.mockRestore();
  });
});

describe('FilesListTable - useEffect fetch logic', () => {
  it('does not fetch when mode is ADD', () => {
    mocks.selectorState.isModalOpen = 'add';
    mocks.selectorState.resource = { id: 'r1', collections: [{}] };

    render(<FilesListTable />);

    expect(mocks.fetchKHubFiles).not.toHaveBeenCalled();
  });

  it('does not fetch when resource has no id', () => {
    mocks.selectorState.isModalOpen = 'edit';
    mocks.selectorState.resource = null;

    render(<FilesListTable />);

    expect(mocks.fetchKHubFiles).not.toHaveBeenCalled();
  });

  it('sets default tab when resource has no collections and no table data', () => {
    mocks.selectorState.isModalOpen = 'edit';
    mocks.selectorState.resource = { id: 'r-empty', collections: [] };
    mocks.selectorState.tableData = [];

    render(<FilesListTable />);

    expect(mocks.setTabValue).toHaveBeenCalledWith('upload');
    expect(mocks.fetchKHubFiles).not.toHaveBeenCalled();
  });

  it('dispatches fetchKHubFiles when resource has collections', () => {
    mocks.selectorState.isModalOpen = 'edit';
    mocks.selectorState.resource = { id: 'r-with-coll', collections: [{ id: 'c1' }] };
    mocks.selectorState.tableData = [makeRow()];

    render(<FilesListTable />);

    expect(mocks.fetchKHubFiles).toHaveBeenCalledWith({
      resourceId: 'r-with-coll',
      mode: 'edit',
    });
  });
});

describe('FilesListTable - top-level states', () => {
  it('shows loading screen', () => {
    mocks.selectorState.isFetchingFiles = true;
    render(<FilesListTable />);
    expect(screen.getByText('loading-screen')).toBeInTheDocument();
  });

  it('shows fetch error', () => {
    mocks.selectorState.fetchFilesError = 'nope';
    render(<FilesListTable />);
    expect(screen.getByText('Error loading data.')).toBeInTheDocument();
  });

  it('shows file validation error alongside the table', () => {
    mocks.selectorState.fileValidationError = 'Bad file';
    mocks.selectorState.tableData = [makeRow()];
    render(<FilesListTable />);
    expect(screen.getByText('Bad file')).toBeInTheDocument();
  });
});
