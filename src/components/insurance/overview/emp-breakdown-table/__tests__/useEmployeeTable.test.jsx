import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../columns', () => ({
  createColumns: () => [
    { accessorKey: 'name', header: 'Name', cell: ({ row }) => row.original.name },
    { accessorKey: 'dept', header: 'Dept', cell: ({ row }) => row.original.dept },
  ],
}));

import { useEmployeeTable } from '../useEmployeeTable';

const employees = Array.from({ length: 12 }).map((_, i) => ({
  id: `e${i}`,
  name: `Emp ${i}`,
  dept: i % 2 === 0 ? 'Eng' : 'Sales',
}));

// Stable references: passing a fresh `{}` / `[]` literal inside the renderHook
// callback makes the hook's `columns` useMemo (keyed on employeeDependents) recompute
// every render, which feeds useReactTable new columns and loops infinitely. Hoisting
// to module-scope constants keeps the references identity-stable across re-renders.
const EMPTY_DEPENDENTS = {};
const NO_EMPLOYEES = [];

// The first row must have string name/dept so react-table's getCanGlobalFilter
// keeps global filtering enabled for the columns; later rows with null fields
// then drive the `?? ''` fallbacks inside the globalFilterFn.
const SPARSE_EMPLOYEES = [
  { id: 's0', name: 'Alpha', dept: 'Eng' },
  { id: 's1', name: null, dept: null },
  { id: 's2', name: 'NamedOnly', dept: null },
  { id: 's3', name: null, dept: 'OnlyDept' },
];

describe('useEmployeeTable', () => {
  it('paginates with a default page size of 5', () => {
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'batch', employeeDependents: EMPTY_DEPENDENTS })
    );
    expect(result.current.totalItems).toBe(12);
    expect(result.current.totalPages).toBe(3);
    expect(result.current.currentPage).toBe(1);
    expect(result.current.hasData).toBe(true);
  });

  it('changes page via setPage', () => {
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'batch', employeeDependents: EMPTY_DEPENDENTS })
    );
    act(() => result.current.setPage(2));
    expect(result.current.currentPage).toBe(2);
  });

  it('filters rows on search by name', () => {
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'batch', employeeDependents: EMPTY_DEPENDENTS })
    );
    act(() => result.current.handleSearchChange('Emp 1'));
    expect(result.current.search).toBe('Emp 1');
    expect(result.current.totalItems).toBeGreaterThan(0);
  });

  it('returns at least one page and no data for empty input', () => {
    const { result } = renderHook(() =>
      useEmployeeTable({
        employees: NO_EMPLOYEES,
        filterMode: 'range',
        employeeDependents: EMPTY_DEPENDENTS,
      })
    );
    expect(result.current.totalPages).toBe(1);
    expect(result.current.hasData).toBe(false);
    expect(result.current.totalItems).toBe(0);
  });

  it('matches everything when search is cleared', () => {
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'batch', employeeDependents: EMPTY_DEPENDENTS })
    );
    act(() => result.current.handleSearchChange('Sales'));
    act(() => result.current.handleSearchChange(''));
    expect(result.current.totalItems).toBe(12);
  });

  it('filters by department substring', () => {
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'batch', employeeDependents: EMPTY_DEPENDENTS })
    );
    act(() => result.current.handleSearchChange('eng'));
    // 6 of 12 employees are in Eng
    expect(result.current.totalItems).toBe(6);
  });

  it('coerces an explicit null employees prop to an empty list', () => {
    // Passing null bypasses the destructure default (which only fills undefined),
    // so the `employees ?? []` fallback inside the hook runs.
    const { result } = renderHook(() =>
      useEmployeeTable({
        employees: null,
        filterMode: 'batch',
        employeeDependents: EMPTY_DEPENDENTS,
      })
    );
    expect(result.current.totalItems).toBe(0);
    expect(result.current.hasData).toBe(false);
    expect(result.current.totalPages).toBe(1);
  });

  it('runs the global filter over rows with missing name/dept fields', () => {
    // Drives the globalFilterFn `?? ''` fallbacks for rows missing name/dept.
    const { result } = renderHook(() =>
      useEmployeeTable({
        employees: SPARSE_EMPLOYEES,
        filterMode: 'batch',
        employeeDependents: EMPTY_DEPENDENTS,
      })
    );
    // Non-matching query -> exercises the false return + the `?? ''` fallbacks
    // on the null-field rows without matching them.
    act(() => result.current.handleSearchChange('zzz-no-match'));
    expect(result.current.totalItems).toBe(0);
    // Matches the row whose only populated field is a name.
    act(() => result.current.handleSearchChange('namedonly'));
    expect(result.current.totalItems).toBe(1);
    // Matches the row whose only populated field is a department.
    act(() => result.current.handleSearchChange('onlydept'));
    expect(result.current.totalItems).toBe(1);
  });
});
