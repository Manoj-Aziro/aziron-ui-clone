import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { KHUB_RESOURCES } from '@/constants';
import { cn } from '@/lib/utils';
import { fetchFileStatuses, setSelectedHubs } from '@/redux/slices/kHubSlice';
import { useSuspenseQuery } from '@tanstack/react-query';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import ConfirmDialog from '../ui/ConfirmDialog';
import Text from '../ui/text';
import { deleteKnowledgeHub, ACTIVE_STATUSES } from './comp/const';
import { formatToDDMMYYYY } from './utils';
import { getVecDbOrDispatch } from './utils/resource-fetcher';
import FileStatusRows from './comp/FileStatusRows';
import HubProgressBadge from './comp/HubProgressBadge';
import KHubActions from './comp/KHubActions';
import { ArrowDownAZIcon, ArrowDownUpIcon, ArrowDownZAIcon } from '@/components/ui/sort-icons';
import { useTranslation } from 'react-i18next';

const shouldPollHubFiles = (hubId, fileStatusMap) => {
  const files = fileStatusMap[hubId];
  return !files || files.some((file) => ACTIVE_STATUSES.has(file.status));
};

export default function KHubResources() {
  const dispatch = useDispatch();
  const [sorting, setSorting] = useState([]);
  const [rowSelection, setRowSelection] = useState({});
  const [expandedHubId, setExpandedHubId] = useState(null);
  const [hubToDelete, setHubToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const { data } = useSuspenseQuery({
    queryKey: [KHUB_RESOURCES],
    queryFn: async () => await getVecDbOrDispatch(dispatch),
    staleTime: 0,
  });

  const { fileStatusMap } = useSelector((s) => s.kHub);

  // Keep a ref so the interval callback always reads the latest fileStatusMap
  // without becoming a stale closure.
  const fileStatusMapRef = useRef(fileStatusMap);
  fileStatusMapRef.current = fileStatusMap;

  // Background-poll file statuses: seed all hubs once on mount, then only
  // re-poll hubs that still have files in a non-terminal state (uploaded /
  // processing / queued_for_extraction). Completed/failed hubs are skipped.
  useEffect(() => {
    if (!data?.length) return;

    // Initial fetch for every hub so fileStatusMap is populated on first render.
    data.forEach((h) => dispatch(fetchFileStatuses(h.id)));

    const id = window.setInterval(() => {
      data.forEach((h) => {
        if (shouldPollHubFiles(h.id, fileStatusMapRef.current)) {
          dispatch(fetchFileStatuses(h.id));
        }
      });
    }, 4000);
    return () => window.clearInterval(id);
  }, [data, dispatch]);

  const handleConfirmDelete = async () => {
    if (!hubToDelete?.id) return;
    setDeleteLoading(true);
    try {
      await deleteKnowledgeHub(hubToDelete.id);
      setHubToDelete(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'table.thead' });
  const { t: tActions } = useTranslation('knowledgeHub', { keyPrefix: 'table.actionBtns' });

  const getIsOwned = (hub) => hub?.is_owned ?? false;

  const columns = [
    {
      id: 'select',
      header: ({ table }) => {
        const ownedRows = table.getRowModel().rows.filter((r) => getIsOwned(r.original));
        const allOwnedSelected = ownedRows.length > 0 && ownedRows.every((r) => r.getIsSelected());
        const someOwnedSelected = ownedRows.some((r) => r.getIsSelected());
        return (
          <Checkbox
            checked={allOwnedSelected || (someOwnedSelected ? 'indeterminate' : false)}
            onCheckedChange={(value) => ownedRows.forEach((r) => r.toggleSelected(!!value))}
            aria-label="Select all knowledge hubs"
            className="border-border"
          />
        );
      },
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          disabled={!row.original.is_owned}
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
      cell: (info) => {
        const hub = info.row.original;
        const isExpanded = expandedHubId === hub.id;
        return (
          <button
            type="button"
            className="flex items-center gap-1 text-left w-full min-w-0"
            onClick={() => setExpandedHubId(isExpanded ? null : hub.id)}
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )}
            <Text className="truncate">{info.getValue() || 'N/A'}</Text>
            {!hub.is_owned && (
              <span className="shrink-0 rounded-full border border-blue-400/60 bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium leading-none text-blue-400">
                Shared
              </span>
            )}
            <HubProgressBadge hubId={hub.id} />
          </button>
        );
      },
      header: t('name', 'knowledge Hub Name'),
      meta: { flex: 2.4 },
    },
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
    {
      accessorKey: 'created_at',
      cell: (info) => formatToDDMMYYYY(info.getValue()) || 'N/A',
      header: t('createdOn', 'Created On'),
      meta: { flex: 1.2 },
    },
    {
      id: 'action',
      cell: (info) => <KHubActions info={info} onDeleteClick={setHubToDelete} />,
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
    state: { sorting, rowSelection },
  });

  const tableContainerRef = useRef(null);
  const rows = table.getRowModel().rows;
  const selectedRows = table.getSelectedRowModel().rows;
  const selectedHubs = useMemo(
    () => selectedRows.map((row) => row.original).filter(Boolean),
    [selectedRows]
  );
  const selectionResetToken = useSelector((state) => state.kHub.selectionResetToken);

  useEffect(() => {
    setRowSelection({});
  }, [selectionResetToken]);

  useEffect(() => {
    dispatch(setSelectedHubs(selectedHubs));
  }, [dispatch, selectedHubs]);

  return (
    <>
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
              <TableBody>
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
                  rows.map((row) => {
                    const hub = row.original;
                    const isExpanded = expandedHubId === hub.id;
                    return (
                      <React.Fragment key={row.id}>
                        <TableRow key={row.id} style={{ display: 'flex', width: '100%' }}>
                          {row.getVisibleCells().map((cell) => (
                            <TableCell
                              key={cell.id}
                              className={cn(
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
                        {isExpanded && <FileStatusRows hub={hub} />}
                      </React.Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!hubToDelete}
        onClose={() => setHubToDelete(null)}
        onConfirm={handleConfirmDelete}
        title={tActions('deleteDialog.title', 'Delete knowledge hub')}
        description={
          <div className="flex flex-col items-start space-y-2">
            <p className="font-medium text-sm">
              {tActions(
                'deleteDialog.desc1',
                'Are you sure you want to delete this Knowledge Hub?'
              )}
            </p>
            <p className="font-normal text-sm">
              {tActions('deleteDialog.desc2', 'This action cannot be undone.')}
            </p>
            <p className="text-foreground">
              {tActions('deleteDialog.desc3', 'Knowledge Hub Name')}: {hubToDelete?.name || ''}
            </p>
          </div>
        }
        confirmText={tActions('deleteDialog.deleteBtn', 'Delete')}
        variant="destructive"
        loading={deleteLoading}
        icon={Trash2}
      />
    </>
  );
}
