import { fireEvent, render, screen } from '@testing-library/react';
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
});
