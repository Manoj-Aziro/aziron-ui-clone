import PropTypes from 'prop-types';

import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/paginate';
import { cn } from '@/lib/utils';

export function TablePagination({ currentPage, totalPages, totalItems, onPageChange }) {
  if (totalPages <= 1) return null;

  const employeeSuffix = totalItems === 1 ? '' : 's';

  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-2.5">
      <p className="text-[11px] text-muted-foreground">
        {totalItems} employee{employeeSuffix} · page {currentPage} of {totalPages}
      </p>
      <Pagination className="w-auto mx-0">
        <PaginationContent className="gap-0.5">
          <PaginationItem>
            <PaginationPrevious
              onClick={(e) => {
                e.preventDefault();
                onPageChange(Math.max(1, currentPage - 1));
              }}
              className={cn(
                'h-7 text-xs cursor-pointer',
                currentPage === 1 && 'pointer-events-none opacity-40'
              )}
              aria-disabled={currentPage === 1}
              text="Prev"
            />
          </PaginationItem>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
            <PaginationItem key={pg}>
              <PaginationLink
                isActive={pg === currentPage}
                onClick={(e) => {
                  e.preventDefault();
                  onPageChange(pg);
                }}
                className="h-7 w-7 text-xs cursor-pointer"
              >
                {pg}
              </PaginationLink>
            </PaginationItem>
          ))}
          <PaginationItem>
            <PaginationNext
              onClick={(e) => {
                e.preventDefault();
                onPageChange(Math.min(totalPages, currentPage + 1));
              }}
              className={cn(
                'h-7 text-xs cursor-pointer',
                currentPage === totalPages && 'pointer-events-none opacity-40'
              )}
              aria-disabled={currentPage === totalPages}
              text="Next"
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}

TablePagination.propTypes = {
  currentPage: PropTypes.number.isRequired,
  totalPages: PropTypes.number.isRequired,
  totalItems: PropTypes.number.isRequired,
  onPageChange: PropTypes.func.isRequired,
};
