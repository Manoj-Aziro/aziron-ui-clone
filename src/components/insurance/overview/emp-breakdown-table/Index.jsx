import { Card, CardHeader } from '@/components/ui/card';
import { OVERVIEW_STATUS_META } from '../../common/data';
import { SearchBar } from './SearchBar';
import { EmployeeTable } from './EmployeeTable';
import { TablePagination } from './TablePagination';
import { useEmployeeTable } from './useEmployeeTable';
import { getEmptyMessage, getSubtitle } from './utils';

export default function EmpBreakDownTable({
  employees,
  filterMode,
  batchEnrollmentClosed,
  statusFilter,
  batch,
  fromDate,
  toDate,
  onClearStatusFilter,
  employeeDependents,
}) {
  const {
    search,
    handleSearchChange,
    currentPage,
    totalPages,
    totalItems,
    table,
    setPage,
    hasData,
  } = useEmployeeTable({
    employees,
    filterMode,
    batchEnrollmentClosed,
    statusFilter,
    employeeDependents,
  });

  const statusFilterLabel = statusFilter
    ? (OVERVIEW_STATUS_META[statusFilter]?.label ?? statusFilter)
    : null;

  const subtitle = getSubtitle({ filterMode, batch, fromDate, toDate, statusFilterLabel });
  const emptyMessage = getEmptyMessage({ search, employees, statusFilter, filterMode });

  return (
    <Card hoverable={false} className="overflow-hidden p-0 shadow-none">
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 border-b border-border">
        <div>
          <p className="text-sm font-semibold text-foreground">Dependents by employee</p>
          <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        </div>

        <SearchBar
          value={search}
          onChange={handleSearchChange}
          showClearButton={statusFilterLabel && onClearStatusFilter}
          onClear={onClearStatusFilter}
        />
      </CardHeader>

      <EmployeeTable table={table} hasData={hasData} emptyMessage={emptyMessage} />

      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
      />
    </Card>
  );
}
