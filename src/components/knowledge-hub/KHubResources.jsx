import { useState } from 'react';

import { Button } from '@/components/ui/button';
import Flex from '@/components/ui/flex';
import { DATA_EDIT, KHUB_RESOURCES, VIEW_KHUB } from '@/constants';
import apiClient from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { queryClient } from '@/main';
import {
  setResource,
  setResourcesData,
  setTabValue,
  toggleInitialPage,
} from '@/redux/slices/kHubSlice';
import { getVectorDatabases } from '@/services/apiService';
import { logIfNotProd } from '@/utils';
import { PopoverClose } from '@radix-ui/react-popover';
import { useSuspenseQuery } from '@tanstack/react-query';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { ArrowUpDown, Command, Delete, MoreHorizontal } from 'lucide-react';
import PropTypes from 'prop-types';
import { useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import Text from '../ui/text';
import { sortObj, tabsList } from './comp/const';
import { formatToDDMMYYYY } from './utils';

function handleViewOrEdit(info, dispatch, mode) {
  const btn = document.getElementById(VIEW_KHUB);

  btn.attributes[DATA_EDIT].value = mode;

  dispatch(setResource(info.row.original));
  dispatch(setTabValue(tabsList[1].val));

  btn.click();
}

async function getVecDbOrDispatch(dispatch) {
  const {
    data: { data },
  } = await getVectorDatabases();

  dispatch(toggleInitialPage(data.length === 0));
  dispatch(setResourcesData(data));

  return data;
}

async function handleDel(id) {
  try {
    await apiClient.delete(`/api/v1/vectordb/${id}`);

    toast.success('Knowledge hub deleted successfully.');

    queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });
  } catch (err) {
    const msg = 'Failed to delete the knowledge hub';
    logIfNotProd(msg, err.message);
  }
}

export default function KHubResources() {
  const dispatch = useDispatch();

  const [sorting, setSorting] = useState([]);
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: 10,
  });

  const { data } = useSuspenseQuery({
    queryKey: [KHUB_RESOURCES],
    queryFn: async () => await getVecDbOrDispatch(dispatch),
    staleTime: 0,
  });

  const table = useReactTable({
    data: data || [],
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    state: {
      sorting,
      pagination,
    },
  });

  return (
    <div className="px-2 max-w-full flex flex-col gap-4 overflow-auto">
      <div className="overflow-auto lg:min-h-[480px] border rounded-lg">
        <table
          id="k-h-table"
          className="w-full border-separate rounded-lg border-spacing-0 overflow-auto"
        >
          <thead className="text-center">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-gray-700">
                {headerGroup.headers.map((header, idx) => {
                  return (
                    <th
                      key={header.id}
                      colSpan={header.colSpan}
                      className={cn('border-b', idx === 0 && 'w-[40%]')}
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
              <tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <td className="p-2 text-center border-b" key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <KHubFooter table={table} />
    </div>
  );
}

function KHubFooter({ table }) {
  return (
    <Flex className="w-full justify-between">
      <p></p>

      <Flex className="gap-2">
        <Button
          variant="az-outline"
          onClick={table.previousPage}
          disabled={!table.getCanPreviousPage()}
        >
          Previous
        </Button>

        <Button variant="az-outline" onClick={table.nextPage} disabled={!table.getCanNextPage()}>
          Next
        </Button>
      </Flex>
    </Flex>
  );
}

KHubFooter.propTypes = {
  table: PropTypes.object.isRequired,
};

function KHubActions({ info }) {
  const dispatch = useDispatch();

  return (
    <Popover>
      <PopoverTrigger>
        <MoreHorizontal />
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="flex flex-col dark:bg-[#161b22] rounded-md gap-2 dark:border dark:border-br-az-primary w-44"
      >
        <PopoverClose asChild>
          <button
            onClick={() => handleViewOrEdit(info, dispatch, 'view')}
            className="w-full justify-start pb-2 text-start border-b dark:border-br-az-primary"
          >
            View
          </button>
        </PopoverClose>

        <PopoverClose asChild>
          <button
            onClick={() => handleViewOrEdit(info, dispatch, 'edit')}
            className="w-full justify-start gap-0 pb-2 text-start border-b dark:border-br-az-primary"
          >
            Edit
          </button>
        </PopoverClose>

        <PopoverClose asChild>
          <button
            onClick={async () => await handleDel(info.row.original.id)}
            className="flex justify-between w-full "
          >
            <span className="text-red-600 ">Delete</span>
            <span className="flex gap-1">
              <Command size={16} className="mt-0.5" />
              <Delete size={16} className="mt-0.5" />
            </span>
          </button>
        </PopoverClose>
      </PopoverContent>
    </Popover>
  );
}

KHubActions.propTypes = {
  info: PropTypes.object.isRequired,
};

const columns = [
  {
    accessorKey: 'name',
    cell: (info) => <Text>{info.getValue() || 'N/A'}</Text>,
    header: () => <h4>Knowledge Hub Name</h4>,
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
    header: 'Provider',
  },
  {
    accessorKey: 'collections',
    cell: (info) => info.getValue()?.length || 0,
    header: 'No of Collections',
  },
  // {
  //   accessorKey: 'totFiles',
  //   cell: (info) => info.getValue() || 'N/A',
  //   header: 'No of Files',
  // },
  {
    accessorKey: 'created_at',
    cell: (info) => formatToDDMMYYYY(info.getValue()) || 'N/A',
    header: 'Created On',
  },
  {
    cell: (info) => <KHubActions info={info} />,
    header: 'Action',
    enableSorting: false,
  },
];
