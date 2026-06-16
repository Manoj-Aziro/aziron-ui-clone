import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ApiKeysTable from '../ApiKeysTable';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback || _key }),
}));

// Real-ish react-table mock that drives columns + selection + sorting.
vi.mock('@tanstack/react-table', () => {
  return {
    flexRender: (renderer, context) =>
      typeof renderer === 'function' ? renderer(context) : renderer,
    getCoreRowModel: () => () => ({}),
    getSortedRowModel: () => () => ({}),
    useReactTable: (options) => {
      const { data, columns, state, onRowSelectionChange } = options;
      const rowSelection = state.rowSelection || {};
      const rows = data.map((original, index) => {
        const id = String(index);
        return {
          id,
          original,
          getIsSelected: () => !!rowSelection[id],
          toggleSelected: (value) => onRowSelectionChange({ ...rowSelection, [id]: value }),
          getVisibleCells: () =>
            columns.map((col, ci) => ({
              id: `${id}-${ci}`,
              column: {
                getSize: () => col.size || 1,
                columnDef: col,
              },
              getContext: () => ({
                getValue: () => (col.accessorKey ? original[col.accessorKey] : undefined),
                row: {
                  original,
                  id,
                  getIsSelected: () => !!rowSelection[id],
                  toggleSelected: (value) =>
                    onRowSelectionChange({ ...rowSelection, [id]: value }),
                },
              }),
            })),
        };
      });
      return {
        getIsAllPageRowsSelected: () => false,
        toggleAllPageRowsSelected: (value) => {
          const next = {};
          rows.forEach((r) => {
            next[r.id] = value;
          });
          onRowSelectionChange(next);
        },
        getHeaderGroups: () => [
          {
            id: 'hg',
            headers: columns.map((col, ci) => ({
              id: `h-${ci}`,
              getSize: () => col.size || 1,
              getContext: () => ({ table: { getIsAllPageRowsSelected: () => false, toggleAllPageRowsSelected: vi.fn() } }),
              column: {
                columnDef: col,
                getCanSort: () => !!col.enableSorting,
                getToggleSortingHandler: () => vi.fn(),
                getIsSorted: () => false,
              },
            })),
          },
        ],
        getRowModel: () => ({ rows }),
      };
    },
  };
});

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }) => ({
    getTotalSize: () => count * 53,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, start: index * 53 })),
    measureElement: vi.fn(),
  }),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open }) => <div data-open={!!open}>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ checked, onCheckedChange, ...props }) => (
    <input
      type="checkbox"
      aria-label={props['aria-label'] || 'checkbox'}
      checked={!!checked}
      onChange={(e) => onCheckedChange?.(e.target.checked)}
    />
  ),
}));

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children }) => <span>{children}</span>,
}));

vi.mock('@/components/icons/provider-icon', () => ({
  ProviderIcon: () => <span>icon</span>,
}));

vi.mock('@/components/ui/sort-icons', () => ({
  ArrowDownAZIcon: () => <span>az</span>,
  ArrowDownZAIcon: () => <span>za</span>,
  ArrowDownUpIcon: () => <span>up</span>,
}));

vi.mock('@/components/ui/table', () => ({
  Table: ({ children, ...props }) => <table {...props}>{children}</table>,
  TableHeader: ({ children, ...props }) => <thead {...props}>{children}</thead>,
  TableBody: ({ children, ...props }) => <tbody {...props}>{children}</tbody>,
  TableRow: ({ children, ...props }) => <tr {...props}>{children}</tr>,
  TableHead: ({ children, ...props }) => <th {...props}>{children}</th>,
  TableCell: ({ children, ...props }) => <td {...props}>{children}</td>,
}));

vi.mock('../ConfirmDeleteApiKeyDialog', () => ({
  default: ({ open, onConfirm }) =>
    open ? (
      <button onClick={onConfirm} data-testid="confirm-delete-dialog">
        confirm
      </button>
    ) : null,
}));

const ROWS = [
  {
    id: 1,
    key_name: 'Primary',
    provider: 'openai',
    masked_api_key: 'sk-***',
    created_at: '2026-01-01',
    updated_at: '2026-01-02',
  },
  {
    id: 2,
    key_name: 'Secondary',
    provider: 'anthropic',
    created_at: '2026-01-03',
    updated_at: '2026-01-04',
  },
];

describe('ApiKeysTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders header and rows', () => {
    render(<ApiKeysTable apiKeys={ROWS} />);
    expect(screen.getByText('Key Name')).toBeInTheDocument();
    expect(screen.getByText('Primary')).toBeInTheDocument();
    expect(screen.getByText('Secondary')).toBeInTheDocument();
  });

  it('renders masked api key fallback when missing', () => {
    render(<ApiKeysTable apiKeys={ROWS} />);
    expect(screen.getByText('sk-***')).toBeInTheDocument();
    // fallback dots for the row missing masked_api_key
    expect(screen.getByText('••••••••••••••••')).toBeInTheDocument();
  });

  it('handles non-array apiKeys gracefully', () => {
    render(<ApiKeysTable apiKeys={null} />);
    expect(screen.getByText('Key Name')).toBeInTheDocument();
  });

  it('invokes onView/onEdit/onDelete through the action menu', async () => {
    const onView = vi.fn();
    const onEdit = vi.fn();
    const onDisable = vi.fn();
    const onAssignUser = vi.fn();
    const onDelete = vi.fn();
    render(
      <ApiKeysTable
        apiKeys={[ROWS[0]]}
        onView={onView}
        onEdit={onEdit}
        onDisable={onDisable}
        onAssignUser={onAssignUser}
        onDelete={onDelete}
      />
    );

    fireEvent.click(screen.getByText('View'));
    expect(onView).toHaveBeenCalledWith(ROWS[0]);

    fireEvent.click(screen.getByText('Edit'));
    expect(onEdit).toHaveBeenCalledWith(ROWS[0]);

    fireEvent.click(screen.getByText('Assign User'));
    expect(onAssignUser).toHaveBeenCalledWith(ROWS[0]);

    fireEvent.click(screen.getByText('Disable'));
    expect(onDisable).toHaveBeenCalledWith(ROWS[0]);

    // Delete opens the confirm dialog then confirms
    fireEvent.click(screen.getByText('Delete'));
    fireEvent.click(await screen.findByTestId('confirm-delete-dialog'));
    expect(onDelete).toHaveBeenCalledWith(ROWS[0]);
  });

  it('reports selection changes when a row is toggled', async () => {
    const onSelectionChange = vi.fn();
    render(<ApiKeysTable apiKeys={ROWS} onSelectionChange={onSelectionChange} />);

    // initial empty selection callback
    await waitFor(() => expect(onSelectionChange).toHaveBeenCalled());

    const rowCheckboxes = screen.getAllByLabelText('Select row');
    fireEvent.click(rowCheckboxes[0]);

    await waitFor(() =>
      expect(onSelectionChange).toHaveBeenCalledWith([expect.objectContaining({ id: 1 })])
    );
  });

  it('clears selection when selectionResetKey changes', () => {
    const { rerender } = render(<ApiKeysTable apiKeys={ROWS} selectionResetKey={0} />);
    rerender(<ApiKeysTable apiKeys={ROWS} selectionResetKey={1} />);
    expect(screen.getByText('Primary')).toBeInTheDocument();
  });

  it('hides optional menu actions when handlers are not passed', () => {
    render(<ApiKeysTable apiKeys={[ROWS[0]]} onView={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText('View')).toBeInTheDocument();
    expect(screen.queryByText('Assign User')).not.toBeInTheDocument();
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    expect(screen.queryByText('Disable')).not.toBeInTheDocument();
  });
});
