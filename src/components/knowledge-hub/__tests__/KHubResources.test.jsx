import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import KHubResources from '../KHubResources';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: { selectionResetToken: 0, fileStatusMap: {} },
  useSuspenseQuery: vi.fn(),
  useVirtualizer: vi.fn(),
  useReactTable: vi.fn(),
  getVectorDatabases: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback }),
}));

vi.mock('@tanstack/react-query', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useSuspenseQuery: (...args) => mocks.useSuspenseQuery(...args),
  };
});

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (...args) => mocks.useVirtualizer(...args),
}));

vi.mock('@/services/apiService', () => ({
  getVectorDatabases: (...args) => mocks.getVectorDatabases(...args),
}));

vi.mock('../comp/const', () => ({
  deleteKnowledgeHub: vi.fn(),
  handleViewOrEdit: vi.fn(),
}));

vi.mock('@tanstack/react-table', () => ({
  flexRender: (renderer, ctx) => (typeof renderer === 'function' ? renderer(ctx) : renderer),
  getCoreRowModel: () => ({}),
  getFilteredRowModel: () => ({}),
  getSortedRowModel: () => ({}),
  useReactTable: (...args) => mocks.useReactTable(...args),
}));

describe('KHubResources', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.useSuspenseQuery.mockReturnValue({ data: [] });
    mocks.useVirtualizer.mockReturnValue({
      getTotalSize: () => 0,
      getVirtualItems: () => [],
      measureElement: vi.fn(),
    });

    mocks.useReactTable.mockImplementation(({ columns }) => ({
      getHeaderGroups: () => [
        {
          id: 'h1',
          headers: columns.map((col, idx) => ({
            id: `h-${idx}`,
            isPlaceholder: false,
            column: {
              columnDef: col,
              getCanSort: () => false,
              getToggleSortingHandler: () => vi.fn(),
              getIsSorted: () => false,
            },
            getContext: () => ({
              table: {
                getRowModel: () => ({ rows: [] }),
                getIsAllPageRowsSelected: () => false,
                toggleAllPageRowsSelected: vi.fn(),
              },
            }),
          })),
        },
      ],
      getRowModel: () => ({ rows: [] }),
      getSelectedRowModel: () => ({ rows: [] }),
    }));
  });

  it('renders empty table state when no resources', () => {
    render(<KHubResources />);

    expect(screen.getByText('No knowledge hubs yet.')).toBeInTheDocument();
  });

  it('renders action header and supports non-sortable header rendering', () => {
    render(<KHubResources />);

    expect(screen.getByText('Action')).toBeInTheDocument();
  });

  it('renders a populated resource row', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [
        {
          id: 'r1',
          name: 'Hub One',
          provider: 'qdrant',
          collections: ['c1', 'c2'],
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
    });

    mocks.useVirtualizer.mockReturnValue({
      getTotalSize: () => 56,
      getVirtualItems: () => [{ index: 0, start: 0 }],
      measureElement: vi.fn(),
    });

    mocks.useReactTable.mockImplementation(({ columns, data }) => ({
      getHeaderGroups: () => [
        {
          id: 'h1',
          headers: columns.map((col, idx) => ({
            id: `h-${idx}`,
            isPlaceholder: false,
            column: {
              columnDef: col,
              getCanSort: () => false,
              getToggleSortingHandler: () => vi.fn(),
              getIsSorted: () => false,
            },
            getContext: () => ({
              table: {
                getRowModel: () => ({
                  rows: data.map((row, rowIndex) => ({
                    id: `r-${rowIndex}`,
                    original: row,
                    getIsSelected: () => false,
                    toggleSelected: vi.fn(),
                  })),
                }),
                getIsAllPageRowsSelected: () => false,
                toggleAllPageRowsSelected: vi.fn(),
              },
            }),
          })),
        },
      ],
      getRowModel: () => ({
        rows: data.map((row, rowIndex) => ({
          id: `r-${rowIndex}`,
          original: row,
          getVisibleCells: () =>
            columns.map((col, colIndex) => ({
              id: `c-${rowIndex}-${colIndex}`,
              column: {
                columnDef: col,
                getSize: () => 1,
              },
              getContext: () => ({
                row: {
                  id: `r-${rowIndex}`,
                  original: row,
                  getIsSelected: () => false,
                  toggleSelected: vi.fn(),
                },
                getValue: () => row[col.accessorKey],
              }),
            })),
        })),
      }),
      getSelectedRowModel: () => ({ rows: [] }),
    }));

    render(<KHubResources />);

    expect(screen.getByText('Hub One')).toBeInTheDocument();
    expect(screen.getByText('qdrant')).toBeInTheDocument();
  });
});
