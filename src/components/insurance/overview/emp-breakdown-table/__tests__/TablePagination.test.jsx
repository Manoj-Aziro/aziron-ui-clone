import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { TablePagination } from '../TablePagination';

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

vi.mock('@/components/ui/paginate', () => ({
  Pagination: ({ children, className }) => <nav className={className}>{children}</nav>,
  PaginationContent: ({ children, className }) => <ul className={className}>{children}</ul>,
  PaginationItem: ({ children }) => <li>{children}</li>,
  PaginationLink: ({ children, isActive, onClick, className }) => (
    <a
      data-testid={`page-link-${children}`}
      data-active={isActive}
      onClick={onClick}
      className={className}
    >
      {children}
    </a>
  ),
  PaginationPrevious: ({ onClick, className, 'aria-disabled': ariaDisabled, text }) => (
    <a
      data-testid="pagination-prev"
      onClick={onClick}
      className={className}
      aria-disabled={ariaDisabled}
    >
      {text}
    </a>
  ),
  PaginationNext: ({ onClick, className, 'aria-disabled': ariaDisabled, text }) => (
    <a
      data-testid="pagination-next"
      onClick={onClick}
      className={className}
      aria-disabled={ariaDisabled}
    >
      {text}
    </a>
  ),
}));

describe('TablePagination', () => {
  it('returns null when totalPages is 1', () => {
    const { container } = render(
      <TablePagination currentPage={1} totalPages={1} totalItems={5} onPageChange={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('returns null when totalPages is 0', () => {
    const { container } = render(
      <TablePagination currentPage={1} totalPages={0} totalItems={0} onPageChange={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders pagination when totalPages > 1', () => {
    render(
      <TablePagination currentPage={1} totalPages={3} totalItems={15} onPageChange={vi.fn()} />
    );
    expect(screen.getByTestId('pagination-prev')).toBeInTheDocument();
    expect(screen.getByTestId('pagination-next')).toBeInTheDocument();
  });

  it('shows item count and page info text', () => {
    render(
      <TablePagination currentPage={2} totalPages={3} totalItems={15} onPageChange={vi.fn()} />
    );
    expect(screen.getByText('15 employees · page 2 of 3')).toBeInTheDocument();
  });

  it('shows singular "employee" when totalItems is 1', () => {
    render(
      <TablePagination currentPage={1} totalPages={2} totalItems={1} onPageChange={vi.fn()} />
    );
    expect(screen.getByText('1 employee · page 1 of 2')).toBeInTheDocument();
  });

  it('renders a link for each page number', () => {
    render(
      <TablePagination currentPage={1} totalPages={3} totalItems={15} onPageChange={vi.fn()} />
    );
    expect(screen.getByTestId('page-link-1')).toBeInTheDocument();
    expect(screen.getByTestId('page-link-2')).toBeInTheDocument();
    expect(screen.getByTestId('page-link-3')).toBeInTheDocument();
  });

  it('marks the current page link as active', () => {
    render(
      <TablePagination currentPage={2} totalPages={3} totalItems={15} onPageChange={vi.fn()} />
    );
    expect(screen.getByTestId('page-link-2')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('page-link-1')).toHaveAttribute('data-active', 'false');
  });

  it('calls onPageChange with correct page when a page link is clicked', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <TablePagination currentPage={1} totalPages={3} totalItems={15} onPageChange={onPageChange} />
    );
    await user.click(screen.getByTestId('page-link-3'));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('calls onPageChange with next page when Next is clicked', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <TablePagination currentPage={1} totalPages={3} totalItems={15} onPageChange={onPageChange} />
    );
    await user.click(screen.getByTestId('pagination-next'));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('calls onPageChange with previous page when Prev is clicked', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <TablePagination currentPage={2} totalPages={3} totalItems={15} onPageChange={onPageChange} />
    );
    await user.click(screen.getByTestId('pagination-prev'));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('prev button is aria-disabled on page 1', () => {
    render(
      <TablePagination currentPage={1} totalPages={3} totalItems={15} onPageChange={vi.fn()} />
    );
    expect(screen.getByTestId('pagination-prev')).toHaveAttribute('aria-disabled', 'true');
  });

  it('next button is aria-disabled on last page', () => {
    render(
      <TablePagination currentPage={3} totalPages={3} totalItems={15} onPageChange={vi.fn()} />
    );
    expect(screen.getByTestId('pagination-next')).toHaveAttribute('aria-disabled', 'true');
  });

  it('does not go below page 1 when Prev is clicked on first page', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <TablePagination currentPage={1} totalPages={3} totalItems={15} onPageChange={onPageChange} />
    );
    await user.click(screen.getByTestId('pagination-prev'));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });
});
