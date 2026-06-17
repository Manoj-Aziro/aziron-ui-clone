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
    <div data-testid="drop-zone" onClick={() => onDrop?.({ target: { files: ['f'] } })}>
      {children}
    </div>
  ),
}));

vi.mock('../../utils', () => ({
  convertBytesToMB: () => '1.00 MB',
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

describe('FileListHeader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = {
      tableData: [],
      resource: { id: 'r-1' },
      isModalOpen: 'add',
      isFetchingFiles: false,
    };
  });

  it('renders totals and upload controls when fewer than 2 selected files', () => {
    render(<FileListHeader />);

    expect(screen.getByText(/Total Files/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Upload files/i }));
    expect(mocks.handleFileUpload).toHaveBeenCalled();
  });

  it('shows delete selected action when multiple files are checked', () => {
    mocks.selectorState.tableData = [
      { id: 1, size: 100, isChecked: true },
      { id: 2, size: 100, isChecked: true },
    ];

    render(<FileListHeader />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    expect(screen.getByText(/Delete this \{\{count\}\} file\(s\) selected\?/)).toBeInTheDocument();
  });

  it('calls handleInput when files are dropped on the upload zone', () => {
    render(<FileListHeader />);
    fireEvent.click(screen.getByTestId('drop-zone'));
    expect(mocks.handleInput).toHaveBeenCalled();
  });

  it('cancels the bulk delete confirmation', () => {
    mocks.selectorState.tableData = [
      { id: 1, size: 100, isChecked: true },
      { id: 2, size: 100, isChecked: true },
    ];
    render(<FileListHeader />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    // Back to the totals view
    expect(screen.getByText(/Total Files/)).toBeInTheDocument();
  });

  it('deletes selected files: local from IDB and server-side via batch delete', async () => {
    const txDelete = vi.fn();
    mocks.initDB.mockResolvedValue({
      transaction: () => ({
        objectStore: () => ({ delete: txDelete }),
        done: Promise.resolve(),
      }),
    });
    mocks.delCollnsNdInvalQry.mockResolvedValue({});
    mocks.selectorState.tableData = [
      { id: 5, size: 100, isChecked: true }, // numeric → IDB delete
      { id: 'srv-1', size: 100, isChecked: true }, // string → server delete
      { id: 9, size: 100, isChecked: false }, // unchecked → skipped
    ];

    render(<FileListHeader />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(screen.getByRole('button', { name: /Delete All/i }));

    await waitFor(() => {
      expect(mocks.initDB).toHaveBeenCalled();
      expect(txDelete).toHaveBeenCalledWith(5);
      expect(mocks.delCollnsNdInvalQry).toHaveBeenCalledWith('r-1', ['srv-1']);
      expect(mocks.invalidateQueries).toHaveBeenCalled();
    });
  });
});
