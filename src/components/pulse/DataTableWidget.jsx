import { useMemo } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
} from '@tanstack/react-table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table2 } from 'lucide-react';
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';

const formatCell = (value, format) => {
  if (value === null || value === undefined) return '—';
  switch (format) {
    case 'currency':
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value));
    case 'number':
      return new Intl.NumberFormat().format(Number(value));
    case 'percent':
      return `${Number(value).toFixed(1)}%`;
    case 'date':
      return new Date(value).toLocaleDateString();
    default:
      return String(value);
  }
};

const SortIcon = ({ sorted }) => {
  if (sorted === 'asc')  return <ArrowUp   className="h-3 w-3 text-primary" />;
  if (sorted === 'desc') return <ArrowDown className="h-3 w-3 text-primary" />;
  return <ArrowUpDown className="h-3 w-3 text-muted-foreground/40" />;
};

const DataTableWidget = ({ title, config, data }) => {
  const tableData = data?.length > 0 ? data : config?.data ?? [];
  const colDefs = config?.columns ?? [];

  const columns = useMemo(
    () =>
      colDefs.map((col) => ({
        accessorKey: col.key,
        header: col.label ?? col.key,
        enableSorting: col.sortable ?? false,
        cell: ({ getValue }) => formatCell(getValue(), col.format),
      })),
    [colDefs]
  );

  const table = useReactTable({
    data: tableData,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <Card className="h-full flex flex-col overflow-hidden hover:shadow-md transition-shadow duration-200">
      <CardHeader className="pb-1 pt-4">
        <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide truncate">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-auto p-0">
        {tableData.length === 0 ? (
          <div className="h-32 flex flex-col items-center justify-center gap-2 text-center p-4">
            <div className="rounded-full bg-muted/60 p-2.5">
              <Table2 className="h-4 w-4 text-muted-foreground/50" />
            </div>
            <p className="text-xs text-muted-foreground">
              No data — connect a data source to populate this table
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-muted/40 sticky top-0 border-b">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => (
                    <th
                      key={header.id}
                      className={cn(
                        'px-3 py-2 text-left text-xs font-medium text-muted-foreground whitespace-nowrap',
                        header.column.getCanSort() && 'cursor-pointer select-none hover:text-foreground transition-colors'
                      )}
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      <span className="flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getCanSort() && (
                          <SortIcon sorted={header.column.getIsSorted()} />
                        )}
                      </span>
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row, i) => (
                <tr
                  key={row.id}
                  className={cn(
                    'transition-colors hover:bg-muted/30',
                    i % 2 !== 0 && 'bg-muted/10',
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-1.5 text-xs whitespace-nowrap">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
};

export default DataTableWidget;
