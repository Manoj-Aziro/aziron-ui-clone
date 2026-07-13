/* eslint-disable react-hooks/incompatible-library */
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
import { Eye, EyeOff, Copy, MoreHorizontal, Edit, Trash2 } from 'lucide-react';
import { ArrowDownAZIcon, ArrowDownUpIcon, ArrowDownZAIcon } from '@/components/ui/sort-icons';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatToDDMMYYYY } from '../knowledge-hub/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { useTranslation } from 'react-i18next';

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
    } catch (error) {
      console.error('Failed to prefill vault secret', error);
    }
    onEdit && onEdit({ key: row.original.key, value });
  };
  const { t } = useTranslation('vaults', { keyPrefix: 'table.actionBtns' });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Actions" className="w-7 h-7 rounded px-1">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-32 p-1 space-y-1">
        <Button
          variant="outline"
          className="w-full justify-start gap-2 pb-2 text-start rounded-md border-0 bg-unset hover:bg-muted"
          onClick={handleEdit}
        >
          <Edit className="h-4 w-4" />
          {t('edit', 'Edit')}
        </Button>
        <div className="my-1 h-px bg-border" />
        <Button
          variant="outline"
          className="w-full gap-2 justify-start pb-2 text-start text-destructive rounded-md border-0 bg-unset hover:bg-muted hover:text-destructive"
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4" />
          {t('delete', 'Delete')}
        </Button>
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
  const [isCopying, setIsCopying] = useState(false);
  const isVisible = visibleRowRef.current === row.id;
  const { t } = useTranslation('vaults', { keyPrefix: 'table' });

  const fetchSecretValue = async () => {
    const key = row.original.key;
    const response = await getVaultValue(key);
    return response?.data?.data?.value ?? '';
  };

  const handleToggle = async () => {
    if (!isVisible) {
      setLoading(true);
      try {
        const value = await fetchSecretValue();
        setFetchedValue(value);
      } catch {
        toast.error('Failed to fetch value');
        setFetchedValue('');
      } finally {
        setLoading(false);
      }
    }
    toggleVisibility(row.id, () => forceUpdate({}));
  };

  const handleCopy = async () => {
    setIsCopying(true);
    try {
      const value = await fetchSecretValue();
      setFetchedValue(value);
      await navigator.clipboard.writeText(value || '');
      toast.success(`${row.original.key} ${t('toast.valueCopied', 'value copied')}`);
    } catch {
      toast.error('Failed to copy value');
    } finally {
      setIsCopying(false);
    }
  };

  return (
    <div className="flex items-center gap-2 w-full">
      {/* <Button
        onClick={handleToggle}
        disabled={loading}
        className="p-1 rounded hover:bg-muted transition-colors flex-shrink-0"
      > */}
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Eye ${row.original.key}`}
        className="w-7 h-7 rounded"
        onClick={handleToggle}
        disabled={loading}
      >
        {isVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
      </Button>
      <span className="font-mono flex-1 truncate">
        {isVisible ? (loading ? 'Loading...' : (fetchedValue ?? '')) : '********************'}
      </span>

      <Button
        variant="ghost"
        size="icon"
        aria-label={`Copy ${row.original.key}`}
        className="w-7 h-7 rounded"
        onClick={handleCopy}
        disabled={isCopying}
      >
        <Copy className="h-4 w-4" />
      </Button>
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
  const tableContainerRef = useRef(null);
  const { t } = useTranslation('vaults', { keyPrefix: 'table.thead' });

  const columns = useMemo(
    () => [
      {
        header: t('keyName', 'Key Name'),
        accessorKey: 'key',
        cell: ({ getValue }) => <span className="w-full">{getValue()}</span>,
        size: 2.5,
      },
      {
        header: t('value', 'Value'),
        accessorKey: 'value',
        cell: (props) => <ValueCell {...props} />,
        size: 3,
      },
      {
        header: t('referenceId', 'Reference Id'),
        id: 'referenceId',
        accessorKey: 'key',
        cell: ({ getValue }) => <span className="font-mono w-full">{`{{${getValue()}}}`}</span>,
        size: 2.5,
      },
      {
        header: t('secreteType', 'Secret Type'),
        accessorKey: 'type',
        cell: ({ getValue }) => (
          <div className="flex items-center gap-2 w-full">
            <span className="border border-border rounded-md px-3 py-0 bg-muted">
              {getValue() || 'API key'}
            </span>
          </div>
        ),
        size: 1.5,
      },
      {
        header: t('createdOn', 'Created On'),
        accessorKey: 'created_at',
        cell: (props) => <DateCell {...props} />,
        size: 2,
      },
      {
        header: t('action', 'Action'),
        cell: ({ row }) => (
          <ActionMenu
            row={row}
            onEdit={onEdit}
            onDelete={() => onDelete({ key: row.original.key })}
          />
        ),
        size: 0.5,
      },
    ],
    [onEdit, onDelete]
  );

  // @ts-expect-error React compiler does not support TanStack Table yet.
  const table = useReactTable({
    data: vaults,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    onRowSelectionChange: setRowSelection,
    getRowId: (row, index) => {
      return `${String(row.id)}-${index}`;
    },
    state: { rowSelection },
    defaultColumn: { minSize: 0, size: 0 },
  });

  const { rows } = table.getRowModel();
  // @ts-expect-error React compiler does not support TanStack Virtual yet.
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
    <div className="space-y-4 mb-6">
      <div
        className="rounded-xl border border-border/50 bg-transparent overflow-hidden"
        style={{ maxHeight: 'calc(100vh - 180px)', position: 'relative' }}
      >
        <div
          ref={tableContainerRef}
          className="overflow-x-auto overflow-y-auto"
          style={{ maxHeight: 'calc(100vh - 180px)' }}
        >
          <Table className="w-full min-w-[960px]">
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} style={{ display: 'flex', width: '100%' }}>
                  {headerGroup.headers.map((header) => (
                    <TableHead
                      key={header.id}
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
                        className={`group flex items-center gap-1 ${header.column.getCanSort() ? 'cursor-pointer select-none' : ''}`}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getCanSort() && (
                          <span
                            className={`${header.column.getIsSorted() ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                          >
                            {header.column.getIsSorted() === 'asc' && <ArrowDownAZIcon />}
                            {header.column.getIsSorted() === 'desc' && <ArrowDownZAIcon />}
                            {!header.column.getIsSorted() && <ArrowDownUpIcon />}
                          </span>
                        )}
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody
              style={{
                display: 'grid',
                height: `${rowVirtualizer.getTotalSize()}px`,
                position: 'relative',
              }}
            >
              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const row = rows[virtualRow.index];
                return (
                  <TableRow
                    key={row.id}
                    data-index={virtualRow.index}
                    ref={(node) => rowVirtualizer.measureElement(node)}
                    style={{
                      display: 'flex',
                      position: 'absolute',
                      transform: `translateY(${virtualRow.start}px)`,
                      width: '100%',
                    }}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell
                        key={cell.id}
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
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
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
