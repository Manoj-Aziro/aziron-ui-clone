import { useMemo, useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { KHUB_RESOURCES } from '@/constants';
import { cn } from '@/lib/utils';
import { setResourcesData, toggleInitialPage } from '@/redux/slices/kHubSlice';
import { getVectorDatabases } from '@/services/apiService';
import { useSuspenseQuery } from '@tanstack/react-query';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { MoreHorizontal, Trash2, Edit } from 'lucide-react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import ConfirmDialog from '../ui/ConfirmDialog';
import Text from '../ui/text';
import { deleteKnowledgeHub, handleViewOrEdit } from './comp/const';
import { formatToDDMMYYYY } from './utils';
import { setSelectedHubs } from '@/redux/slices/kHubSlice';
import { ArrowDownAZIcon, ArrowDownUpIcon, ArrowDownZAIcon } from '@/components/ui/sort-icons';
import { useTranslation } from 'react-i18next';

async function getVecDbOrDispatch(dispatch) {
  const {
    data: { data },
  } = await getVectorDatabases();

  dispatch(toggleInitialPage(data.length === 0));
  dispatch(setResourcesData(data));

  return data;
}

export default function KHubResources() {
  const dispatch = useDispatch();

  const [sorting, setSorting] = useState([]);
  const [rowSelection, setRowSelection] = useState({});
  const { data } = useSuspenseQuery({
    queryKey: [KHUB_RESOURCES],
    queryFn: async () => await getVecDbOrDispatch(dispatch),
    staleTime: 0,
  });
  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'table.thead' });
  const columns = [
    {
      id: 'select',
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Select all knowledge hubs"
          className="border-border"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label="Select knowledge hub"
          className="border-border"
        />
      ),
      enableSorting: false,
      enableHiding: false,
      meta: { flex: 0.5, align: 'center' },
    },
    {
      accessorKey: 'name',
      cell: (info) => <Text>{info.getValue() || 'N/A'}</Text>,
      header: t('name', 'knowledge Hub Name'),
      meta: { flex: 2.4 },
    },
    // {
    //   accessorKey: 'size',
    //   id: 'size',
    //   cell: (info) => info.getValue() || 'N/A',
    //   header: 'Size',
    // },
    {
      accessorKey: 'provider',
      cell: (info) => info.getValue() || 'N/A',
      header: t('provider', 'Provider'),
      meta: { flex: 1.2 },
    },
    {
      accessorKey: 'collections',
      cell: (info) => info.getValue()?.length || 0,
      header: t('noOfCollections', 'No of Collections'),
      meta: { flex: 1 },
    },
    // {
    //   accessorKey: 'totFiles',
    //   cell: (info) => info.getValue() || 'N/A',
    //   header: 'No of Files',
    // },
    {
      accessorKey: 'created_at',
      cell: (info) => formatToDDMMYYYY(info.getValue()) || 'N/A',
      header: t('createdOn', 'Created On'),
      meta: { flex: 1.2 },
    },
    {
      cell: (info) => <KHubActions info={info} />,
      header: t('action', 'Action'),
      enableSorting: false,
      meta: { flex: 0.8 },
    },
  ];
  const table = useReactTable({
    data: data || [],
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    state: {
      sorting,
      rowSelection,
    },
  });

  const tableContainerRef = useRef(null);
  const rows = table.getRowModel().rows;
  const selectedRows = table.getSelectedRowModel().rows;
  const selectedHubs = useMemo(
    () => selectedRows.map((row) => row.original).filter(Boolean),
    [selectedRows]
  );
  const selectionResetToken = useSelector((state) => state.kHub.selectionResetToken);
  // @ts-expect-error React compiler does not support TanStack Virtual yet.
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => 56,
    overscan: 8,
  });

  useEffect(() => {
    setRowSelection({});
  }, [selectionResetToken]);

  useEffect(() => {
    dispatch(setSelectedHubs(selectedHubs));
  }, [dispatch, selectedHubs]);

  return (
    <div
      data-testid="khub-resources-table"
      className="px-4 sm:px-8 flex flex-col gap-4 mt-6 mb-6 w-full max-w-[1920px] mx-auto"
    >
      <div
        className="rounded-xl border border-border/50 bg-transparent shadow-sm overflow-hidden"
        style={{ maxHeight: 'calc(100vh - 180px)' }}
      >
        <div
          ref={tableContainerRef}
          className="overflow-x-auto overflow-y-auto"
          style={{ maxHeight: 'calc(100vh - 180px)' }}
        >
          <Table className="w-full min-w-[900px]">
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} style={{ display: 'flex', width: '100%' }}>
                  {headerGroup.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        flex: header.column.columnDef?.meta?.flex ?? 1,
                      }}
                      onClick={
                        header.column.getCanSort()
                          ? header.column.getToggleSortingHandler()
                          : undefined
                      }
                    >
                      {header.isPlaceholder ? null : (
                        <div
                          className={cn(
                            'group flex items-center gap-2',
                            header.column.getCanSort() && 'cursor-pointer select-none'
                          )}
                        >
                          <span>
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </span>
                          {header.column.getCanSort() && (
                            <span
                              className={cn(
                                'inline-flex h-4 w-4 items-center justify-center transition-opacity duration-150',
                                header.column.getIsSorted()
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover:opacity-100'
                              )}
                            >
                              {header.column.getIsSorted() === 'asc' && (
                                <ArrowDownAZIcon className="h-4 w-4" />
                              )}
                              {header.column.getIsSorted() === 'desc' && (
                                <ArrowDownZAIcon className="h-4 w-4" />
                              )}
                              {!header.column.getIsSorted() && (
                                <ArrowDownUpIcon className="h-4 w-4" />
                              )}
                            </span>
                          )}
                        </div>
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody
              style={
                rows.length
                  ? {
                      display: 'grid',
                      height: `${rowVirtualizer.getTotalSize()}px`,
                      position: 'relative',
                    }
                  : undefined
              }
            >
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    data-testid="khub-table-empty-state"
                    colSpan={columns.length}
                    className="h-32 text-center text-muted-foreground"
                  >
                    No knowledge hubs yet.
                  </TableCell>
                </TableRow>
              ) : (
                rowVirtualizer.getVirtualItems().map((virtualRow) => {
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
                          className={cn(
                            '',
                            cell.column.columnDef?.meta?.align === 'center' && 'justify-center'
                          )}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            flex: cell.column.columnDef?.meta?.flex ?? 1,
                          }}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}

function KHubActions({ info }) {
  const dispatch = useDispatch();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const resource = info.row.original;
  const hubName = resource?.name || 'this knowledge hub';

  const handleConfirmDelete = async () => {
    if (!resource?.id) return;
    setDeleteLoading(true);
    try {
      await deleteKnowledgeHub(resource.id);
      setConfirmOpen(false);
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleEdit = () => {
    handleViewOrEdit(info, dispatch, 'edit');
    setMenuOpen(false);
  };

  const handleDelete = () => {
    setMenuOpen(false);
    setConfirmOpen(true);
  };

  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'table.actionBtns' });

  return (
    <>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Actions" className="w-7 h-7 rounded">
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
            onClick={handleDelete}
          >
            <Trash2 className="h-4 w-4" />
            {t('delete', 'Delete')}
          </Button>
        </PopoverContent>
      </Popover>

      <ConfirmDialog
        open={confirmOpen}
        onClose={setConfirmOpen}
        onConfirm={handleConfirmDelete}
        title={t('deleteDialog.title', 'Delete knowledge hub')}
        description={
          <div className="flex flex-col items-start space-y-2">
            <p className="font-medium text-sm">
              {t('deleteDialog.desc1', 'Are you sure you want to delete this Knowledge Hub?')}
            </p>
            <p className="font-normal text-sm">
              {t('deleteDialog.desc2', 'This action cannot be undone.')}
            </p>
            <p className="text-foreground">
              {t('deleteDialog.desc3', 'Knowledge Hub Name')}: {hubName}
            </p>
          </div>
        }
        confirmText={t('deleteDialog.deleteBtn', 'Delete')}
        variant="destructive"
        loading={deleteLoading}
        icon={Trash2}
      />
    </>
  );
}

KHubActions.propTypes = {
  info: PropTypes.object.isRequired,
};
