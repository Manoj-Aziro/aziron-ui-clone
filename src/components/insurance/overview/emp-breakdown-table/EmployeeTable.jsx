import PropTypes from 'prop-types';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { flexRender } from '@tanstack/react-table';
import { cn } from '@/lib/utils';

function getCellAlignment(columnId) {
  if (columnId === 'cost') return 'pr-5 text-right';
  if (columnId === 'totalDependents') return 'text-right';
  if (['spouse', 'father', 'mother', 'children'].includes(columnId)) return 'text-center';
  return 'text-left';
}

export function EmployeeTable({ table, hasData, emptyMessage }) {
  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id} className="bg-muted/30 hover:bg-muted/30">
            {headerGroup.headers.map((header) => (
              <TableHead
                key={header.id}
                className={cn(
                  'py-2.5 text-[11px] normal-case tracking-normal',
                  getCellAlignment(header.column.id)
                )}
              >
                {flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>

      <TableBody>
        {hasData ? (
          table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} className={cn(getCellAlignment(cell.column.id))}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))
        ) : (
          <TableRow>
            <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
              {emptyMessage}
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}

EmployeeTable.propTypes = {
  emptyMessage: PropTypes.string,
  hasData: PropTypes.bool,
  table: PropTypes.shape({
    getHeaderGroups: PropTypes.func,
    getRowModel: PropTypes.func,
  }),
};
