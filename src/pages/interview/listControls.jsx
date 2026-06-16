import { Button } from '@/components/ui/button';

export const PAGE_SIZE = 25;

export function normalizePagedResponse(payload, fallbackLimit = PAGE_SIZE) {
  const rows = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : [];
  return {
    rows,
    meta: {
      total: Number(payload?.total ?? rows.length),
      page: Number(payload?.page ?? 1),
      limit: Number(payload?.limit ?? fallbackLimit),
    },
  };
}

export function pageParams({ page, search, status, sortBy, sortDir, extra = {} }) {
  return {
    page,
    limit: PAGE_SIZE,
    q: search?.trim() || undefined,
    status: status || undefined,
    sort_by: sortBy,
    sort_dir: sortDir,
    ...extra,
  };
}

export function PaginationFooter({ meta, onPageChange, label = 'records' }) {
  const total = meta?.total || 0;
  const page = meta?.page || 1;
  const limit = meta?.limit || PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
      <span>
        {start}-{end} of {total} {label}
      </span>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
        >
          Previous
        </Button>
        <span>
          Page {page} of {totalPages}
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export function SortSelect({ value, onChange, options }) {
  return (
    <select
      className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
