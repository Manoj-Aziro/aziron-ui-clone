import { useMemo, useState, memo, createContext, useContext, useRef } from 'react';
import { getVaultValue } from '@/services/apiService';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  Eye,
  EyeOff,
  Copy,
  KeyRound,
  MoreHorizontal,
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

// ActionMenu for edit/delete (must be outside of columns array and after imports)
function ActionMenu({ row, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const handleEdit = async () => {
    setOpen(false);
    let value = '';
    try {
      const key = row.original.key;
      const response = await getVaultValue(key);
      value = response?.data?.data?.value ?? '';
    } catch (err) {
      // Optionally handle error, e.g., toast.error('Failed to fetch value');
    }
    if (onEdit) {
      onEdit({ key: row.original.key, value });
    }
  };
  const handleDelete = () => {
    setOpen(false);
    if (onDelete) {
      onDelete({ key: row.original.key });
    }
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Actions">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-32 p-1">
        <button
          className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm"
          onClick={handleEdit}
        >
          Edit
        </button>
        <div className="my-1 h-px bg-border" />
        <button
          className="w-full text-left px-3 py-2 hover:bg-destructive/10 text-destructive rounded text-sm"
          onClick={handleDelete}
        >
          Delete
        </button>
      </PopoverContent>
    </Popover>
  );
}

// Context for visibility state without causing parent re-renders
const VisibilityContext = createContext(null);

// Memoized value cell component to prevent re-renders
const ValueCell = memo(function ValueCell({ row, getValue }) {
  const { visibleRowRef, toggleVisibility } = useContext(VisibilityContext);
  const [, forceUpdate] = useState({});
  const [fetchedValue, setFetchedValue] = useState(null);
  const [loading, setLoading] = useState(false);
  const value = getValue();
  const isVisible = visibleRowRef.current === row.id;

  const handleToggle = async () => {
    if (!isVisible) {
      setLoading(true);
      try {
        const key = row.original.key;
        const response = await getVaultValue(key);
        setFetchedValue(response?.data?.data?.value ?? '');
      } catch (err) {
        toast.error('Failed to fetch value');
        setFetchedValue('');
      } finally {
        setLoading(false);
      }
    }
    toggleVisibility(row.id, () => forceUpdate({}));
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(isVisible ? (fetchedValue ?? '') : '');
    toast.success(`${row.original.key} Value copied`);
  };

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={handleToggle}
        disabled={loading}
        className="p-1 rounded hover:bg-muted transition-colors"
      >
        {isVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
      </button>
      <button
        onClick={handleCopy}
        disabled={!isVisible}
        className="p-1 rounded hover:bg-muted transition-colors disabled:opacity-50 disabled:hover:bg-transparent"
      >
        <Copy className="h-4 w-4" />
      </button>
      <span className="font-mono">
        {isVisible ? (loading ? 'Loading...' : (fetchedValue ?? '')) : '***********************'}
      </span>
    </div>
  );
});

// Memoized date cell component
const DateCell = memo(function DateCell({ getValue }) {
  const date = new Date(getValue());
  return date.toLocaleDateString('en-US');
});

function VaultTableInner({ vaults = [], loading = false, onEdit, onDelete }) {
  const [rowSelection, setRowSelection] = useState({});
  const { visibleRowRef } = useContext(VisibilityContext);

  const columns = useMemo(
    () => [
      {
        header: 'Category',
        accessorKey: 'category',
        cell: () => (
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-muted-foreground" />
            API
          </div>
        ),
        enableSorting: false,
      },
      {
        header: 'Key Name',
        accessorKey: 'key',
        enableSorting: false,
      },
      {
        header: () => (
          <div className="flex items-center gap-1" style={{ width: 180 }}>
            Value
            <div className="flex flex-col">
              <ArrowDownUp className="h-4 ml-2" />
            </div>
          </div>
        ),
        accessorKey: 'value',
        enableSorting: true,
        cell: (props) => (
          <div
            style={{
              minWidth: 180,
              maxWidth: 180,
              width: 180,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            <ValueCell {...props} />
          </div>
        ),
        size: 180,
      },
      {
        header: 'Reference Name',
        accessorKey: 'key',
        enableSorting: false,
        cell: ({ getValue }) => <span className="font-mono">{`{{${getValue()}}}`}</span>,
      },
      {
        header: () => (
          <div className="flex items-center gap-1">
            Created On
            <div className="flex flex-col">
              <ArrowDownUp className="h-4 ml-2" />
            </div>
          </div>
        ),
        accessorKey: 'created_at',
        enableSorting: true,
        cell: (props) => <DateCell {...props} />,
      },
      {
        header: 'Action',
        cell: ({ row }) => <ActionMenu row={row} onEdit={onEdit} onDelete={onDelete} />, // Use new ActionMenu component
      },
    ],
    []
  );

  const table = useReactTable({
    data: vaults,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onRowSelectionChange: setRowSelection,
    state: {
      rowSelection,
    },
    initialState: {
      pagination: {
        pageSize: 5,
      },
    },
  });
  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="text-muted-foreground">Loading vaults...</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto overflow-y-auto rounded-xl border border-border/50 bg-transparent">
        <table className="w-full min-w-[640px]">
          <thead className="border-b bg-muted/50">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="px-4 py-3 text-left text-sm font-medium whitespace-nowrap"
                    onClick={
                      header.column.getCanSort()
                        ? header.column.getToggleSortingHandler()
                        : undefined
                    }
                  >
                    <div
                      className={`flex items-center gap-1 ${header.column.getCanSort() ? 'cursor-pointer' : ''}`}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </div>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => {
              return (
                <tr key={row.id} className="border-b last:border-0">
                  {row.getVisibleCells().map((cell) => {
                    const cellProps = cell.column.columnDef.meta?.cellProps || {};
                    return (
                      <td key={cell.id} className="px-4 py-3 text-sm">
                        {typeof cell.column.columnDef.cell === 'function'
                          ? cell.column.columnDef.cell({ ...cell.getContext(), ...cellProps })
                          : flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between">
        {/* Left side - Selection count */}
        <div className="text-sm text-muted-foreground">
          {table.getFilteredSelectedRowModel().rows.length} of{' '}
          {table.getFilteredRowModel().rows.length} row(s) selected.
        </div>

        {/* Right side - Pagination controls */}
        <div className="flex items-center gap-2">
          <button
            className="flex items-center gap-1 px-3 py-1 text-sm rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </button>

          {/* Page numbers */}
          <div className="flex items-center gap-1">
            {Array.from({ length: table.getPageCount() }, (_, i) => i).map((pageIndex) => {
              const currentPage = table.getState().pagination.pageIndex;
              const totalPages = table.getPageCount();

              // Show first page, last page, current page and adjacent pages
              if (
                pageIndex === 0 ||
                pageIndex === totalPages - 1 ||
                (pageIndex >= currentPage - 1 && pageIndex <= currentPage + 1)
              ) {
                return (
                  <button
                    key={pageIndex}
                    className={`px-3 py-1 text-sm border rounded ${
                      currentPage === pageIndex
                        ? 'bg-primary text-primary-foreground'
                        : 'hover:bg-muted'
                    }`}
                    onClick={() => table.setPageIndex(pageIndex)}
                  >
                    {pageIndex + 1}
                  </button>
                );
              } else if (pageIndex === currentPage - 2 || pageIndex === currentPage + 2) {
                return (
                  <span key={pageIndex} className="px-1">
                    ...
                  </span>
                );
              }
              return null;
            })}
          </div>

          <button
            className="flex items-center gap-1 px-3 py-1 text-sm rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function VaultTable(props) {
  const visibleRowRef = useRef(null);
  const cellUpdatersRef = useRef(new Map());

  // Reset visibility when triggerReset changes (e.g., after vault update)
  const { triggerReset } = props;
  const prevTriggerResetRef = useRef(triggerReset);

  if (prevTriggerResetRef.current !== triggerReset && visibleRowRef.current !== null) {
    // Close any open eye by resetting visibility
    const prevVisibleRow = visibleRowRef.current;
    visibleRowRef.current = null;

    // Force update the previously visible cell
    if (prevVisibleRow && cellUpdatersRef.current.has(prevVisibleRow)) {
      cellUpdatersRef.current.get(prevVisibleRow).forEach((fn) => fn());
    }

    prevTriggerResetRef.current = triggerReset;
  }

  const toggleVisibility = (rowId, forceUpdateFn) => {
    // Store the force update function for this cell
    if (!cellUpdatersRef.current.has(rowId)) {
      cellUpdatersRef.current.set(rowId, new Set());
    }
    cellUpdatersRef.current.get(rowId).add(forceUpdateFn);

    // Get the previously visible row
    const prevVisibleRow = visibleRowRef.current;

    // Toggle visibility
    visibleRowRef.current = visibleRowRef.current === rowId ? null : rowId;

    // Force update the clicked cell
    if (cellUpdatersRef.current.has(rowId)) {
      cellUpdatersRef.current.get(rowId).forEach((fn) => fn());
    }

    // Force update the previously visible cell if different
    if (prevVisibleRow && prevVisibleRow !== rowId && cellUpdatersRef.current.has(prevVisibleRow)) {
      cellUpdatersRef.current.get(prevVisibleRow).forEach((fn) => fn());
    }
  };

  // Pass onEdit/onDelete down from props
  return (
    <VisibilityContext.Provider value={{ visibleRowRef, toggleVisibility }}>
      <VaultTableInner {...props} onEdit={props.onEdit} onDelete={props.onDelete} />
    </VisibilityContext.Provider>
  );
}
