import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

// Mock the Select primitives with a deterministic native-select stub so we can
// drive `onValueChange` (page size changes) without dealing with a Popover.
vi.mock('@/components/ui/select', () => {
  const React = require('react');
  const SelectContext = React.createContext(null);
  function Select({ value, onValueChange, children }) {
    return (
      <SelectContext.Provider value={{ value, onValueChange }}>
        <div data-testid="select" data-value={value}>
          {children}
        </div>
      </SelectContext.Provider>
    );
  }
  function SelectTrigger({ children, ...props }) {
    return (
      <button type="button" data-testid="select-trigger" {...props}>
        {children}
      </button>
    );
  }
  function SelectValue() {
    const ctx = React.useContext(SelectContext);
    return <span data-testid="select-value">{ctx?.value}</span>;
  }
  function SelectContent({ children }) {
    return <div data-testid="select-content">{children}</div>;
  }
  function SelectItem({ value, children }) {
    const ctx = React.useContext(SelectContext);
    return (
      <button
        type="button"
        data-testid={`select-item-${value}`}
        onClick={() => ctx?.onValueChange?.(value)}
      >
        {children}
      </button>
    );
  }
  return { Select, SelectTrigger, SelectValue, SelectContent, SelectItem };
});

import { DataTablePagination } from '@/components/ui/pagination';

/**
 * Build a TanStack-table-like instance with overridable behavior.
 */
function makeTable({
  pageIndex = 0,
  pageSize = 10,
  pageCount = 1,
  canPrevious = false,
  canNext = false,
  filteredRows = 0,
  currentPageRows = 0,
  manualPagination = false,
  rowCount = undefined,
} = {}) {
  const spies = {
    previousPage: vi.fn(),
    nextPage: vi.fn(),
    setPageIndex: vi.fn(),
    setPageSize: vi.fn(),
  };
  const table = {
    getState: () => ({ pagination: { pageIndex, pageSize } }),
    getPageCount: () => pageCount,
    getCanPreviousPage: () => canPrevious,
    getCanNextPage: () => canNext,
    previousPage: spies.previousPage,
    nextPage: spies.nextPage,
    setPageIndex: spies.setPageIndex,
    setPageSize: spies.setPageSize,
    getFilteredRowModel: () => ({ rows: new Array(filteredRows).fill({}) }),
    getRowModel: () => ({ rows: new Array(currentPageRows).fill({}) }),
    options: { manualPagination, rowCount },
  };
  return { table, spies };
}

describe('DataTablePagination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders page info with computed showing range for a single page', () => {
    const { table } = makeTable({
      pageIndex: 0,
      pageSize: 10,
      pageCount: 1,
      filteredRows: 7,
      currentPageRows: 7,
    });
    render(<DataTablePagination table={table} />);

    const info = screen.getByText(/Showing/);
    // start 1, end 7, total 7
    expect(info.textContent).toContain('Showing');
    expect(info.textContent).toContain('1');
    expect(info.textContent).toContain('7');
    expect(info.textContent).toContain('entries');

    // single page -> no navigation buttons rendered
    expect(screen.queryByLabelText('Go to next page')).toBeNull();
    expect(screen.queryByLabelText('Go to first page')).toBeNull();
  });

  it('hides page info when showPageInfo is false', () => {
    const { table } = makeTable({ filteredRows: 5, currentPageRows: 5 });
    render(<DataTablePagination table={table} showPageInfo={false} />);
    expect(screen.queryByText(/Showing/)).toBeNull();
  });

  it('shows zero range when there are no rows', () => {
    const { table } = makeTable({
      pageIndex: 0,
      pageSize: 10,
      pageCount: 0,
      filteredRows: 0,
      currentPageRows: 0,
    });
    render(<DataTablePagination table={table} />);
    const info = screen.getByText(/Showing/);
    // both start and end should resolve to 0
    const spans = info.querySelectorAll('span.font-medium');
    expect(spans[0].textContent).toBe('0'); // start
    expect(spans[1].textContent).toBe('0'); // end
    expect(spans[2].textContent).toBe('0'); // total
  });

  it('uses manual pagination rowCount for the total when finite', () => {
    const { table } = makeTable({
      pageIndex: 1,
      pageSize: 10,
      pageCount: 5,
      filteredRows: 10, // current page filtered rows
      currentPageRows: 10,
      manualPagination: true,
      rowCount: 47,
      canPrevious: true,
      canNext: true,
    });
    render(<DataTablePagination table={table} />);
    const info = screen.getByText(/Showing/);
    const spans = info.querySelectorAll('span.font-medium');
    // page index 1 -> start = 1*10+1 = 11, end = 1*10+10 = 20
    expect(spans[0].textContent).toBe('11');
    expect(spans[1].textContent).toBe('20');
    expect(spans[2].textContent).toBe('47');
  });

  it('falls back to filtered rows when manualPagination rowCount is not finite', () => {
    const { table } = makeTable({
      pageIndex: 0,
      pageSize: 25,
      pageCount: 2,
      filteredRows: 30,
      currentPageRows: 25,
      manualPagination: true,
      rowCount: undefined,
      canNext: true,
    });
    render(<DataTablePagination table={table} />);
    const info = screen.getByText(/Showing/);
    const spans = info.querySelectorAll('span.font-medium');
    expect(spans[2].textContent).toBe('30'); // total falls back to filtered rows
  });

  it('renders all page buttons when totalPages <= maxPageButtons', () => {
    const { table, spies } = makeTable({
      pageIndex: 0,
      pageSize: 10,
      pageCount: 3,
      filteredRows: 30,
      currentPageRows: 10,
      canPrevious: false,
      canNext: true,
    });
    render(<DataTablePagination table={table} />);

    // pages 1,2,3 each have a "Go to page N" button
    expect(screen.getByLabelText('Go to page 1')).toBeTruthy();
    expect(screen.getByLabelText('Go to page 2')).toBeTruthy();
    expect(screen.getByLabelText('Go to page 3')).toBeTruthy();
    // no ellipsis
    expect(screen.queryByText('...')).toBeNull();

    // active page (1) is aria-current=page
    expect(screen.getByLabelText('Go to page 1').getAttribute('aria-current')).toBe('page');
    expect(screen.getByLabelText('Go to page 2').getAttribute('aria-current')).toBeNull();

    // clicking page 2 calls setPageIndex(1)
    fireEvent.click(screen.getByLabelText('Go to page 2'));
    expect(spies.setPageIndex).toHaveBeenCalledWith(1);
  });

  it('renders left ellipsis and last page when current page is far right', () => {
    const { table } = makeTable({
      pageIndex: 9, // page 10 of 10
      pageSize: 10,
      pageCount: 10,
      filteredRows: 100,
      currentPageRows: 10,
      canPrevious: true,
      canNext: false,
    });
    render(<DataTablePagination table={table} />);

    // first page button present
    expect(screen.getByLabelText('Go to page 1')).toBeTruthy();
    // last page button present and active
    const last = screen.getByLabelText('Go to page 10');
    expect(last.getAttribute('aria-current')).toBe('page');
    // there is at least one ellipsis
    expect(screen.getAllByText('...').length).toBeGreaterThanOrEqual(1);
  });

  it('renders both ellipses when current page is in the middle', () => {
    const { table } = makeTable({
      pageIndex: 5, // page 6 of 11
      pageSize: 10,
      pageCount: 11,
      filteredRows: 110,
      currentPageRows: 10,
      canPrevious: true,
      canNext: true,
    });
    render(<DataTablePagination table={table} />);
    // two ellipses for left and right
    expect(screen.getAllByText('...').length).toBe(2);
    // first and last present
    expect(screen.getByLabelText('Go to page 1')).toBeTruthy();
    expect(screen.getByLabelText('Go to page 11')).toBeTruthy();
  });

  it('renders right ellipsis only when current page is near the start', () => {
    const { table } = makeTable({
      pageIndex: 0, // page 1 of 10
      pageSize: 10,
      pageCount: 10,
      filteredRows: 100,
      currentPageRows: 10,
      canPrevious: false,
      canNext: true,
    });
    render(<DataTablePagination table={table} />);
    // exactly one ellipsis (right)
    expect(screen.getAllByText('...').length).toBe(1);
    expect(screen.getByLabelText('Go to page 10')).toBeTruthy();
  });

  it('wires first/prev/next/last navigation buttons', () => {
    const { table, spies } = makeTable({
      pageIndex: 4, // page 5 of 10
      pageSize: 10,
      pageCount: 10,
      filteredRows: 100,
      currentPageRows: 10,
      canPrevious: true,
      canNext: true,
    });
    render(<DataTablePagination table={table} />);

    fireEvent.click(screen.getByLabelText('Go to first page'));
    expect(spies.setPageIndex).toHaveBeenCalledWith(0);

    fireEvent.click(screen.getByLabelText('Go to previous page'));
    expect(spies.previousPage).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Go to next page'));
    expect(spies.nextPage).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Go to last page'));
    // pageCount - 1 = 9
    expect(spies.setPageIndex).toHaveBeenCalledWith(9);
  });

  it('disables prev/first when cannot go back and next/last when cannot go forward', () => {
    const { table } = makeTable({
      pageIndex: 0,
      pageSize: 10,
      pageCount: 10,
      filteredRows: 100,
      currentPageRows: 10,
      canPrevious: false,
      canNext: true,
    });
    render(<DataTablePagination table={table} />);

    expect(screen.getByLabelText('Go to first page').disabled).toBe(true);
    expect(screen.getByLabelText('Go to previous page').disabled).toBe(true);
    expect(screen.getByLabelText('Go to next page').disabled).toBe(false);
    expect(screen.getByLabelText('Go to last page').disabled).toBe(false);
  });

  it('hides first/last buttons when showFirstLast is false', () => {
    const { table } = makeTable({
      pageIndex: 0,
      pageSize: 10,
      pageCount: 5,
      filteredRows: 50,
      currentPageRows: 10,
      canNext: true,
    });
    render(<DataTablePagination table={table} showFirstLast={false} />);
    expect(screen.queryByLabelText('Go to first page')).toBeNull();
    expect(screen.queryByLabelText('Go to last page')).toBeNull();
    // prev/next still present
    expect(screen.getByLabelText('Go to previous page')).toBeTruthy();
    expect(screen.getByLabelText('Go to next page')).toBeTruthy();
  });

  it('changes page size through the select stub', () => {
    const { table, spies } = makeTable({
      pageIndex: 0,
      pageSize: 10,
      pageCount: 3,
      filteredRows: 30,
      currentPageRows: 10,
      canNext: true,
    });
    render(<DataTablePagination table={table} pageSizeOptions={[10, 20]} />);

    // each option from pageSizeOptions is rendered
    const content = screen.getByTestId('select-content');
    expect(within(content).getByTestId('select-item-10')).toBeTruthy();
    expect(within(content).getByTestId('select-item-20')).toBeTruthy();

    fireEvent.click(within(content).getByTestId('select-item-20'));
    expect(spies.setPageSize).toHaveBeenCalledWith(20);
  });

  it('honors a custom maxPageButtons threshold', () => {
    const { table } = makeTable({
      pageIndex: 0,
      pageSize: 10,
      pageCount: 6,
      filteredRows: 60,
      currentPageRows: 10,
      canNext: true,
    });
    // maxPageButtons=7 (>= totalPages 6) -> show all 6, no ellipsis
    render(<DataTablePagination table={table} maxPageButtons={7} />);
    for (let p = 1; p <= 6; p += 1) {
      expect(screen.getByLabelText(`Go to page ${p}`)).toBeTruthy();
    }
    expect(screen.queryByText('...')).toBeNull();
  });
});
