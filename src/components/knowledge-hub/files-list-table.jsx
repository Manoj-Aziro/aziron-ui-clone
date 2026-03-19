/* eslint-disable react-hooks/incompatible-library */
import tickMark from '@/assets/svg/tick-mark.svg';
import { DB_NAME, K_HUB_ACTIONS_FILES, KHUB_RESOURCES, STORE_NAME } from '@/constants';
import apiClient from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { queryClient } from '@/lib/queryUtils';
import { addFilesFromFolders, removeTableDataById, toggleCheckbox } from '@/redux/slices/kHubSlice';
import { useQuery } from '@tanstack/react-query';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { LoadingScreen } from '../LoadingScreen';
import Text from '../ui/text';
import { convertBytesToMB, formatToDDMMYYYY, initDB } from './utils';
import { getMode } from './utils/edit-modal';
import { delCollnsNdInvalQry } from './utils/form-utils';
import { TableBody, TableCell, TableRow } from '../ui/table';

const columnHelper = createColumnHelper();

export default function FilesListTable() {
  // Disabling memoization as tanstack table has some issues with it
  'use no memo';

  const dispatch = useDispatch();
  const { tableData, resource, fileValidationError } = useSelector((state) => state.kHub);

  const [sorting, setSorting] = useState([]);
  const isAllFilesChecked = useRef(false);

  const { isLoading, isError } = useQuery({
    queryKey: [K_HUB_ACTIONS_FILES],
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      const mode = getMode();

      const id = resource?.id;

      if (mode === 'add') return null;

      if (tableData.length > 0) return null;

      try {
        const { data } = await apiClient.get(`/api/v1/vectordb/${id}/collections`);

        const formattedData = data.data.collections.map((e) => ({
          name: e?.name || 'N/A',
          size: e?.metadata?.file_size || null,
          date: formatToDDMMYYYY(e?.created_at) || 'N/A',
          id: e?.id,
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
  });

  const columns = useMemo(() => {
    return [
      columnHelper.accessor('', {
        id: 'select',
        enableSorting: false,
        cell: (info) => {
          const mode = getMode();

          if (mode === 'view') {
            return null;
          }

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
          const mode = getMode();

          if (mode === 'view') {
            return null;
          }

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
        cell: (info) => (
          <div className="text-start flex gap-2 truncate">
            <span>
              <img
                className="inline min-w-[18px] min-h-[18px]"
                src={tickMark}
                alt="Tick mark icon"
                width={18}
                height={18}
              />
            </span>

            <Text className="truncate">{info.getValue()}</Text>
          </div>
        ),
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
        header: 'Action',
        id: 'action',
        cell: (info) => {
          const mode = getMode();

          if (mode === 'view') {
            return null;
          }

          return (
            <button
              className="cursor-pointer"
              onClick={async () => {
                const db = await initDB(DB_NAME);
                const tx = db.transaction(STORE_NAME, 'readwrite');

                if (typeof info.row.original.id === 'number') {
                  tx.objectStore(STORE_NAME).delete(info.row.original.id);
                  await tx.done;
                  return dispatch(removeTableDataById(info.row.original.id));
                }

                dispatch(removeTableDataById(info.row.original.id));

                await delCollnsNdInvalQry(resource.id, [info.row.original.id]);

                queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES] });
              }}
            >
              <Trash2 className="text-destructive" size={18} />
            </button>
          );
        },
      }),
    ];
  }, [dispatch, tableData, resource]);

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
    return <LoadingScreen className="min-h-[calc(100vh-40vh)] bg-transparent" />;
  }

  if (isError) {
    return <div>Error loading data.</div>;
  }

  return (
    <div className="space-y-6 px-6 py-2">
      <div
        className="rounded-xl border border-border/50 bg-transparent"
        style={{ maxHeight: 'calc(100vh - 42vh)', position: 'relative', overflow: 'hidden' }}
      >
        <div style={{ maxHeight: 'calc(100vh - 42vh)', overflowY: 'auto', overflowX: 'auto' }}>
          <table className="w-full border border-border">
            <thead className="border sticky -top-1 border-border z-10 bg-background">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header, idx) => {
                    return (
                      <th
                        className={cn(
                          'truncate bg-clip-padding bg-background px-2',
                          idx === 1 && 'max-w-20'
                        )}
                        key={header.id}
                        colSpan={header.colSpan}
                      >
                        {header.isPlaceholder ? null : (
                          <div
                            className={cn(
                              header.column.getCanSort() && 'cursor-pointer select-none',
                              'py-2 flex w-full items-center gap-2'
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
                            {/* {header.column.getCanSort() && (
                            <span>
                              {header.column.getIsSorted() ? (
                                sortObj[header.column.getIsSorted()]
                              ) : (
                                <ArrowUpDown />
                              )}
                            </span>
                          )} */}
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>

            <TableBody className="p-2">
              {table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className="border border-border p-4">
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
              ))}
            </TableBody>
          </table>
        </div>
        {/* <div className="h-4" /> */}
      </div>
      {fileValidationError && (
        <Text className="text-destructive md:text-xs mt-2">{fileValidationError}</Text>
      )}
    </div>
  );
}
