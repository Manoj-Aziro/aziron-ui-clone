import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  PAGE_SIZE,
  PaginationFooter,
  SortSelect,
  normalizePagedResponse,
  pageParams,
} from '../listControls';

describe('normalizePagedResponse', () => {
  it.each([
    [
      'payload.data array with meta',
      { data: [{ id: 1 }], total: 10, page: 2, limit: 5 },
      { rows: [{ id: 1 }], meta: { total: 10, page: 2, limit: 5 } },
    ],
    [
      'top-level array payload',
      [{ id: 1 }, { id: 2 }],
      { rows: [{ id: 1 }, { id: 2 }], meta: { total: 2, page: 1, limit: PAGE_SIZE } },
    ],
    [
      'empty/non-array payload',
      { foo: 'bar' },
      { rows: [], meta: { total: 0, page: 1, limit: PAGE_SIZE } },
    ],
    ['null payload', null, { rows: [], meta: { total: 0, page: 1, limit: PAGE_SIZE } }],
  ])('%s', (_label, payload, expected) => {
    expect(normalizePagedResponse(payload)).toEqual(expected);
  });

  it('uses fallbackLimit when no limit provided', () => {
    expect(normalizePagedResponse([{ id: 1 }], 50).meta.limit).toBe(50);
  });
});

describe('pageParams', () => {
  it('builds params with trimmed search and extras', () => {
    expect(
      pageParams({
        page: 3,
        search: '  hello  ',
        status: 'active',
        sortBy: 'name',
        sortDir: 'asc',
        extra: { foo: 'bar' },
      })
    ).toEqual({
      page: 3,
      limit: PAGE_SIZE,
      q: 'hello',
      status: 'active',
      sort_by: 'name',
      sort_dir: 'asc',
      foo: 'bar',
    });
  });

  it('drops empty search and status to undefined', () => {
    const result = pageParams({ page: 1, search: '   ', status: '', sortBy: 's', sortDir: 'd' });
    expect(result.q).toBeUndefined();
    expect(result.status).toBeUndefined();
  });

  it('handles missing search/extra defaults', () => {
    const result = pageParams({ page: 1, sortBy: 's', sortDir: 'd' });
    expect(result.q).toBeUndefined();
    expect(result.page).toBe(1);
  });
});

describe('PaginationFooter', () => {
  it('renders range and disables previous on first page', () => {
    const onPageChange = vi.fn();
    render(
      <PaginationFooter meta={{ total: 100, page: 1, limit: 25 }} onPageChange={onPageChange} />
    );
    expect(screen.getByText('1-25 of 100 records')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('disables next on last page and fires previous', () => {
    const onPageChange = vi.fn();
    render(
      <PaginationFooter
        meta={{ total: 100, page: 4, limit: 25 }}
        onPageChange={onPageChange}
        label="rows"
      />
    );
    expect(screen.getByText('76-100 of 100 rows')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('handles zero total and missing meta defaults', () => {
    render(<PaginationFooter meta={{ total: 0 }} onPageChange={vi.fn()} />);
    expect(screen.getByText('0-0 of 0 records')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  });

  it('handles undefined meta', () => {
    render(<PaginationFooter onPageChange={vi.fn()} />);
    expect(screen.getByText('0-0 of 0 records')).toBeInTheDocument();
  });
});

describe('SortSelect', () => {
  it('renders options and fires onChange', () => {
    const onChange = vi.fn();
    render(
      <SortSelect
        value="a"
        onChange={onChange}
        options={[
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ]}
      />
    );
    const select = screen.getByRole('combobox');
    expect(select.value).toBe('a');
    fireEvent.change(select, { target: { value: 'b' } });
    expect(onChange).toHaveBeenCalledWith('b');
  });
});
