import PropTypes from 'prop-types';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

/**
 * DataTablePagination Component
 *
 * A comprehensive pagination component for TanStack React Table with:
 * - First/Previous/Next/Last navigation
 * - Page number buttons with ellipsis
 * - Page size selector
 * - Entry count display
 *
 * @param {Object} props
 * @param {Object} props.table - TanStack table instance
 * @param {number[]} props.pageSizeOptions - Available page sizes (default: [10, 25, 50, 100])
 * @param {boolean} props.showPageInfo - Show "Showing X-Y of Z entries" (default: true)
 * @param {boolean} props.showFirstLast - Show first/last buttons (default: true)
 * @param {number} props.maxPageButtons - Maximum page number buttons to show (default: 5)
 */
export function DataTablePagination({
  table,
  pageSizeOptions = [10, 25, 50, 100],
  showPageInfo = true,
  showFirstLast = true,
  maxPageButtons = 5,
}) {
  const {
    getState,
    getPageCount,
    getCanPreviousPage,
    getCanNextPage,
    previousPage,
    nextPage,
    setPageIndex,
    setPageSize,
  } = table;

  const { pagination } = getState();
  const pageCount = getPageCount();
  const currentPage = pagination.pageIndex + 1; // Convert to 1-indexed for display
  const totalPages = pageCount;

  // Calculate page number buttons to display
  const getPageNumbers = () => {
    if (totalPages <= maxPageButtons) {
      // Show all pages if total is less than max
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    const pages = [];
    const leftSiblings = Math.floor((maxPageButtons - 3) / 2); // Reserve 3 for first, last, and ellipsis
    const rightSiblings = Math.ceil((maxPageButtons - 3) / 2);

    // Always show first page
    pages.push(1);

    // Calculate range around current page
    let startPage = Math.max(2, currentPage - leftSiblings);
    const endPage = Math.min(totalPages - 1, currentPage + rightSiblings);

    // Add left ellipsis if needed
    if (startPage > 2) {
      pages.push('ellipsis-left');
      startPage = Math.max(2, currentPage - 1);
    }

    // Add pages around current
    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }

    // Add right ellipsis if needed
    if (endPage < totalPages - 1) {
      pages.push('ellipsis-right');
    }

    // Always show last page if there is more than 1 page
    if (totalPages > 1) {
      pages.push(totalPages);
    }

    return pages;
  };

  const pageNumbers = getPageNumbers();

  // Calculate showing range
  const isManualPagination = Boolean(table.options.manualPagination);
  const filteredRows = table.getFilteredRowModel().rows.length;
  const totalRows =
    isManualPagination && Number.isFinite(table.options.rowCount)
      ? table.options.rowCount
      : filteredRows;
  const currentPageRows = table.getRowModel().rows.length;
  const startCandidate = pagination.pageIndex * pagination.pageSize + 1;
  const endCandidate = pagination.pageIndex * pagination.pageSize + currentPageRows;
  const endRow = totalRows > 0 ? Math.min(endCandidate, totalRows) : 0;
  const startRow = currentPageRows > 0 ? Math.min(startCandidate, endRow) : 0;

  // Handle page size change
  const handlePageSizeChange = (value) => {
    setPageSize(Number(value));
  };

  // Handle page number click
  const handlePageClick = (page) => {
    setPageIndex(page - 1); // Convert to 0-indexed
  };

  // If no data or single page, still show the component but with limited functionality
  const hasPagination = totalPages > 1;

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between px-2 py-4">
      {/* Page Info - Left Side */}
      {showPageInfo && (
        <div className="text-sm text-muted-foreground">
          Showing <span className="font-medium">{startRow}</span> -{' '}
          <span className="font-medium">{endRow}</span> of{' '}
          <span className="font-medium">{totalRows}</span> entries
        </div>
      )}

      {/* Navigation Controls - Right Side */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        {/* Page Size Selector */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground whitespace-nowrap">Items per page:</span>
          <Select value={pagination.pageSize.toString()} onValueChange={handlePageSizeChange}>
            <SelectTrigger className="h-8 w-[70px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((size) => (
                <SelectItem key={size} value={size.toString()}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Page Navigation */}
        {hasPagination && (
          <div className="flex items-center gap-1">
            {/* First Page Button */}
            {showFirstLast && (
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setPageIndex(0)}
                disabled={!getCanPreviousPage()}
                aria-label="Go to first page"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <polyline points="11 17 6 12 11 7" />
                  <polyline points="18 17 13 12 18 7" />
                </svg>
              </Button>
            )}

            {/* Previous Page Button */}
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => previousPage()}
              disabled={!getCanPreviousPage()}
              aria-label="Go to previous page"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </Button>

            {/* Page Number Buttons */}
            <div className="flex items-center gap-1">
              {pageNumbers.map((page) => {
                if (typeof page === 'string' && page.startsWith('ellipsis')) {
                  return (
                    <span
                      key={page}
                      className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
                    >
                      ...
                    </span>
                  );
                }

                const isActive = page === currentPage;
                return (
                  <Button
                    key={page}
                    variant={isActive ? 'default' : 'outline'}
                    size="icon"
                    className={cn('h-8 w-8', isActive && 'pointer-events-none')}
                    onClick={() => handlePageClick(page)}
                    aria-label={`Go to page ${page}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {page}
                  </Button>
                );
              })}
            </div>

            {/* Next Page Button */}
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => nextPage()}
              disabled={!getCanNextPage()}
              aria-label="Go to next page"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Button>

            {/* Last Page Button */}
            {showFirstLast && (
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setPageIndex(pageCount - 1)}
                disabled={!getCanNextPage()}
                aria-label="Go to last page"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <polyline points="13 17 18 12 13 7" />
                  <polyline points="6 17 11 12 6 7" />
                </svg>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

DataTablePagination.propTypes = {
  table: PropTypes.shape({
    getState: PropTypes.func.isRequired,
    getPageCount: PropTypes.func.isRequired,
    getCanPreviousPage: PropTypes.func.isRequired,
    getCanNextPage: PropTypes.func.isRequired,
    previousPage: PropTypes.func.isRequired,
    nextPage: PropTypes.func.isRequired,
    setPageIndex: PropTypes.func.isRequired,
    setPageSize: PropTypes.func.isRequired,
    getFilteredRowModel: PropTypes.func.isRequired,
    getRowModel: PropTypes.func.isRequired,
    options: PropTypes.shape({
      manualPagination: PropTypes.bool,
      rowCount: PropTypes.number,
    }),
  }).isRequired,
  pageSizeOptions: PropTypes.arrayOf(PropTypes.number),
  showPageInfo: PropTypes.bool,
  showFirstLast: PropTypes.bool,
  maxPageButtons: PropTypes.number,
};
