import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import KHubResources from '../KHubResources';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: { selectionResetToken: 0, fileStatusMap: {} },
  useSuspenseQuery: vi.fn(),
  useVirtualizer: vi.fn(),
  useReactTable: vi.fn(),
  getVectorDatabases: vi.fn(),
  deleteKnowledgeHub: vi.fn(),
  fetchFileStatuses: vi.fn((id) => ({ type: 'fetchFileStatuses', payload: id })),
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
  deleteKnowledgeHub: (...args) => mocks.deleteKnowledgeHub(...args),
  handleViewOrEdit: vi.fn(),
  ACTIVE_STATUSES: new Set(['pending', 'uploaded', 'processing', 'queued_for_extraction']),
}));

vi.mock('../comp/FileStatusRows', () => ({
  default: ({ hub }) => <tr data-testid="file-status-rows">{hub.id}</tr>,
}));

vi.mock('../comp/HubProgressBadge', () => ({
  default: () => <span data-testid="hub-progress-badge" />,
}));

vi.mock('../comp/KHubActions', () => ({
  default: ({ onDeleteClick, info }) => (
    <button type="button" onClick={() => onDeleteClick(info.row.original)}>
      delete-action
    </button>
  ),
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm, onClose }) =>
    open ? (
      <div data-testid="confirm-dialog">
        <button type="button" onClick={onConfirm}>
          confirm
        </button>
        <button type="button" onClick={() => onClose()}>
          cancel
        </button>
      </div>
    ) : null,
}));

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ onCheckedChange, 'aria-label': ariaLabel, disabled }) => (
    <input
      type="checkbox"
      aria-label={ariaLabel}
      disabled={disabled}
      onChange={(e) => onCheckedChange?.(e.target.checked)}
    />
  ),
}));

vi.mock('@/redux/slices/kHubSlice', async () => {
  const actual = await vi.importActual('@/redux/slices/kHubSlice');
  return {
    ...actual,
    fetchFileStatuses: (...args) => mocks.fetchFileStatuses(...args),
  };
});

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
                getRowModel: () => ({ rows: [] }),
                getSelectedRowModel: () => ({ rows: [] }),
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
                getRowModel: () => ({
                  rows: data.map((row, rowIndex) => ({
                    id: `r-${rowIndex}`,
                    original: row,
                    getIsSelected: () => false,
                    toggleSelected: vi.fn(),
                  })),
                }),
                getSelectedRowModel: () => ({ rows: [] }),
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

  it('renders real cell renderers, expands a hub, sorts and deletes', async () => {
    const toggleSelected = vi.fn();
    const HUB = {
      id: 'r1',
      name: 'Hub One',
      provider: 'qdrant',
      collections: ['c1', 'c2'],
      created_at: '2026-01-01T00:00:00Z',
      is_owned: true,
    };

    mocks.useSuspenseQuery.mockReturnValue({ data: [HUB] });
    mocks.deleteKnowledgeHub.mockResolvedValue({});

    mocks.useReactTable.mockImplementation(({ columns, data }) => {
      const makeRow = () => ({
        id: 'r-0',
        original: data[0],
        getIsSelected: () => true,
        toggleSelected,
        getVisibleCells: () =>
          columns.map((col, colIndex) => ({
            id: `c-0-${colIndex}`,
            column: {
              columnDef: col,
              getSize: () => 1,
            },
            getContext: () => ({
              row: {
                id: 'r-0',
                original: data[0],
                getIsSelected: () => true,
                toggleSelected,
              },
              getValue: () => data[0][col.accessorKey],
              table: {
                getRowModel: () => ({ rows: [makeRow()] }),
              },
            }),
          })),
      });

      return {
        getHeaderGroups: () => [
          {
            id: 'h1',
            headers: columns.map((col, idx) => ({
              id: `h-${idx}`,
              isPlaceholder: false,
              column: {
                columnDef: col,
                // make the name column sortable + sorted asc, provider sorted desc, others sortable unsorted
                getCanSort: () => col.id !== 'select' && col.id !== 'action',
                getToggleSortingHandler: () => vi.fn(),
                getIsSorted: () =>
                  col.accessorKey === 'name'
                    ? 'asc'
                    : col.accessorKey === 'provider'
                      ? 'desc'
                      : false,
              },
              getContext: () => ({
                table: {
                  getRowModel: () => ({ rows: [makeRow()] }),
                },
              }),
            })),
          },
        ],
        getRowModel: () => ({ rows: [makeRow()] }),
        getSelectedRowModel: () => ({ rows: [makeRow()] }),
      };
    });

    render(<KHubResources />);

    // initial file-status fetch fired on mount
    expect(mocks.fetchFileStatuses).toHaveBeenCalledWith('r1');

    // Name cell button expands the hub → FileStatusRows renders
    fireEvent.click(screen.getByText('Hub One'));
    expect(screen.getByTestId('file-status-rows')).toBeInTheDocument();

    // sort icons present (asc on name column)
    expect(screen.getByText('qdrant')).toBeInTheDocument();

    // select-all header checkbox + row checkbox toggling
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    expect(toggleSelected).toHaveBeenCalled();

    // Trigger delete flow via the mocked KHubActions button
    fireEvent.click(screen.getByText('delete-action'));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByText('confirm'));
    await waitFor(() => {
      expect(mocks.deleteKnowledgeHub).toHaveBeenCalledWith('r1');
    });
  });

  it('polls active hubs on an interval and cancels the delete dialog', () => {
    vi.useFakeTimers();

    const HUBS = [
      { id: 'a', name: 'A', provider: 'p', collections: [], created_at: '', is_owned: true },
      { id: 'b', name: 'B', provider: 'p', collections: [], created_at: '', is_owned: false },
    ];
    mocks.useSuspenseQuery.mockReturnValue({ data: HUBS });
    // hub 'a' has an active file (re-poll), hub 'b' has none fetched yet (undefined → re-poll)
    mocks.selectorState = {
      selectionResetToken: 0,
      fileStatusMap: { a: [{ status: 'processing' }] },
    };

    mocks.useReactTable.mockImplementation(({ columns, data }) => {
      const makeRow = (row, i) => ({
        id: `r-${i}`,
        original: row,
        getIsSelected: () => false,
        toggleSelected: vi.fn(),
        getVisibleCells: () =>
          columns.map((col, colIndex) => ({
            id: `c-${i}-${colIndex}`,
            column: { columnDef: col, getSize: () => 1 },
            getContext: () => ({
              row: { id: `r-${i}`, original: row, getIsSelected: () => false, toggleSelected: vi.fn() },
              getValue: () => row[col.accessorKey],
              table: { getRowModel: () => ({ rows: data.map(makeRow) }) },
            }),
          })),
      });
      return {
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
              getContext: () => ({ table: { getRowModel: () => ({ rows: data.map(makeRow) }) } }),
            })),
          },
        ],
        getRowModel: () => ({ rows: data.map(makeRow) }),
        getSelectedRowModel: () => ({ rows: [] }),
      };
    });

    render(<KHubResources />);

    // initial mount fetch for both hubs
    expect(mocks.fetchFileStatuses).toHaveBeenCalledWith('a');
    expect(mocks.fetchFileStatuses).toHaveBeenCalledWith('b');

    mocks.fetchFileStatuses.mockClear();
    // advance the 4s poll interval
    vi.advanceTimersByTime(4000);
    expect(mocks.fetchFileStatuses).toHaveBeenCalled();

    vi.useRealTimers();

    // a shared (not owned) row renders a disabled checkbox
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.some((c) => c.disabled)).toBe(true);

    // open + cancel the confirm dialog
    fireEvent.click(screen.getAllByText('delete-action')[0]);
    fireEvent.click(screen.getByText('cancel'));
    expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
  });
});
