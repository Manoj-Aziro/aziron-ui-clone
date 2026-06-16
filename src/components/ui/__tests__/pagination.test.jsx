import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DataTablePagination } from '../pagination';

function makeTable({
  pageIndex = 0,
  pageSize = 10,
  pageCount = 1,
  canPrev = false,
  canNext = false,
  filteredRows = 5,
  currentRows = 5,
  manualPagination = false,
  rowCount,
} = {}) {
  return {
    getState: () => ({ pagination: { pageIndex, pageSize } }),
    getPageCount: () => pageCount,
    getCanPreviousPage: () => canPrev,
    getCanNextPage: () => canNext,
    previousPage: vi.fn(),
    nextPage: vi.fn(),
    setPageIndex: vi.fn(),
    setPageSize: vi.fn(),
    getFilteredRowModel: () => ({ rows: new Array(filteredRows).fill({}) }),
    getRowModel: () => ({ rows: new Array(currentRows).fill({}) }),
    options: { manualPagination, rowCount },
  };
}

describe('DataTablePagination', () => {
  it('renders single page (no navigation) with page info', () => {
    render(<DataTablePagination table={makeTable()} />);
    expect(screen.getByText(/entries/)).toBeInTheDocument();
    // No first/last/prev/next nav since hasPagination is false
    expect(screen.queryByLabelText('Go to first page')).toBeNull();
  });

  it('renders multi-page navigation and exercises handlers', () => {
    const table = makeTable({
      pageCount: 3,
      canPrev: true,
      canNext: true,
      currentRows: 10,
      filteredRows: 30,
    });
    render(<DataTablePagination table={table} />);

    fireEvent.click(screen.getByLabelText('Go to first page'));
    expect(table.setPageIndex).toHaveBeenCalledWith(0);

    fireEvent.click(screen.getByLabelText('Go to previous page'));
    expect(table.previousPage).toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Go to next page'));
    expect(table.nextPage).toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Go to last page'));
    expect(table.setPageIndex).toHaveBeenCalledWith(2);

    fireEvent.click(screen.getByLabelText('Go to page 2'));
    expect(table.setPageIndex).toHaveBeenCalledWith(1);
  });

  it('renders ellipsis for large page counts', () => {
    const table = makeTable({
      pageIndex: 10,
      pageCount: 20,
      canPrev: true,
      canNext: true,
      currentRows: 10,
      filteredRows: 200,
    });
    render(<DataTablePagination table={table} maxPageButtons={5} />);
    expect(screen.getAllByText('...').length).toBeGreaterThan(0);
  });

  it('hides first/last buttons when showFirstLast is false', () => {
    const table = makeTable({ pageCount: 3, canPrev: true, canNext: true });
    render(<DataTablePagination table={table} showFirstLast={false} />);
    expect(screen.queryByLabelText('Go to first page')).toBeNull();
    expect(screen.queryByLabelText('Go to last page')).toBeNull();
  });

  it('hides page info when showPageInfo is false', () => {
    render(<DataTablePagination table={makeTable()} showPageInfo={false} />);
    expect(screen.queryByText(/entries/)).toBeNull();
  });

  it('uses manual pagination rowCount when finite', () => {
    const table = makeTable({
      manualPagination: true,
      rowCount: 100,
      pageCount: 10,
      canNext: true,
      currentRows: 10,
    });
    render(<DataTablePagination table={table} />);
    expect(screen.getByText('100')).toBeInTheDocument();
  });

  it('handles empty data (zero rows)', () => {
    const table = makeTable({ filteredRows: 0, currentRows: 0 });
    render(<DataTablePagination table={table} />);
    expect(screen.getByText(/entries/)).toBeInTheDocument();
  });
});
