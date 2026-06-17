import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useEmployeeTable } from '../useEmployeeTable';

// NOTE: The hook resets pagination in a useEffect whose deps include the
// `employees` array. Passing a fresh array reference on every render (e.g. by
// relying on the `employees = []` default param) makes that effect fire every
// render -> infinite render loop. Every test therefore passes a STABLE
// `employees` reference (defined once, outside the render callback). The two
// "empty" cases below reuse shared constants for the same reason.
const EMPTY = [];
const NULL_EMPLOYEES = null;

// Build a list of N employees with distinguishable name/dept fields so we can
// exercise the search filter and pagination math.
function makeEmployees(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: `emp-${i}`,
    name: `Employee ${i}`,
    dept: i % 2 === 0 ? 'Engineering' : 'Sales',
    status: 'active',
    cost: i * 1000,
  }));
}

describe('useEmployeeTable', () => {
  it('returns initial state with empty employees', () => {
    const { result } = renderHook(() => useEmployeeTable({ employees: EMPTY }));

    expect(result.current.search).toBe('');
    expect(result.current.currentPage).toBe(1);
    // No rows -> totalPages clamped to a minimum of 1, totalItems 0, hasData false.
    expect(result.current.totalPages).toBe(1);
    expect(result.current.totalItems).toBe(0);
    expect(result.current.hasData).toBe(false);
    expect(result.current.table).toBeTruthy();
    expect(typeof result.current.handleSearchChange).toBe('function');
    expect(typeof result.current.setPage).toBe('function');
  });

  it('computes totalPages, totalItems and hasData for a populated table', () => {
    const employees = makeEmployees(12); // pageSize 5 -> ceil(12/5)=3 pages
    const { result } = renderHook(() =>
      useEmployeeTable({
        employees,
        filterMode: 'individual',
        batchEnrollmentClosed: false,
        statusFilter: 'all',
        employeeDependents: {},
      })
    );

    expect(result.current.totalItems).toBe(12);
    expect(result.current.totalPages).toBe(3);
    expect(result.current.hasData).toBe(true);
    expect(result.current.currentPage).toBe(1);
    // First page shows pageSize (5) rows.
    expect(result.current.table.getRowModel().rows.length).toBe(5);
  });

  it('setPage moves to the requested 1-based page', () => {
    const employees = makeEmployees(12);
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'individual' })
    );

    act(() => {
      result.current.setPage(3);
    });

    expect(result.current.currentPage).toBe(3);
    // Last page (index 2) has the remaining 2 rows (12 - 10).
    expect(result.current.table.getRowModel().rows.length).toBe(2);
  });

  it('handleSearchChange updates search and filters by name', () => {
    const employees = makeEmployees(12);
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'individual' })
    );

    act(() => {
      result.current.handleSearchChange('Employee 1');
    });

    expect(result.current.search).toBe('Employee 1');
    // Names matching "Employee 1": 1, 10, 11 -> 3 rows.
    expect(result.current.totalItems).toBe(3);
    expect(result.current.hasData).toBe(true);
  });

  it('filters by department (dept branch of globalFilterFn)', () => {
    const employees = makeEmployees(12);
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'individual' })
    );

    act(() => {
      result.current.handleSearchChange('sales');
    });

    // Odd-indexed employees are in Sales -> 6 of the 12.
    expect(result.current.totalItems).toBe(6);
  });

  it('returns no matches when search does not match any row', () => {
    const employees = makeEmployees(12);
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'individual' })
    );

    act(() => {
      result.current.handleSearchChange('zzzz-no-match');
    });

    expect(result.current.totalItems).toBe(0);
    expect(result.current.totalPages).toBe(1); // clamped minimum
    expect(result.current.hasData).toBe(false);
  });

  it('empty filter value returns all rows (filterValue falsy branch)', () => {
    const employees = makeEmployees(8);
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'individual' })
    );

    // Search then clear -> exercises the `if (!q) return true` branch.
    act(() => {
      result.current.handleSearchChange('Engineering');
    });
    expect(result.current.totalItems).toBe(4);

    act(() => {
      result.current.handleSearchChange('');
    });
    expect(result.current.totalItems).toBe(8);
  });

  it('globalFilterFn excludes non-matching rows that have name/dept', () => {
    // Both rows expose accessor values, so the table-level globalFilterFn runs
    // for both and the String(... ?? '').includes() coercion branches are hit.
    const employees = [
      { id: 'a', name: 'Bob', dept: 'Finance' },
      { id: 'b', name: 'Alpha', dept: 'Ops' },
    ];
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'individual' })
    );

    act(() => {
      result.current.handleSearchChange('alpha');
    });

    // Only the row whose name matches survives.
    expect(result.current.totalItems).toBe(1);
    expect(result.current.table.getRowModel().rows[0].original.id).toBe('b');
  });

  it('does not throw when a row is missing name/dept fields', () => {
    // A row with no filterable accessor values is retained by react-table's
    // global filter (no column value to test), but the hook must not crash and
    // the matching row still survives.
    const employees = [
      { id: 'a' }, // no name/dept
      { id: 'b', name: 'Alpha', dept: 'Ops' },
    ];
    const { result } = renderHook(() =>
      useEmployeeTable({ employees, filterMode: 'individual' })
    );

    act(() => {
      result.current.handleSearchChange('alpha');
    });

    const ids = result.current.table
      .getRowModel()
      .rows.map((r) => r.original.id);
    expect(ids).toContain('b');
    expect(result.current.totalItems).toBeGreaterThanOrEqual(1);
  });

  it('resets to first page when employees change', () => {
    const initial = makeEmployees(12);
    const next = makeEmployees(12);
    const { result, rerender } = renderHook(
      ({ employees }) => useEmployeeTable({ employees, filterMode: 'individual' }),
      { initialProps: { employees: initial } }
    );

    act(() => {
      result.current.setPage(3);
    });
    expect(result.current.currentPage).toBe(3);

    // Changing the employees array reference triggers the reset effect.
    rerender({ employees: next });

    expect(result.current.currentPage).toBe(1);
  });

  it('resets to first page when statusFilter changes', () => {
    const employees = makeEmployees(12);
    const { result, rerender } = renderHook(
      ({ statusFilter }) =>
        useEmployeeTable({ employees, filterMode: 'individual', statusFilter }),
      { initialProps: { statusFilter: 'all' } }
    );

    act(() => {
      result.current.setPage(2);
    });
    expect(result.current.currentPage).toBe(2);

    rerender({ statusFilter: 'enrolled' });

    expect(result.current.currentPage).toBe(1);
  });

  it('rebuilds columns when batch filter inputs change (useMemo deps)', () => {
    const employees = makeEmployees(3);
    const depsA = {};
    const depsB = { 'emp-0': { spouse: 1, father: 0, mother: 0, children: 2 } };
    const { result, rerender } = renderHook(
      ({ filterMode, batchEnrollmentClosed, employeeDependents }) =>
        useEmployeeTable({
          employees,
          filterMode,
          batchEnrollmentClosed,
          employeeDependents,
        }),
      {
        initialProps: {
          filterMode: 'batch',
          batchEnrollmentClosed: false,
          employeeDependents: depsA,
        },
      }
    );

    const firstColumns = result.current.table.options.columns;

    rerender({
      filterMode: 'batch',
      batchEnrollmentClosed: true,
      employeeDependents: depsB,
    });

    // Dependency change should produce a new columns array reference.
    expect(result.current.table.options.columns).not.toBe(firstColumns);
    expect(result.current.table.options.columns.length).toBe(8);
  });

  it('handles employees prop being null (data fallback)', () => {
    const { result } = renderHook(() =>
      useEmployeeTable({ employees: NULL_EMPLOYEES, filterMode: 'individual' })
    );

    expect(result.current.totalItems).toBe(0);
    expect(result.current.hasData).toBe(false);
    expect(result.current.totalPages).toBe(1);
  });
});
