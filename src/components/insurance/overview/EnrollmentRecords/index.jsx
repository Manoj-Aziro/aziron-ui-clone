import { DEPARTMENTS, STATUS_META } from '../constants';
import { DataTablePagination } from '@/components/ui/pagination';
import { useEnrollmentTable } from './useEnrollmentTable';
import { EnrollmentSearchFilter } from './EnrollmentSearchFilter';
import { EnrollmentStatusFilter } from './EnrollmentStatusFilter';
import { EnrollmentDeptFilter } from './EnrollmentDeptFilter';
import { EnrollmentTable } from './EnrollmentTable';

export default function EnrollmentRecords() {
  const { table, columns, globalFilter, setGlobalFilter } = useEnrollmentTable();

  const statusColumn = table.getColumn('status');
  const deptColumn = table.getColumn('dept');
  const statusFilterValue = statusColumn?.getFilterValue() ?? 'all';
  const deptFilterValue = deptColumn?.getFilterValue() ?? 'all';

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">Enrollment Records</span>
          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-foreground text-background">
            {table.getFilteredRowModel().rows.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <EnrollmentSearchFilter value={globalFilter} onChange={setGlobalFilter} table={table} />
          <EnrollmentStatusFilter
            value={statusFilterValue}
            onChange={statusColumn?.setFilterValue}
            options={STATUS_META}
            table={table}
          />
          <EnrollmentDeptFilter
            value={deptFilterValue}
            onChange={deptColumn?.setFilterValue}
            options={DEPARTMENTS}
            table={table}
          />
        </div>
      </div>

      <EnrollmentTable table={table} columns={columns} />

      <DataTablePagination table={table} pageSizeOptions={[8, 16, 32]} showFirstLast={false} />
    </div>
  );
}
