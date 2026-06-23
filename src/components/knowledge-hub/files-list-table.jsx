import { DB_NAME, KHUB_RESOURCES, STORE_NAME } from '@/constants';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { queryClient } from '@/lib/queryUtils';
import { cn } from '@/lib/utils';
import {
  fetchKHubFiles,
  removeTableDataById,
  setTabValue,
  toggleCheckbox,
} from '@/redux/slices/kHubSlice';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  ArrowUpDown,
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { LoadingScreen } from '../LoadingScreen';
import { Button } from '../ui/button';
import { TableBody, TableCell, TableRow } from '../ui/table';
import Text from '../ui/text';
import { sortObj } from './comp/const';
import { tabsList } from './comp/tab-config';
import { convertBytesToMB, formatToDDMMYYYY, initDB } from './utils';
import { delCollnsNdInvalQry } from './utils/form-utils';
import { useTranslation } from 'react-i18next';

const FILE_STATUS = {
  completed: <CircleCheck className="text-green-500" size={18} />,
  queued_for_extraction: <LoaderCircle className="animate-spin" size={18} />,
  processing: <LoaderCircle className="animate-spin" size={18} />,
  failed: <CircleAlert className="text-destructive" size={18} />,
};

const columnHelper = createColumnHelper();

const toggleAllFileRows = (tableData, isAllFilesChecked) =>
  tableData.map((fileRow) => ({
    ...fileRow,
    isChecked: !isAllFilesChecked,
  }));

export default function FilesListTable() {
  const dispatch = useDispatch();
  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'filesList' });
  const {
    tableData,
    resource,
    fileValidationError,
    isModalOpen: mode,
    isFetchingFiles,
    fetchFilesError,
  } = useSelector((state) => state.kHub);

  const [sorting, setSorting] = useState([]);
  const [expandedRowId, setExpandedRowId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const isAllFilesChecked = useRef(false);
  const scrollContainerRef = useRef(null);
  const hasFetched = useRef(false);

  useEffect(() => {
    // Early return conditions
    if (mode === FILE_UPLOAD_MODE.ADD) return;
    if (!resource?.id) return;
    if (hasFetched.current && resource?.id) return; // Prevent duplicate fetches

    // Handle edge case: no collections and no data
    if (!resource?.collections?.length && tableData?.length === 0) {
      dispatch(setTabValue(tabsList[0].val));
      return;
    }

    // Dispatch the thunk to fetch files
    dispatch(
      fetchKHubFiles({
        resourceId: resource.id,
        mode,
      })
    );

    hasFetched.current = true;

    // Reset fetch flag when resource changes
    return () => {
      hasFetched.current = false;
    };
  }, [dispatch, resource?.id, mode]);

  const handleDelete = async (rowData) => {
    setIsDeleting(true);
    try {
      const db = await initDB(DB_NAME);
      const tx = db.transaction(STORE_NAME, 'readwrite');

      if (typeof rowData.id === 'number') {
        tx.objectStore(STORE_NAME).delete(rowData.id);
        await tx.done;
        dispatch(removeTableDataById(rowData.id));
      } else {
        dispatch(removeTableDataById(rowData.id));
        await delCollnsNdInvalQry(resource.id, [rowData.id]);
        queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES] });
      }
      setExpandedRowId(null);
    } catch (error) {
      console.error('Failed to delete file:', error);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleExpand = (rowId) => {
    // Preserve scroll position
    const currentScrollTop = scrollContainerRef.current?.scrollTop || 0;

    if (expandedRowId === rowId) {
      setExpandedRowId(null);
    } else {
      setExpandedRowId(rowId);
    }

    // Restore scroll position after state update
    window.requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = currentScrollTop;
      }
    });
  };

  const allFilesChecked = tableData.length > 0 && tableData.every((obj) => obj.isChecked);
  const handleToggleAllFiles = () => {
    const data = toggleAllFileRows(tableData, isAllFilesChecked.current);
    isAllFilesChecked.current = !isAllFilesChecked.current;
    dispatch(toggleCheckbox(data));
  };

  const columns = useMemo(() => {
    return [
      columnHelper.accessor('', {
        id: 'select',
        enableSorting: false,
        cell: (info) => <InputCell info={info} />,
        header: () => {
          return (
            <input
              type="checkbox"
              className="mx-auto cursor-pointer"
              id="file-list-header-input"
              checked={allFilesChecked}
              onChange={handleToggleAllFiles}
            />
          );
        },
      }),
      columnHelper.accessor('name', {
        cell: (info) => <NameCell info={info} />,
        header: () => <Text>{t('fileName', 'File Name')}</Text>,
        id: 'fileName',
      }),
      columnHelper.accessor('size', {
        enableSorting: false,
        cell: (info) => <SizeCell info={info} />,
        header: () => <Text>{t('fileSize', 'File Size')}</Text>,
        id: 'size',
      }),
      columnHelper.accessor('date', {
        enableSorting: false,
        header: () => <Text>{t('date', 'Date')}</Text>,
        cell: (info) => <Text>{formatToDDMMYYYY(info.getValue())}</Text>,
        id: 'date',
      }),
      columnHelper.accessor('', {
        enableSorting: false,
        header: t('action', 'Action'),
        id: 'action',
        cell: (info) => DelOrCancelCell({ info, handleToggleExpand, expandedRowId }),
      }),
    ];
  }, [dispatch, tableData, expandedRowId]);

  const table = useReactTable({
    data: tableData,
    columns,
    state: {
      sorting,
    },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  if (isFetchingFiles) {
    return <LoadingScreen className="min-h-96 bg-transparent" />;
  }

  if (fetchFilesError) {
    return (
      <div className="min-h-96 bg-transparent flex items-center justify-center">
        {t('errorLoading', 'Error loading data.')}
      </div>
    );
  }

  return (
    <div className="[container-type:size] [container-name:filelist] h-[25rem]">
      <div
        ref={scrollContainerRef}
        className="mb-2 max-w-full max-h-[20rem] md:max-h-[25rem] overflow-auto h-[100cqh] w-[100cqw]"
      >
        <table className="w-full text-center border border-border overflow-auto">
          <thead className="border sticky border-border text-center z-20 bg-background -top-1">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header, idx) => (
                  <th
                    className={cn(
                      'truncate bg-clip-padding bg-background',
                      idx === 1 && 'max-w-20'
                    )}
                    key={header.id}
                    colSpan={header.colSpan}
                  >
                    {header.isPlaceholder ? null : (
                      <div
                        className={cn(
                          header.column.getCanSort() && 'cursor-pointer select-none',
                          'py-2 flex w-full justify-center items-center gap-2'
                        )}
                        onClick={header.column.getToggleSortingHandler()}
                        onKeyDown={(event) => {
                          if (
                            header.column.getCanSort() &&
                            (event.key === 'Enter' || event.key === ' ')
                          ) {
                            event.preventDefault();
                            header.column.getToggleSortingHandler()?.(event);
                          }
                        }}
                        role={header.column.getCanSort() ? 'button' : undefined}
                        tabIndex={header.column.getCanSort() ? 0 : undefined}
                        title={
                          header.column.getCanSort()
                            ? header.column.getNextSortingOrder() === 'asc'
                              ? 'Sort ascending'
                              : header.column.getNextSortingOrder() === 'desc'
                                ? 'Sort descending'
                                : 'Clear sort'
                            : undefined
                        }
                      >
                        <span>
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </span>

                        {header.column.getCanSort() && (
                          <span>
                            {header.column.getIsSorted() ? (
                              sortObj[header.column.getIsSorted()]
                            ) : (
                              <ArrowUpDown />
                            )}
                          </span>
                        )}
                      </div>
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>

          <TableBody className="p-2">
            {table.getRowModel().rows.map((row) => (
              <React.Fragment key={row.id}>
                <TableRow className="border border-border p-4">
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      className={cn('p-2 max-w-32 truncate')}
                      title={cell.getValue()}
                      key={cell.id}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>

                {expandedRowId === row.original.id && (
                  <ExpandedContent
                    row={row}
                    handleDelete={handleDelete}
                    isDeleting={isDeleting}
                    columns={columns}
                    setExpandedRowId={setExpandedRowId}
                  />
                )}
              </React.Fragment>
            ))}
          </TableBody>
        </table>
      </div>

      {fileValidationError && (
        <Text className="text-destructive md:text-xs mt-2">{fileValidationError}</Text>
      )}
    </div>
  );
}

function ExpandedContent({ row, handleDelete, isDeleting, columns, setExpandedRowId }) {
  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'filesList' });
  const { t: tForm } = useTranslation('knowledgeHub', { keyPrefix: 'form' });
  const { t: tTable } = useTranslation('knowledgeHub', { keyPrefix: 'table' });

  return (
    <tr key={`${row.id}-expanded`} className="border-x border-b border-border">
      <td colSpan={columns.length} className="p-2 bg-muted/30">
        <div className="flex gap-3 justify-end">
          <div className="flex items-center justify-between">
            <TriangleAlert className="text-destructive mr-2" size={16} />

            <Text className="font-semibold text-sm">{t('deleteConfirm', 'Delete this file?')}</Text>
          </div>

          <div className="flex gap-2 justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExpandedRowId(null)}
              disabled={isDeleting}
            >
              {tForm('cancel', 'Cancel')}
            </Button>

            <Button
              type="button"
              variant="destructive"
              onClick={() => handleDelete(row.original)}
              disabled={isDeleting}
              className={cn('py-1 px-3 h-8', isDeleting && 'cursor-not-allowed')}
            >
              {isDeleting ? t('deleting', 'Deleting...') : tTable('actionBtns.delete', 'Delete')}
            </Button>
          </div>
        </div>
      </td>
    </tr>
  );
}

function DelOrCancelCell({ info, handleToggleExpand, expandedRowId }) {
  const isExpanded = expandedRowId === info.row.original.id;
  return (
    <button
      className="cursor-pointer"
      type="button"
      onClick={() => handleToggleExpand(info.row.original.id)}
    >
      {isExpanded ? (
        <X className="text-muted-foreground" size={18} />
      ) : (
        <Trash2 className="text-destructive" size={18} />
      )}
    </button>
  );
}

function SizeCell({ info }) {
  const size = convertBytesToMB(info.getValue());

  let mb;

  if (size) {
    mb = size;
  } else {
    mb = '-';
  }

  return <Text>{mb}</Text>;
}

function NameCell({ info }) {
  const { status } = info.row.original;
  return (
    <div data-testid="file-list-name-cell" className="text-start flex gap-2 items-center">
      <span className="flex-shrink-0">{FILE_STATUS[status]}</span>

      <Text className="break-all">{info.getValue()}</Text>
    </div>
  );
}

function InputCell({ info }) {
  const dispatch = useDispatch();
  const { tableData } = useSelector((state) => state.kHub);
  return (
    <input
      type="checkbox"
      className="mx-auto"
      checked={info.row.original.isChecked}
      onChange={() => {
        const updatedTable = tableData.map((obj) => {
          if (obj.id === info.row.original.id) {
            return { ...obj, isChecked: obj.isChecked ? false : true };
          }
          return obj;
        });

        dispatch(toggleCheckbox(updatedTable));
      }}
    />
  );
}
