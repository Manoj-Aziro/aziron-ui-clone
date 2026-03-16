/* eslint-disable react-hooks/incompatible-library */
import { useMemo, useState, memo, useRef, useEffect } from 'react';
import PropTypes from 'prop-types';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { MoreHorizontal, Eye, Users, Edit, Ban, Trash2 } from 'lucide-react';
import ConfirmDeleteApiKeyDialog from './ConfirmDeleteApiKeyDialog';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { ProviderIcon } from '@/components/icons/provider-icon';
import { ArrowDownAZIcon, ArrowDownUpIcon, ArrowDownZAIcon } from '@/components/ui/sort-icons';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

// ActionMenu for actions
function ActionMenu({ row, onView, onAssignUser, onEdit, onDisable, onDelete }) {
  const [open, setOpen] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  const handleView = () => {
    setOpen(false);
    onView?.(row.original);
  };

  const handleAssignUser = () => {
    setOpen(false);
    onAssignUser?.(row.original);
  };

  const handleEdit = () => {
    setOpen(false);
    onEdit?.(row.original);
  };

  const handleDisable = () => {
    setOpen(false);
    onDisable?.(row.original);
  };

  const handleDelete = () => {
    setOpen(false);
    setShowDeleteDialog(true);
  };

  const handleConfirmDelete = () => {
    setShowDeleteDialog(false);
    onDelete?.(row.original);
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Actions" className="w-7 h-7 rounded">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-40 p-0" style={{ zIndex: 200 }}>
          <button
            className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
            onClick={handleView}
          >
            <Eye className="h-4 w-4" />
            View
          </button>
          {onAssignUser && (
            <button
              className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
              onClick={handleAssignUser}
            >
              <Users className="h-4 w-4" />
              Assign User
            </button>
          )}
          {onEdit && (
            <button
              className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
              onClick={handleEdit}
            >
              <Edit className="h-4 w-4" />
              Edit
            </button>
          )}
          {onDisable && (
            <button
              className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
              onClick={handleDisable}
            >
              <Ban className="h-4 w-4" />
              Disable
            </button>
          )}
          <div className="my-1 h-px bg-border" />
          <button
            className="w-full text-left px-3 py-2 hover:bg-muted text-destructive rounded text-sm flex items-center gap-2"
            onClick={handleDelete}
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </PopoverContent>
      </Popover>
      <ConfirmDeleteApiKeyDialog
        open={showDeleteDialog}
        onClose={() => setShowDeleteDialog(false)}
        onConfirm={handleConfirmDelete}
        apiKeyName={row.original.key_name}
      />
    </>
  );
}

ActionMenu.propTypes = {
  row: PropTypes.object.isRequired,
  onView: PropTypes.func,
  onAssignUser: PropTypes.func,
  onEdit: PropTypes.func,
  onDisable: PropTypes.func,
  onDelete: PropTypes.func,
};

// Memoized date cell component
const DateCell = memo(function DateCell({ getValue }) {
  const date = new Date(getValue());
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
});

DateCell.propTypes = {
  getValue: PropTypes.func.isRequired,
};

// Status Badge Component
const StatusBadge = memo(function StatusBadge({ status }) {
  const isActive = status === 'Active';
  return (
    <Badge variant={isActive ? 'success' : 'inactive'} className="rounded-xl">
      {status}
    </Badge>
  );
});

StatusBadge.propTypes = {
  status: PropTypes.string.isRequired,
};

function ApiKeysTable({
  apiKeys = [],
  loading = false,
  onView,
  onAssignUser,
  onEdit,
  onDisable,
  onDelete,
  onSelectionChange,
  selectionResetKey = 0,
}) {
  const [rowSelection, setRowSelection] = useState({});
  const tableContainerRef = useRef(null);

  // Local dummy data used for development/testing when no `apiKeys` are provided.
  const dummyData = useMemo(() => {
    const now = new Date();
    return [
      {
        id: 'local-1',
        key_name: 'Default key',
        masked_api_key: 'sk-••••••••••••1',
        provider: 'openai',
        created_at: new Date(now.getTime() - 1000 * 60 * 60 * 24 * 30).toISOString(),
        updated_at: new Date(now.getTime() - 1000 * 60 * 60 * 24 * 1).toISOString(),
      },
      {
        id: 'local-2',
        key_name: 'Integration key',
        masked_api_key: 'sk-••••••••••••2',
        provider: 'anthropic',
        created_at: new Date(now.getTime() - 1000 * 60 * 60 * 24 * 60).toISOString(),
        updated_at: new Date(now.getTime() - 1000 * 60 * 60 * 24 * 10).toISOString(),
      },
      {
        id: 'local-3',
        key_name: 'Staging key',
        masked_api_key: 'sk-••••••••••••3',
        provider: 'openai',
        created_at: new Date(now.getTime() - 1000 * 60 * 60 * 24 * 7).toISOString(),
        updated_at: new Date(now.getTime() - 1000 * 60 * 60 * 24 * 2).toISOString(),
      },
    ];
  }, []);

  const tableData = apiKeys && apiKeys.length > 0 ? apiKeys : dummyData;

  const columns = useMemo(
    () => [
      {
        id: 'select',
        header: ({ table }) => (
          <Checkbox
            checked={table.getIsAllPageRowsSelected()}
            onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
            aria-label="Select all"
            className="border-border"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label="Select row"
            className="border-border"
          />
        ),
        enableSorting: false,
        size: 0.5,
        minSize: 5,
      },
      {
        header: 'Key Name',
        accessorKey: 'key_name',
        enableSorting: true,
        size: 4,
        minSize: 150,
        cell: ({ row }) => (
          <div className="space-y-1 flex items-center gap-2">
            <ProviderIcon provider={row.original.provider} className="h-6 w-6 inline-block" />
            <div>
              <div>{row.original.key_name}</div>
              <div className="text-xs text-muted-foreground font-mono">
                {row.original.masked_api_key || '••••••••••••••••'}
              </div>
            </div>
          </div>
        ),
      },
      {
        header: 'Created On',
        accessorKey: 'created_at',
        enableSorting: true,
        sortingFn: 'datetime',
        cell: (props) => <DateCell {...props} />,
        size: 2,
        minSize: 120,
      },
      {
        header: 'Updated On',
        accessorKey: 'updated_at',
        enableSorting: true,
        sortingFn: 'datetime',
        cell: (props) => <DateCell {...props} />,
        size: 2,
        minSize: 120,
      },
      {
        header: 'Action',
        cell: ({ row }) => (
          <ActionMenu
            row={row}
            onView={onView}
            onAssignUser={onAssignUser}
            onEdit={onEdit}
            onDisable={onDisable}
            onDelete={onDelete}
          />
        ),
        size: 0.5,
        minSize: 80,
      },
    ],
    [onView, onAssignUser, onEdit, onDisable, onDelete]
  );

  // @ts-expect-error React compiler does not support TanStack Table yet.
  const table = useReactTable({
    data: tableData,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    onRowSelectionChange: setRowSelection,
    defaultColumn: {
      minSize: 0,
      size: 0,
    },
    state: {
      rowSelection,
    },
  });
  const { rows } = table.getRowModel();

  useEffect(() => {
    if (!onSelectionChange) return;
    const selectedRows = rows.filter((row) => rowSelection[row.id]).map((row) => row.original);
    onSelectionChange(selectedRows);
  }, [rowSelection, rows, onSelectionChange]);

  useEffect(() => {
    if (selectionResetKey === 0) return;
    setRowSelection({});
  }, [selectionResetKey]);

  // @ts-expect-error React compiler does not support TanStack Virtual yet.
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => 53,
    measureElement:
      typeof window !== 'undefined' && navigator.userAgent.indexOf('Firefox') === -1
        ? (element) => element?.getBoundingClientRect().height
        : undefined,
    overscan: 5,
  });

  // Show empty state only when there is truly no data,
  // not when falling back to local dummy rows.
  if (!loading && tableData.length === 0) {
    return (
      <div
        className="rounded-xl border border-border bg-transparent"
        style={{
          minHeight: 'calc(100vh - 280px)',
        }}
      >
        <div className="flex flex-col items-center justify-center py-12">
          <div className="text-muted-foreground text-sm">No API keys found</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        ref={tableContainerRef}
        className="rounded-xl border border-border bg-transparent"
        style={{
          minHeight: 'calc(100vh - 260px)',
          position: 'relative',
          overflowY: 'auto',
          overflowX: 'auto',
        }}
      >
        <Table style={{ display: 'grid', width: '100%' }}>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} style={{ display: 'flex', width: '100%' }}>
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead
                      key={header.id}
                      style={{
                        display: 'flex',
                        flex: `${header.getSize()} 1 0`,
                        minWidth: `${header.column.columnDef.minSize}px`,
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
                  );
                })}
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
                  className="py-0"
                  data-index={virtualRow.index}
                  ref={(node) => rowVirtualizer.measureElement(node)}
                  key={row.id}
                  style={{
                    display: 'flex',
                    position: 'absolute',
                    transform: `translateY(${virtualRow.start}px)`,
                    width: '100%',
                  }}
                >
                  {row.getVisibleCells().map((cell) => {
                    return (
                      <TableCell
                        key={cell.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          flex: `${cell.column.getSize()} 1 0`,
                          minWidth: `${cell.column.columnDef.minSize}px`,
                        }}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

ApiKeysTable.propTypes = {
  apiKeys: PropTypes.array,
  loading: PropTypes.bool,
  onView: PropTypes.func,
  onAssignUser: PropTypes.func,
  onEdit: PropTypes.func,
  onDisable: PropTypes.func,
  onDelete: PropTypes.func,
  onSelectionChange: PropTypes.func,
  selectionResetKey: PropTypes.number,
};

export default ApiKeysTable;
