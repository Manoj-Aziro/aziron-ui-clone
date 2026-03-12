import { useState } from 'react';

import { Button } from '@/components/ui/button';
import Flex from '@/components/ui/flex';
import { KHUB_RESOURCES } from '@/constants';
import { cn } from '@/lib/utils';
import { setResourcesData, toggleInitialPage } from '@/redux/slices/kHubSlice';
import { getVectorDatabases } from '@/services/apiService';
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
import { ArrowUpDown, MoreHorizontal } from 'lucide-react';
import PropTypes from 'prop-types';
import { useDispatch } from 'react-redux';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import Text from '../ui/text';
import { POPOVER_BTNS, sortObj } from './comp/const';
import { formatToDDMMYYYY } from './utils';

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
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: 10,
  });

  const { data } = useSuspenseQuery({
    queryKey: [KHUB_RESOURCES],
    queryFn: async () => await getVecDbOrDispatch(dispatch),
    staleTime: 0,
  });

  // eslint-disable-next-line react-hooks/incompatible-library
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
              <tr key={headerGroup.id} className="border-b border-border">
                {headerGroup.headers.map((header, idx) => {
                  return (
                    <th key={header.id} colSpan={header.colSpan} className={cn('border-b')}>
                      {header.isPlaceholder ? null : (
                        <div
                          className={cn(
                            header.column.getCanSort() && 'cursor-pointer select-none',
                            'py-2 flex w-full items-center gap-2',
                            idx === 0 && 'pl-4',
                            idx === headerGroup.headers.length - 1 && 'justify-center'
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
                                <ArrowUpDown className="h-4" />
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
                {row.getVisibleCells().map((cell, cellIdx) => (
                  <td
                    className={cn('p-2 border-b last:text-center', cellIdx === 0 && 'pl-4')}
                    key={cell.id}
                  >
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
          variant="outline"
          onClick={table.previousPage}
          disabled={!table.getCanPreviousPage()}
        >
          Previous
        </Button>

        <Button variant="outline" onClick={table.nextPage} disabled={!table.getCanNextPage()}>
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
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="size-8" aria-label="Open actions menu">
          <MoreHorizontal />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="flex flex-col bg-background rounded-md border border-border w-44 p-0"
      >
        {POPOVER_BTNS.map((btn) => (
          <PopoverClose asChild key={btn.key}>
            <Button
              variant="outline"
              onClick={() => btn.onClick(info, dispatch)}
              className={btn.className}
            >
              {btn.label}
            </Button>
          </PopoverClose>
        ))}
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
