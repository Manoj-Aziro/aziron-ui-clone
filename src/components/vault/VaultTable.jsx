import { useMemo, useState, memo, createContext, useContext, useRef, useEffect } from 'react';
import PropTypes from 'prop-types';
import { getVaultValue } from '@/services/apiService';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Eye, EyeOff, Copy, MoreHorizontal, ArrowDownUp, Info } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { formatToDDMMYYYY } from '../knowledge-hub/utils';

// Column sizing
const TOTAL_COLUMN_SIZE_UNITS = 12;
const MIN_WIDTH_PER_UNIT = 80;

const VisibilityContext = createContext(null);

function ActionMenu({ row, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);

  const handleEdit = async () => {
    setOpen(false);
    let value = '';
    try {
      const key = row.original.key;
      const response = await getVaultValue(key);
      value = response?.data?.data?.value ?? '';
    } catch {}
    onEdit && onEdit({ key: row.original.key, value });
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
          onClick={onDelete}
        >
          Delete
        </button>
      </PopoverContent>
    </Popover>
  );
}

ActionMenu.propTypes = {
  row: PropTypes.object.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
};

const ValueCell = memo(function ValueCell({ row }) {
  const { visibleRowRef, toggleVisibility } = useContext(VisibilityContext);
  const [, forceUpdate] = useState({});
  const [fetchedValue, setFetchedValue] = useState(null);
  const [loading, setLoading] = useState(false);
  const isVisible = visibleRowRef.current === row.id;

  const handleToggle = async () => {
    if (!isVisible) {
      setLoading(true);
      try {
        const key = row.original.key;
        const response = await getVaultValue(key);
        setFetchedValue(response?.data?.data?.value ?? '');
      } catch {
        toast.error('Failed to fetch value');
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
    <div className="flex items-center gap-2 w-full">
      <button
        onClick={handleToggle}
        disabled={loading}
        className="p-1 rounded hover:bg-muted transition-colors flex-shrink-0"
      >
        {isVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
      </button>
      <span className="font-mono flex-1 truncate">
        {isVisible ? (loading ? 'Loading...' : (fetchedValue ?? '')) : '********************'}
      </span>
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={handleCopy}
              disabled={!isVisible}
              className="p-1 rounded hover:bg-muted transition-colors disabled:opacity-50 disabled:hover:bg-transparent flex-shrink-0"
            >
              {row?.original?.type === 'prompt' ? (
                <Info className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </TooltipTrigger>
          {!isVisible && (
            <TooltipContent side="top" className="text-xs">
              Click the eye icon to reveal and copy
            </TooltipContent>
          )}
        </Tooltip>
      </TooltipProvider>
    </div>
  );
});

ValueCell.propTypes = {
  row: PropTypes.object.isRequired,
};

const DateCell = memo(function DateCell({ getValue }) {
  return formatToDDMMYYYY(getValue());
});
DateCell.propTypes = { getValue: PropTypes.func.isRequired };

function VaultTableInner({ vaults, loading, onEdit, onDelete }) {
  const [rowSelection, setRowSelection] = useState({});
  const { visibleRowRef } = useContext(VisibilityContext);
  const tableContainerRef = useRef(null);

  const handleDelete = (row) => {
    // setDeleteTarget(row.original);
    // setDialogOpen(true);
  };

  const columns = useMemo(
    () => [
      {
        header: 'Key Name',
        accessorKey: 'key',
        cell: ({ getValue }) => <span className="w-full">{getValue()}</span>,
        size: 2,
      },
      { header: 'Value', accessorKey: 'value', cell: (props) => <ValueCell {...props} />, size: 3 },
      {
        header: 'Reference Id',
        id: 'referenceId',
        accessorKey: 'key',
        cell: ({ getValue }) => <span className="font-mono w-full">{`{{${getValue()}}}`}</span>,
        size: 2.5,
      },
      {
        header: 'Secret Type',
        accessorKey: 'type',
        cell: ({ getValue }) => (
          <div className="flex items-center gap-2 w-full">
            <span className="border border-border rounded-md px-3">{getValue() || 'API key'}</span>
          </div>
        ),
        size: 1.5,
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
        cell: (props) => <DateCell {...props} />,
        size: 2,
      },
      {
        header: 'Action',
        cell: ({ row }) => (
          <ActionMenu
            row={row}
            onEdit={onEdit}
            onDelete={() => onDelete({ key: row.original.key })}
          />
        ),
        size: 1,
      },
    ],
    [onEdit, onDelete]
  );

  const table = useReactTable({
    data: vaults,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    onRowSelectionChange: setRowSelection,
    getRowId: (row, index) => `${row.id}-${index}`,
    state: { rowSelection },
    defaultColumn: { minSize: 0, size: 0 },
  });

  const { rows } = table.getRowModel();
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => 53,
    overscan: 5,
  });

  if (loading)
    return (
      <div className="flex items-center justify-center py-8 text-muted-foreground">
        Loading vaults...
      </div>
    );

  return (
    <div className="space-y-4">
      <div
        className="rounded-xl border border-border/50 bg-transparent"
        style={{ maxHeight: 'calc(100vh - 220px)', position: 'relative', overflow: 'hidden' }}
      >
        <div
          ref={tableContainerRef}
          style={{ maxHeight: 'calc(100vh - 220px)', overflowY: 'auto', overflowX: 'auto' }}
        >
          <table className="w-full" style={{ display: 'grid', minWidth: '1000px' }}>
            <thead
              className="border-b"
              style={{
                display: 'grid',
                position: 'sticky',
                top: 0,
                zIndex: 2,
                backgroundColor: 'hsl(var(--background))',
                boxShadow: '0 2px 4px 0 rgba(0,0,0,0.1)',
              }}
            >
              {table.getHeaderGroups().map((headerGroup, index) => (
                <tr key={index} style={{ display: 'flex', width: '100%' }}>
                  {headerGroup.headers.map((header, index) => (
                    <th
                      key={index}
                      className="px-4 py-3 text-left text-sm font-medium whitespace-nowrap"
                      style={{
                        display: 'flex',
                        width: `${(header.getSize() / TOTAL_COLUMN_SIZE_UNITS) * 100}%`,
                        minWidth: `${header.getSize() * MIN_WIDTH_PER_UNIT}px`,
                        alignItems: 'center',
                      }}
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
            <tbody
              style={{
                display: 'grid',
                height: `${rowVirtualizer.getTotalSize()}px`,
                position: 'relative',
              }}
            >
              {rowVirtualizer.getVirtualItems().map((virtualRow, index) => {
                const row = rows[virtualRow.index];
                // console.log('row.getVisibleCells()', row.getVisibleCells())
                return (
                  <tr
                    key={row.id}
                    data-index={index}
                    ref={(node) => rowVirtualizer.measureElement(node)}
                    style={{
                      display: 'flex',
                      position: 'absolute',
                      transform: `translateY(${virtualRow.start}px)`,
                      width: '100%',
                    }}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="px-4 py-3 text-sm"
                        style={{
                          display: 'flex',
                          width: `${(cell.column.getSize() / TOTAL_COLUMN_SIZE_UNITS) * 100}%`,
                          minWidth: `${cell.column.getSize() * MIN_WIDTH_PER_UNIT}px`,
                          alignItems: 'center',
                        }}
                      >
                        {typeof cell.column.columnDef.cell === 'function'
                          ? cell.column.columnDef.cell(cell.getContext())
                          : flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

VaultTableInner.propTypes = {
  vaults: PropTypes.array,
  loading: PropTypes.bool,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
};

export default function VaultTable({ onEdit, onDelete, vaults, loading, triggerReset }) {
  const visibleRowRef = useRef(null);
  const cellUpdatersRef = useRef(new Map());

  useEffect(() => {
    visibleRowRef.current = null;
    cellUpdatersRef.current.forEach((set) => set.forEach((fn) => fn()));
  }, [triggerReset]);

  const toggleVisibility = (rowId, forceUpdateFn) => {
    if (!cellUpdatersRef.current.has(rowId)) cellUpdatersRef.current.set(rowId, new Set());
    cellUpdatersRef.current.get(rowId).add(forceUpdateFn);
    const prev = visibleRowRef.current;
    visibleRowRef.current = visibleRowRef.current === rowId ? null : rowId;
    cellUpdatersRef.current.get(rowId).forEach((fn) => fn());
    if (prev && prev !== rowId && cellUpdatersRef.current.has(prev))
      cellUpdatersRef.current.get(prev).forEach((fn) => fn());
  };

  return (
    <VisibilityContext.Provider value={{ visibleRowRef, toggleVisibility }}>
      <VaultTableInner vaults={vaults} loading={loading} onEdit={onEdit} onDelete={onDelete} />
    </VisibilityContext.Provider>
  );
}

VaultTable.propTypes = {
  vaults: PropTypes.array,
  loading: PropTypes.bool,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  triggerReset: PropTypes.any,
};
