import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import {
  PAGE_SIZE,
  normalizePagedResponse,
  pageParams,
  PaginationFooter,
  SortSelect,
} from '@/pages/interview/listControls';

describe('listControls — constants', () => {
  it('exports PAGE_SIZE = 25', () => {
    expect(PAGE_SIZE).toBe(25);
  });
});

describe('normalizePagedResponse', () => {
  it('reads rows from payload.data and meta from payload fields', () => {
    const payload = {
      data: [{ id: 1 }, { id: 2 }],
      total: 50,
      page: 3,
      limit: 10,
    };
    const result = normalizePagedResponse(payload);
    expect(result.rows).toEqual([{ id: 1 }, { id: 2 }]);
    expect(result.meta).toEqual({ total: 50, page: 3, limit: 10 });
  });

  it('treats a bare array payload as rows', () => {
    const payload = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const result = normalizePagedResponse(payload);
    expect(result.rows).toEqual(payload);
    // total falls back to rows.length, page to 1, limit to PAGE_SIZE
    expect(result.meta).toEqual({ total: 3, page: 1, limit: PAGE_SIZE });
  });

  it('falls back to empty rows and default meta for null/undefined payload', () => {
    const result = normalizePagedResponse(undefined);
    expect(result.rows).toEqual([]);
    expect(result.meta).toEqual({ total: 0, page: 1, limit: PAGE_SIZE });
  });

  it('falls back to empty rows for an object without data array', () => {
    const result = normalizePagedResponse({ foo: 'bar' });
    expect(result.rows).toEqual([]);
    expect(result.meta.total).toBe(0);
  });

  it('honors a custom fallbackLimit when limit is absent', () => {
    const result = normalizePagedResponse({ data: [{ id: 1 }] }, 100);
    expect(result.meta.limit).toBe(100);
    expect(result.meta.total).toBe(1);
    expect(result.meta.page).toBe(1);
  });

  it('coerces string meta values to numbers', () => {
    const result = normalizePagedResponse({
      data: [{ id: 1 }],
      total: '7',
      page: '2',
      limit: '5',
    });
    expect(result.meta).toEqual({ total: 7, page: 2, limit: 5 });
  });
});

describe('pageParams', () => {
  it('builds full params and trims search', () => {
    const params = pageParams({
      page: 2,
      search: '  hello  ',
      status: 'active',
      sortBy: 'name',
      sortDir: 'asc',
    });
    expect(params).toEqual({
      page: 2,
      limit: PAGE_SIZE,
      q: 'hello',
      status: 'active',
      sort_by: 'name',
      sort_dir: 'asc',
    });
  });

  it('omits q and status when search is whitespace/empty and status falsy', () => {
    const params = pageParams({
      page: 1,
      search: '   ',
      status: '',
      sortBy: 'created_at',
      sortDir: 'desc',
    });
    expect(params.q).toBeUndefined();
    expect(params.status).toBeUndefined();
    expect(params.sort_by).toBe('created_at');
    expect(params.sort_dir).toBe('desc');
  });

  it('handles undefined search without throwing', () => {
    const params = pageParams({ page: 1, sortBy: 'x', sortDir: 'asc' });
    expect(params.q).toBeUndefined();
    expect(params.status).toBeUndefined();
    expect(params.page).toBe(1);
    expect(params.limit).toBe(PAGE_SIZE);
  });

  it('merges extra fields into the params', () => {
    const params = pageParams({
      page: 1,
      search: 'abc',
      status: 'done',
      sortBy: 'name',
      sortDir: 'asc',
      extra: { team_id: 9, custom: true },
    });
    expect(params.team_id).toBe(9);
    expect(params.custom).toBe(true);
    expect(params.q).toBe('abc');
  });
});

describe('PaginationFooter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders range, total, default label and page summary', () => {
    const onPageChange = vi.fn();
    render(
      <PaginationFooter meta={{ total: 50, page: 2, limit: 25 }} onPageChange={onPageChange} />
    );
    // start = (2-1)*25 + 1 = 26, end = min(50, 50) = 50
    expect(screen.getByText('26-50 of 50 records')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
  });

  it('uses a custom label when provided', () => {
    render(
      <PaginationFooter
        meta={{ total: 10, page: 1, limit: 25 }}
        onPageChange={vi.fn()}
        label="candidates"
      />
    );
    expect(screen.getByText('1-10 of 10 candidates')).toBeInTheDocument();
  });

  it('shows 0-0 range when there are no records and disables both buttons', () => {
    render(<PaginationFooter meta={{ total: 0, page: 1, limit: 25 }} onPageChange={vi.fn()} />);
    expect(screen.getByText('0-0 of 0 records')).toBeInTheDocument();
    // totalPages = max(1, ceil(0/25)) = 1, so Previous & Next disabled
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('falls back to defaults when meta is missing', () => {
    render(<PaginationFooter onPageChange={vi.fn()} />);
    // total 0, page 1, limit PAGE_SIZE -> 0-0 of 0
    expect(screen.getByText('0-0 of 0 records')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  });

  it('disables Previous on the first page and enables Next', () => {
    render(<PaginationFooter meta={{ total: 100, page: 1, limit: 25 }} onPageChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).not.toBeDisabled();
  });

  it('disables Next on the last page and enables Previous', () => {
    render(<PaginationFooter meta={{ total: 100, page: 4, limit: 25 }} onPageChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Previous' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('calls onPageChange with page-1 on Previous and page+1 on Next', () => {
    const onPageChange = vi.fn();
    render(
      <PaginationFooter meta={{ total: 100, page: 2, limit: 25 }} onPageChange={onPageChange} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });
});

describe('SortSelect', () => {
  const options = [
    { value: 'newest', label: 'Newest' },
    { value: 'oldest', label: 'Oldest' },
  ];

  it('renders all options and reflects the current value', () => {
    render(<SortSelect value="oldest" onChange={vi.fn()} options={options} />);
    const select = screen.getByRole('combobox');
    expect(select).toHaveValue('oldest');
    const opts = within(select).getAllByRole('option');
    expect(opts).toHaveLength(2);
    expect(opts[0]).toHaveTextContent('Newest');
    expect(opts[1]).toHaveTextContent('Oldest');
  });

  it('calls onChange with the selected option value', () => {
    const onChange = vi.fn();
    render(<SortSelect value="newest" onChange={onChange} options={options} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'oldest' } });
    expect(onChange).toHaveBeenCalledWith('oldest');
  });

  it('renders with an empty options list', () => {
    render(<SortSelect value="" onChange={vi.fn()} options={[]} />);
    const select = screen.getByRole('combobox');
    expect(within(select).queryAllByRole('option')).toHaveLength(0);
  });
});
