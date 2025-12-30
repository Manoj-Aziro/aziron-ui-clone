import { useMemo, useState, memo, createContext, useContext, useRef } from 'react';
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

// Context for visibility state without causing parent re-renders
const VisibilityContext = createContext(null);

// Memoized value cell component to prevent re-renders
const ValueCell = memo(function ValueCell({ row, getValue }) {
  const { visibleRowRef, toggleVisibility } = useContext(VisibilityContext);
  const [, forceUpdate] = useState({});
  const value = getValue();
  const isVisible = visibleRowRef.current === row.id;

  const handleToggle = () => {
    toggleVisibility(row.id, () => forceUpdate({}));
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    toast.success(`${row.original.keyName} Value copied`);
  };

  return (
    <div className="flex items-center gap-2">
      <button onClick={handleToggle}>
        {isVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
      </button>
      <button onClick={handleCopy}>
        <Copy className="h-4 w-4" />
      </button>
      <span className="font-mono">{isVisible ? value : '***********************'}</span>
    </div>
  );
});

// Memoized date cell component
const DateCell = memo(function DateCell({ getValue }) {
  const date = new Date(getValue());
  return date.toLocaleDateString('en-US');
});

function VaultTableInner({ vaults = [], loading = false }) {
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
            Key
          </div>
        ),
        enableSorting: false,
      },
      {
        header: 'Key Name',
        accessorKey: 'keyName',
        enableSorting: false,
      },
      {
        header: () => (
          <div className="flex items-center gap-1">
            Value
            <div className="flex flex-col">
              <ArrowDownUp className="h-4 ml-2" />
            </div>
          </div>
        ),
        accessorKey: 'value',
        enableSorting: true,
        cell: (props) => <ValueCell {...props} />,
      },
      {
        header: 'Reference Name',
        accessorKey: 'referenceName',
        enableSorting: false,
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
        accessorKey: 'createdOn',
        enableSorting: true,
        cell: (props) => <DateCell {...props} />,
      },
      {
        header: 'Action',
        cell: () => <MoreHorizontal className="h-4 w-4 text-muted-foreground" />,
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

  return (
    <VisibilityContext.Provider value={{ visibleRowRef, toggleVisibility }}>
      <VaultTableInner {...props} />
    </VisibilityContext.Provider>
  );
}
