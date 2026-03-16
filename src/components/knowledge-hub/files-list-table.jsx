import { DB_NAME, K_HUB_ACTIONS_FILES, KHUB_RESOURCES, STORE_NAME } from '@/constants';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import apiClient from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { queryClient } from '@/main';
import {
  addFilesFromFolders,
  removeTableDataById,
  setTabValue,
  toggleCheckbox,
} from '@/redux/slices/kHubSlice';
import { useQuery } from '@tanstack/react-query';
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
import { useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { LoadingScreen } from '../LoadingScreen';
import { Button } from '../ui/button';
import Text from '../ui/text';
import { sortObj } from './comp/const';
import { convertBytesToMB, formatToDDMMYYYY, initDB } from './utils';
import { delCollnsNdInvalQry } from './utils/form-utils';
import { tabsList } from './comp/tabs-list';

const FILE_STATUS = {
  completed: <CircleCheck className="text-green-500" size={18} />,
  queued_for_extraction: <LoaderCircle className="animate-spin" size={18} />,
  processing: <LoaderCircle className="animate-spin" size={18} />,
  failed: <CircleAlert className="text-destructive" size={18} />,
};

const columnHelper = createColumnHelper();

export default function FilesListTable() {
  const dispatch = useDispatch();
  const {
    tableData,
    resource,
    fileValidationError,
    isModalOpen: mode,
  } = useSelector((state) => state.kHub);

  const [sorting, setSorting] = useState([]);
  const [expandedRowId, setExpandedRowId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const isAllFilesChecked = useRef(false);
  const scrollContainerRef = useRef(null);

  const { isLoading, isError } = useQuery({
    queryKey: [K_HUB_ACTIONS_FILES],
    staleTime: 0,
    queryFn: async () => {
      if (!resource.collections && tableData.length === 0) {
        dispatch(setTabValue(tabsList[0].val));
        return null;
      }

      const id = resource?.id;

      if (mode === FILE_UPLOAD_MODE.ADD) return null;

      try {
        const { data } = await apiClient.get(`/api/v1/vectordb/${id}/collections`);

        const formattedData = data.data.collections.map((e) => ({
          name: e?.name || 'N/A',
          size: e?.metadata?.file_size || null,
          date: formatToDDMMYYYY(e?.created_at) || 'N/A',
          id: e?.id,
          status: e?.files?.[0]?.status,
        }));

        const db = await initDB(DB_NAME);
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const dataFromStore = await tx.objectStore(STORE_NAME).getAll();
        await tx.done;

        const serializedData = dataFromStore.map((e) => ({
          name: e?.name || 'N/A',
          size: e?.size || null,
          date: formatToDDMMYYYY(e?.date) || 'N/A',
          id: e?.id,
        }));

        dispatch(addFilesFromFolders([...formattedData, ...serializedData]));
        return formattedData;
      } catch {
        return null;
      }
    },
    enabled: mode !== FILE_UPLOAD_MODE.ADD,
  });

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

  const columns = useMemo(() => {
    return [
      columnHelper.accessor('', {
        id: 'select',
        enableSorting: false,
        cell: (info) => {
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
        },
        header: () => {
          return (
            <input
              type="checkbox"
              className="mx-auto"
              id="file-list-header-input"
              checked={tableData.every((obj) => obj.isChecked)}
              onChange={() => {
                const data = tableData.map((obj) => ({
                  ...obj,
                  isChecked: !isAllFilesChecked.current,
                }));

                isAllFilesChecked.current = !isAllFilesChecked.current;

                dispatch(toggleCheckbox(data));
              }}
            />
          );
        },
      }),
      columnHelper.accessor('name', {
        cell: (info) => {
          const { status } = info.row.original;
          return (
            <div className="text-start flex gap-2 items-center">
              <span className="flex-shrink-0">{FILE_STATUS[status]}</span>

              <Text className="break-all">{info.getValue()}</Text>
            </div>
          );
        },
        header: () => <Text>File Name</Text>,
        id: 'fileName',
      }),
      columnHelper.accessor('size', {
        enableSorting: false,
        cell: (info) => {
          const size = convertBytesToMB(info.getValue());

          let mb;

          if (size) {
            mb = size;
          } else {
            mb = '-';
          }

          return <Text>{mb}</Text>;
        },
        header: () => <Text>File Size</Text>,
        id: 'size',
      }),
      columnHelper.accessor('date', {
        enableSorting: false,
        header: () => <Text>Date</Text>,
        cell: (info) => <Text>{formatToDDMMYYYY(info.getValue())}</Text>,
        id: 'date',
      }),
      columnHelper.accessor('', {
        enableSorting: false,
        header: '',
        id: 'action',
        cell: (info) => {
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
        },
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

  if (isLoading) {
    return <LoadingScreen className="min-h-96 bg-transparent" />;
  }

  if (isError) {
    return (
      <div className="min-h-96 bg-transparent flex items-center justify-center">
        Error loading data.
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
          <thead className="border sticky -top-3 border-border text-center z-20 bg-background">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header, idx) => {
                  return (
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
                  );
                })}
              </tr>
            ))}
          </thead>

          <tbody className="p-2">
            {table.getRowModel().rows.map((row) => (
              <>
                <tr key={row.id} className="border border-border p-4">
                  {row.getVisibleCells().map((cell) => (
                    <td
                      className={cn('p-2 max-w-32 break-words')}
                      title={cell.getValue()}
                      key={cell.id}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>

                {/* Expanded Row */}
                {expandedRowId === row.original.id && (
                  <tr key={`${row.id}-expanded`} className="border-x border-b border-border">
                    <td colSpan={columns.length} className="p-2 bg-muted/30">
                      <div className="flex gap-3 justify-end">
                        <div className="flex items-center justify-between">
                          <TriangleAlert className="text-destructive mr-2" size={16} />

                          <Text className="font-semibold text-sm">Delete this file?</Text>
                        </div>

                        <div className="flex gap-2 justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setExpandedRowId(null)}
                            disabled={isDeleting}
                          >
                            Cancel
                          </Button>

                          <Button
                            type="button"
                            variant="destructive"
                            // size="sm"
                            onClick={() => handleDelete(row.original)}
                            disabled={isDeleting}
                            className={cn('py-1 px-3 h-8', isDeleting && 'cursor-not-allowed')}
                          >
                            {isDeleting ? 'Deleting...' : 'Delete'}
                          </Button>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </>
            ))}
          </tbody>
        </table>
        <div className="h-4" />
      </div>
      {fileValidationError && (
        <Text className="text-destructive md:text-xs mt-2">{fileValidationError}</Text>
      )}
    </div>
  );
}
