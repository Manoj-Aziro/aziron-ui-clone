import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '../paginate';

describe('paginate (Pagination primitives)', () => {
  it('renders a full pagination composition', () => {
    render(
      <Pagination className="nav">
        <PaginationContent className="list">
          <PaginationItem>
            <PaginationPrevious href="#prev" />
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#1">1</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#2" isActive>
              2
            </PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationEllipsis className="ellipsis" />
          </PaginationItem>
          <PaginationItem>
            <PaginationNext href="#next" />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    );
    expect(screen.getByRole('navigation', { name: 'pagination' })).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByLabelText('Go to previous page')).toBeInTheDocument();
    expect(screen.getByLabelText('Go to next page')).toBeInTheDocument();
  });

  it('renders previous/next with custom text', () => {
    render(
      <Pagination>
        <PaginationContent>
          <PaginationPrevious text="Back" className="p" />
          <PaginationNext text="Forward" className="n" />
        </PaginationContent>
      </Pagination>
    );
    expect(screen.getByText('Back')).toBeInTheDocument();
    expect(screen.getByText('Forward')).toBeInTheDocument();
  });

  it('renders inactive link without aria-current', () => {
    const { container } = render(<PaginationLink href="#x">X</PaginationLink>);
    expect(screen.getByText('X')).toBeInTheDocument();
    const anchor = container.querySelector('[data-slot="pagination-link"]');
    expect(anchor).not.toHaveAttribute('aria-current');
  });
});
