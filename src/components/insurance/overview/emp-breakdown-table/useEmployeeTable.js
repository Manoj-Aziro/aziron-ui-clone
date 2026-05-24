import { useEffect, useMemo, useState } from 'react';
import {
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { createColumns } from './columns';

const DEP_TABLE_PAGE_SIZE = 5;

export function useEmployeeTable({
  employees = [],
  filterMode,
  batchEnrollmentClosed,
  statusFilter,
  employeeDependents,
}) {
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: DEP_TABLE_PAGE_SIZE,
  });

  // Reset to first page when upstream filters change
  useEffect(() => {
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
  }, [employees, statusFilter, globalFilter]);

  const columns = useMemo(
    () => createColumns(filterMode, batchEnrollmentClosed, employeeDependents),
    [filterMode, batchEnrollmentClosed, employeeDependents]
  );

  const table = useReactTable({
    data: employees ?? [],
    columns,
    state: {
      globalFilter,
      pagination,
    },
    onGlobalFilterChange: setGlobalFilter,
    onPaginationChange: setPagination,
    globalFilterFn: (row, _columnId, filterValue) => {
      const q = String(filterValue ?? '').toLowerCase();
      if (!q) return true;
      const name = String(row.original.name ?? '').toLowerCase();
      const dept = String(row.original.dept ?? '').toLowerCase();
      return name.includes(q) || dept.includes(q);
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const handleSearchChange = (value) => {
    setGlobalFilter(value);
  };

  return {
    search: globalFilter,
    handleSearchChange,
    currentPage: table.getState().pagination.pageIndex + 1,
    totalPages: Math.max(
      1,
      Math.ceil(
        table.getPrePaginationRowModel().rows.length / table.getState().pagination.pageSize
      )
    ),
    totalItems: table.getPrePaginationRowModel().rows.length,
    table,
    setPage: (page) => table.setPageIndex(page - 1),
    hasData: table.getRowModel().rows.length > 0,
  };
}
