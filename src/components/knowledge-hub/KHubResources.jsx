import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { KHUB_RESOURCES } from '@/constants';
import { cn } from '@/lib/utils';
import {
  setResourcesData,
  toggleInitialPage,
  setSelectedHubs,
  fetchFileStatuses,
  setViewerFile,
} from '@/redux/slices/kHubSlice';
import { getVectorDatabases } from '@/services/apiService';
import { useSuspenseQuery } from '@tanstack/react-query';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { ChevronDown, ChevronRight, Edit, ExternalLink, File, Loader2, MoreHorizontal, Trash2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import ConfirmDialog from '../ui/ConfirmDialog';
import Text from '../ui/text';
import { deleteKnowledgeHub, handleViewOrEdit } from './comp/const';
import { convertBytesToMB, formatToDDMMYYYY } from './utils';
import { ArrowDownAZIcon, ArrowDownUpIcon, ArrowDownZAIcon } from '@/components/ui/sort-icons';
import { useTranslation } from 'react-i18next';

const FILE_STATUS_LABELS = {
  pending: { label: 'Pending', cls: 'bg-slate-100 text-slate-500' },
  uploaded: { label: 'Uploaded', cls: 'bg-gray-100 text-gray-600' },
  queued_for_extraction: { label: 'Queued', cls: 'bg-blue-100 text-blue-600' },
  processing: { label: 'Processing', cls: 'bg-yellow-100 text-yellow-700 animate-pulse' },
  completed: { label: 'Ready', cls: 'bg-green-100 text-green-700' },
  failed: { label: 'Failed', cls: 'bg-red-100 text-red-700' },
  partial: { label: 'Partial', cls: 'bg-orange-100 text-orange-700' },
};

function StatusBadge({ status }) {
  const { label, cls } = FILE_STATUS_LABELS[status] || FILE_STATUS_LABELS.uploaded;
  return (
    <span className={cn('px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap', cls)}>
      {label}
    </span>
  );
}

StatusBadge.propTypes = { status: PropTypes.string };

async function getVecDbOrDispatch(dispatch) {
  const {
    data: { data },
  } = await getVectorDatabases();
  dispatch(toggleInitialPage(data.length === 0));
  dispatch(setResourcesData(data));
  return data;
}

function FileStatusRows({ hub }) {
  const dispatch = useDispatch();
  const { fileStatusMap, isFetchingFileStatuses } = useSelector((s) => s.kHub);
  const files = fileStatusMap[hub.id] || [];

  const hasActiveFiles = files.some(
    (f) => f.status === 'pending' || f.status === 'uploaded' ||
           f.status === 'processing' || f.status === 'queued_for_extraction'
  );

  const loadFiles = useCallback(() => {
    dispatch(fetchFileStatuses(hub.id));
  }, [dispatch, hub.id]);

  // Initial load
  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  // Poll every 3s while any file is still processing
  useEffect(() => {
    if (!hasActiveFiles) return;
    const id = setInterval(loadFiles, 3000);
    return () => clearInterval(id);
  }, [hasActiveFiles, loadFiles]);

  if (isFetchingFileStatuses && files.length === 0) {
    return (
      <TableRow style={{ display: 'flex', width: '100%' }}>
        <TableCell style={{ flex: 1 }} className="py-2 pl-10 text-xs text-muted-foreground">
          Loading files…
        </TableCell>
      </TableRow>
    );
  }

  if (files.length === 0) {
    return (
      <TableRow style={{ display: 'flex', width: '100%' }}>
        <TableCell style={{ flex: 1 }} className="py-2 pl-10 text-xs text-muted-foreground">
          No files ingested yet.
        </TableCell>
      </TableRow>
    );
  }

  return files.map((file) => (
    <TableRow
      key={file.id}
      className="cursor-pointer hover:bg-muted/30 transition-colors"
      style={{ display: 'flex', width: '100%' }}
      onClick={() => dispatch(setViewerFile({ ...file, vector_db_id: hub.id }))}
    >
      {/* indent */}
      <TableCell style={{ flex: '0 0 40px' }} />
      <TableCell style={{ flex: 2.4, display: 'flex', alignItems: 'center', gap: 6 }}>
        <File className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="text-xs truncate max-w-[200px]">{file.file_name || 'Untitled'}</span>
      </TableCell>
      <TableCell style={{ flex: 1.2, display: 'flex', alignItems: 'center' }}>
        <StatusBadge status={file.status} />
      </TableCell>
      <TableCell style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
        <span className="text-xs text-muted-foreground">
          {convertBytesToMB(file.file_size) || '—'}
        </span>
      </TableCell>
      <TableCell style={{ flex: 1.2, display: 'flex', alignItems: 'center' }}>
        <span className="text-xs text-muted-foreground">
          {file.processed_chunks != null && file.total_chunks != null
            ? `${file.processed_chunks}/${file.total_chunks} chunks`
            : '—'}
        </span>
      </TableCell>
      <TableCell style={{ flex: 0.8, display: 'flex', alignItems: 'center' }}>
        <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
      </TableCell>
    </TableRow>
  ));
}

FileStatusRows.propTypes = { hub: PropTypes.object.isRequired };

function HubProgressBadge({ hubId }) {
  const files = useSelector((s) => s.kHub.fileStatusMap[hubId] || []);
  if (files.length === 0) return null;

  const total = files.length;
  const done = files.filter((f) => f.status === 'completed' || f.status === 'failed').length;
  const hasActive = files.some(
    (f) => f.status === 'processing' || f.status === 'queued_for_extraction'
  );
  const hasFailed = files.some((f) => f.status === 'failed');

  if (!hasActive && done === total && !hasFailed) return null;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ml-1.5 shrink-0',
        hasActive
          ? 'bg-yellow-100 text-yellow-700'
          : hasFailed
          ? 'bg-red-100 text-red-700'
          : 'bg-green-100 text-green-700'
      )}
    >
      {hasActive && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
      {done}/{total}
    </span>
  );
}
HubProgressBadge.propTypes = { hubId: PropTypes.string.isRequired };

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

  const ACTIVE_STATUSES = new Set(['pending', 'uploaded', 'processing', 'queued_for_extraction']);

  // Background-poll file statuses: seed all hubs once on mount, then only
  // re-poll hubs that still have files in a non-terminal state (uploaded /
  // processing / queued_for_extraction). Completed/failed hubs are skipped.
  useEffect(() => {
    if (!data?.length) return;

    // Initial fetch for every hub so fileStatusMap is populated on first render.
    data.forEach((h) => dispatch(fetchFileStatuses(h.id)));

    const id = setInterval(() => {
      data.forEach((h) => {
        const files = fileStatusMapRef.current[h.id];
        // Re-poll if not yet fetched (undefined) or has at least one active file.
        if (!files || files.some((f) => ACTIVE_STATUSES.has(f.status))) {
          dispatch(fetchFileStatuses(h.id));
        }
      });
    }, 4000);
    return () => clearInterval(id);
  }, [data, dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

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
                        <TableRow
                          key={row.id}
                          style={{ display: 'flex', width: '100%' }}
                        >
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
              {tActions('deleteDialog.desc1', 'Are you sure you want to delete this Knowledge Hub?')}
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

function KHubActions({ info, onDeleteClick }) {
  const dispatch = useDispatch();
  const [menuOpen, setMenuOpen] = useState(false);
  const resource = info.row.original;

  const handleEdit = () => {
    handleViewOrEdit(info, dispatch, 'edit');
    setMenuOpen(false);
  };

  const handleDelete = () => {
    setMenuOpen(false);
    onDeleteClick(resource);
  };

  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'table.actionBtns' });

  return (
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
  );
}

KHubActions.propTypes = {
  info: PropTypes.object.isRequired,
  onDeleteClick: PropTypes.func.isRequired,
};
