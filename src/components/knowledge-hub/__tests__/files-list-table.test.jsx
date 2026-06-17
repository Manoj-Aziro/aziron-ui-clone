import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import FilesListTable from '../files-list-table';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {
    tableData: [],
    resource: null,
    fileValidationError: null,
    isModalOpen: 'add',
    isFetchingFiles: false,
    fetchFilesError: null,
  },
  useReactTable: vi.fn(),
  useTranslation: vi.fn(),
  initDB: vi.fn(),
  delCollnsNdInvalQry: vi.fn(),
  fetchKHubFiles: vi.fn((a) => ({ type: 'fetchKHubFiles', payload: a })),
  invalidateQueries: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback || _key }),
}));

vi.mock('@tanstack/react-table', () => ({
  createColumnHelper: () => ({
    accessor: (key, conf) => ({ ...conf, accessorKey: key }),
  }),
  flexRender: (renderer, ctx) => (typeof renderer === 'function' ? renderer(ctx) : renderer),
  getCoreRowModel: () => ({}),
  getSortedRowModel: () => ({}),
  useReactTable: (...args) => mocks.useReactTable(...args),
}));

vi.mock('@/components/LoadingScreen', () => ({
  LoadingScreen: () => <div>loading-screen</div>,
}));

vi.mock('../utils', () => ({
  convertBytesToMB: (b) => (b ? `${b}B` : null),
  formatToDDMMYYYY: () => '01/01/2026',
  initDB: (...args) => mocks.initDB(...args),
}));

vi.mock('../utils/form-utils', () => ({
  delCollnsNdInvalQry: (...args) => mocks.delCollnsNdInvalQry(...args),
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: { invalidateQueries: (...args) => mocks.invalidateQueries(...args) },
}));

vi.mock('@/redux/slices/kHubSlice', async () => {
  const actual = await vi.importActual('@/redux/slices/kHubSlice');
  return {
    ...actual,
    fetchKHubFiles: (...args) => mocks.fetchKHubFiles(...args),
  };
});

// A flexible table mock that maps columns/rows so cell renderers run.
function makeTable({ columns, data }) {
  return {
    getHeaderGroups: () => [
      {
        id: 'h',
        headers: columns.map((col, idx) => ({
          id: `h-${idx}`,
          colSpan: 1,
          isPlaceholder: false,
          column: {
            getCanSort: () => col.enableSorting !== false,
            getToggleSortingHandler: () => vi.fn(),
            getNextSortingOrder: () => 'asc',
            getIsSorted: () => (idx === 1 ? 'asc' : false),
            columnDef: col,
          },
          getContext: () => ({ table: {} }),
        })),
      },
    ],
    getRowModel: () => ({
      rows: data.map((row, rowIndex) => ({
        id: `row-${rowIndex}`,
        original: row,
        getVisibleCells: () =>
          columns.map((col, colIndex) => ({
            id: `c-${rowIndex}-${colIndex}`,
            column: { columnDef: col },
            getValue: () => row[col.accessorKey],
            getContext: () => ({
              getValue: () => row[col.accessorKey],
              row: { original: row },
            }),
          })),
      })),
    }),
  };
}

describe('FilesListTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.selectorState = {
      tableData: [],
      resource: null,
      fileValidationError: null,
      isModalOpen: 'add',
      isFetchingFiles: false,
      fetchFilesError: null,
    };

    mocks.useReactTable.mockReturnValue({
      getHeaderGroups: () => [],
      getRowModel: () => ({ rows: [] }),
    });
  });

  it('renders loading screen while fetching files', () => {
    mocks.selectorState.isFetchingFiles = true;

    render(<FilesListTable />);

    expect(screen.getByText('loading-screen')).toBeInTheDocument();
  });

  it('renders fetch error state', () => {
    mocks.selectorState.fetchFilesError = 'failed';

    render(<FilesListTable />);

    expect(screen.getByText('Error loading data.')).toBeInTheDocument();
  });

  it('renders file validation error when provided', () => {
    mocks.selectorState.fileValidationError = 'Invalid file format';

    render(<FilesListTable />);

    expect(screen.getByText('Invalid file format')).toBeInTheDocument();
  });

  it('renders row cells and toggles delete confirmation row', () => {
    mocks.selectorState.tableData = [
      {
        id: 'f1',
        name: 'alpha.pdf',
        size: 1024,
        date: '2026-01-01T00:00:00Z',
        status: 'completed',
        isChecked: false,
      },
    ];

    mocks.useReactTable.mockImplementation(({ columns, data }) => ({
      getHeaderGroups: () => [
        {
          id: 'h',
          headers: columns.map((col, idx) => ({
            id: `h-${idx}`,
            colSpan: 1,
            isPlaceholder: false,
            column: {
              getCanSort: () => false,
              getToggleSortingHandler: () => vi.fn(),
              getNextSortingOrder: () => false,
              getIsSorted: () => false,
              columnDef: col,
            },
            getContext: () => ({ table: {} }),
          })),
        },
      ],
      getRowModel: () => ({
        rows: data.map((row, rowIndex) => ({
          id: `row-${rowIndex}`,
          original: row,
          getVisibleCells: () =>
            columns.map((col, colIndex) => ({
              id: `c-${rowIndex}-${colIndex}`,
              column: { columnDef: col },
              getValue: () => row[col.accessorKey],
              getContext: () => ({
                getValue: () => row[col.accessorKey],
                row: { original: row },
              }),
            })),
        })),
      }),
    }));

    render(<FilesListTable />);

    expect(screen.getByText('alpha.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByText('Delete this file?')).toBeInTheDocument();
  });

  it('renders cells (status icons, size dash, header checkbox) and toggles all', () => {
    mocks.selectorState.tableData = [
      { id: 1, name: 'a.pdf', size: 0, date: '2026-01-01', status: 'processing', isChecked: false },
      { id: 'srv-2', name: 'b.pdf', size: 2048, date: '', status: 'failed', isChecked: true },
    ];
    mocks.useReactTable.mockImplementation(makeTable);

    render(<FilesListTable />);

    // header select-all checkbox
    const headerCheckbox = document.getElementById('file-list-header-input');
    expect(headerCheckbox).toBeInTheDocument();
    fireEvent.click(headerCheckbox);
    expect(mocks.dispatch).toHaveBeenCalled();

    // row InputCell checkbox toggles
    const rowCheckboxes = screen.getAllByRole('checkbox');
    fireEvent.click(rowCheckboxes[1]);
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('fetches files in edit mode when resource has collections', () => {
    mocks.selectorState = {
      tableData: [{ id: 'x', name: 'f', size: 1, status: 'completed', isChecked: false }],
      resource: { id: 'res-1', collections: ['c1'] },
      fileValidationError: null,
      isModalOpen: 'edit',
      isFetchingFiles: false,
      fetchFilesError: null,
    };
    mocks.useReactTable.mockImplementation(makeTable);

    render(<FilesListTable />);

    expect(mocks.fetchKHubFiles).toHaveBeenCalledWith({ resourceId: 'res-1', mode: 'edit' });
  });

  it('redirects to upload tab when edit mode hub has no collections or files', () => {
    mocks.selectorState = {
      tableData: [],
      resource: { id: 'res-2', collections: [] },
      fileValidationError: null,
      isModalOpen: 'edit',
      isFetchingFiles: false,
      fetchFilesError: null,
    };
    mocks.useReactTable.mockImplementation(makeTable);

    render(<FilesListTable />);

    // setTabValue dispatch fired, fetch did not
    expect(mocks.fetchKHubFiles).not.toHaveBeenCalled();
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('deletes a locally stored file (numeric id) from IndexedDB', async () => {
    const txDelete = vi.fn();
    mocks.initDB.mockResolvedValue({
      transaction: () => ({
        objectStore: () => ({ delete: txDelete }),
        done: Promise.resolve(),
      }),
    });
    mocks.selectorState = {
      tableData: [
        { id: 7, name: 'local.pdf', size: 10, date: '', status: 'completed', isChecked: false },
      ],
      resource: { id: 'res-3' },
      fileValidationError: null,
      isModalOpen: 'edit',
      isFetchingFiles: false,
      fetchFilesError: null,
    };
    mocks.useReactTable.mockImplementation(makeTable);

    render(<FilesListTable />);

    // open delete confirmation (last button is the trash toggle of the row)
    const toggleButtons = screen.getAllByRole('button');
    fireEvent.click(toggleButtons[toggleButtons.length - 1]);

    fireEvent.click(screen.getByRole('button', { name: /^Delete$/ }));

    await waitFor(() => {
      expect(mocks.initDB).toHaveBeenCalled();
      expect(txDelete).toHaveBeenCalledWith(7);
    });
  });

  it('deletes a server-side file (string id) via collection batch delete', async () => {
    mocks.initDB.mockResolvedValue({
      transaction: () => ({
        objectStore: () => ({ delete: vi.fn() }),
        done: Promise.resolve(),
      }),
    });
    mocks.delCollnsNdInvalQry.mockResolvedValue({});
    mocks.selectorState = {
      tableData: [
        { id: 'srv-9', name: 'srv.pdf', size: 10, date: '', status: 'completed', isChecked: false },
      ],
      resource: { id: 'res-4' },
      fileValidationError: null,
      isModalOpen: 'edit',
      isFetchingFiles: false,
      fetchFilesError: null,
    };
    mocks.useReactTable.mockImplementation(makeTable);

    render(<FilesListTable />);

    const toggleButtons = screen.getAllByRole('button');
    fireEvent.click(toggleButtons[toggleButtons.length - 1]);
    fireEvent.click(screen.getByRole('button', { name: /^Delete$/ }));

    await waitFor(() => {
      expect(mocks.delCollnsNdInvalQry).toHaveBeenCalledWith('res-4', ['srv-9']);
      expect(mocks.invalidateQueries).toHaveBeenCalled();
    });
  });
});
