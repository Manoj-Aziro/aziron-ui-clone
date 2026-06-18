import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import FileListHeader from '../files-list-header';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {
    tableData: [],
    resource: { id: 'r-1' },
    isModalOpen: 'add',
    isFetchingFiles: false,
  },
  handleFileUpload: vi.fn(),
  handleInput: vi.fn(),
  initDB: vi.fn(),
  delCollnsNdInvalQry: vi.fn(),
  invalidateQueries: vi.fn(),
  convertBytesToMB: vi.fn(() => '1.00 MB'),
  removeTableDataById: vi.fn((id) => ({ type: 'kHub/removeTableDataById', payload: id })),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key, fallbackOrOpts) => {
      if (typeof fallbackOrOpts === 'string') return fallbackOrOpts;
      return fallbackOrOpts?.defaultValue || _key;
    },
  }),
}));

vi.mock('@/components/drop-zone', () => ({
  default: ({ children, onDrop }) => (
    <div
      data-testid="drop-zone"
      onClick={() => onDrop?.({ target: { files: ['f'] } })}
    >
      {children}
    </div>
  ),
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  removeTableDataById: (...args) => mocks.removeTableDataById(...args),
}));

vi.mock('../../utils', () => ({
  convertBytesToMB: (...args) => mocks.convertBytesToMB(...args),
  handleFileUpload: (...args) => mocks.handleFileUpload(...args),
  initDB: (...args) => mocks.initDB(...args),
}));

vi.mock('../../utils/form-utils', () => ({
  delCollnsNdInvalQry: (...args) => mocks.delCollnsNdInvalQry(...args),
  handleInput: (...args) => mocks.handleInput(...args),
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: (...args) => mocks.invalidateQueries(...args),
  },
}));

// Helper to build a fake IndexedDB transaction returned by initDB
function makeDb({ deleteSpy, txDone = Promise.resolve() } = {}) {
  const objectStore = {
    delete: deleteSpy || vi.fn(),
  };
  const tx = {
    objectStore: vi.fn(() => objectStore),
    done: txDone,
  };
  return {
    db: { transaction: vi.fn(() => tx) },
    tx,
    objectStore,
  };
}

describe('FileListHeader (coverage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.convertBytesToMB.mockReturnValue('1.00 MB');
    mocks.selectorState = {
      tableData: [],
      resource: { id: 'r-1' },
      isModalOpen: 'add',
      isFetchingFiles: false,
    };
  });

  it('renders dash for total size when convertBytesToMB returns null', () => {
    mocks.convertBytesToMB.mockReturnValue(null);
    mocks.selectorState.tableData = [{ id: 1, size: 100, isChecked: false }];

    render(<FileListHeader />);

    expect(screen.getByText('-')).toBeInTheDocument();
    expect(screen.getByText(/Total Files/)).toBeInTheDocument();
  });

  it('handles files without a size (uses 0 fallback in reducer)', () => {
    mocks.selectorState.tableData = [
      { id: 1, isChecked: false }, // no size -> ?? 0 branch
      { id: 2, size: 50, isChecked: false },
    ];

    render(<FileListHeader />);

    expect(mocks.convertBytesToMB).toHaveBeenCalledWith(50);
  });

  it('forwards dropped files to handleInput via DropZone', () => {
    render(<FileListHeader />);

    fireEvent.click(screen.getByTestId('drop-zone'));

    expect(mocks.handleInput).toHaveBeenCalledTimes(1);
    expect(mocks.handleInput).toHaveBeenCalledWith(
      { target: { files: ['f'] } },
      mocks.selectorState.tableData,
      mocks.dispatch,
      'add'
    );
  });

  it('disables upload button when isFetchingFiles is true', () => {
    mocks.selectorState.isFetchingFiles = true;

    render(<FileListHeader />);

    expect(screen.getByRole('button', { name: /Upload files/i })).toBeDisabled();
  });

  it('cancel button in delete-many view returns to default view', () => {
    mocks.selectorState.tableData = [
      { id: 1, size: 100, isChecked: true },
      { id: 2, size: 100, isChecked: true },
    ];

    render(<FileListHeader />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    expect(
      screen.getByText(/Delete this \{\{count\}\} file\(s\) selected\?/)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    // back to default view
    expect(screen.getByText(/Total Files/)).toBeInTheDocument();
    expect(
      screen.queryByText(/Delete this \{\{count\}\} file\(s\) selected\?/)
    ).not.toBeInTheDocument();
  });

  it('deletes only numeric-id checked items from IndexedDB (no server call)', async () => {
    const { db, tx, objectStore } = makeDb();
    mocks.initDB.mockResolvedValue(db);
    mocks.selectorState.tableData = [
      { id: 1, size: 100, isChecked: true },
      { id: 2, size: 100, isChecked: true },
      { id: 3, size: 100, isChecked: false }, // not checked -> skipped
    ];

    render(<FileListHeader />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(screen.getByRole('button', { name: /Delete All/i }));

    await waitFor(() => {
      expect(objectStore.delete).toHaveBeenCalledTimes(2);
    });

    expect(objectStore.delete).toHaveBeenCalledWith(1);
    expect(objectStore.delete).toHaveBeenCalledWith(2);
    expect(mocks.removeTableDataById).toHaveBeenCalledWith(1);
    expect(mocks.removeTableDataById).toHaveBeenCalledWith(2);
    expect(mocks.removeTableDataById).not.toHaveBeenCalledWith(3);
    expect(tx.objectStore).toHaveBeenCalled();
    // no non-numeric ids -> no server-side delete / invalidate
    expect(mocks.delCollnsNdInvalQry).not.toHaveBeenCalled();
    expect(mocks.invalidateQueries).not.toHaveBeenCalled();

    // returns to default view via finally
    await waitFor(() => {
      expect(screen.getByText(/Total Files/)).toBeInTheDocument();
    });
  });

  it('deletes non-numeric-id checked items via server and invalidates queries', async () => {
    const { db, objectStore } = makeDb();
    mocks.initDB.mockResolvedValue(db);
    mocks.delCollnsNdInvalQry.mockResolvedValue(undefined);
    mocks.selectorState.tableData = [
      { id: 'a-uuid', size: 100, isChecked: true }, // non-numeric -> server
      { id: 'b-uuid', size: 100, isChecked: true }, // non-numeric -> server
      { id: 5, size: 100, isChecked: true }, // numeric -> local delete
    ];

    render(<FileListHeader />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(screen.getByRole('button', { name: /Delete All/i }));

    await waitFor(() => {
      expect(mocks.delCollnsNdInvalQry).toHaveBeenCalledTimes(1);
    });

    expect(mocks.delCollnsNdInvalQry).toHaveBeenCalledWith('r-1', ['a-uuid', 'b-uuid']);
    expect(objectStore.delete).toHaveBeenCalledTimes(1);
    expect(objectStore.delete).toHaveBeenCalledWith(5);
    expect(mocks.invalidateQueries).toHaveBeenCalledTimes(1);
    expect(mocks.invalidateQueries).toHaveBeenCalledWith(
      expect.objectContaining({ refetchType: 'all' })
    );

    await waitFor(() => {
      expect(screen.getByText(/Total Files/)).toBeInTheDocument();
    });
  });

  it('swallows errors from initDB and still returns to default view (catch + finally)', async () => {
    const consoleErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.initDB.mockRejectedValue(new Error('db failed'));
    mocks.selectorState.tableData = [
      { id: 1, size: 100, isChecked: true },
      { id: 2, size: 100, isChecked: true },
    ];

    render(<FileListHeader />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(screen.getByRole('button', { name: /Delete All/i }));

    await waitFor(() => {
      expect(consoleErr).toHaveBeenCalledWith(
        'Failed deleting selected files',
        expect.any(Error)
      );
    });

    // finally still runs -> back to default view
    await waitFor(() => {
      expect(screen.getByText(/Total Files/)).toBeInTheDocument();
    });

    expect(mocks.delCollnsNdInvalQry).not.toHaveBeenCalled();
    consoleErr.mockRestore();
  });
});
