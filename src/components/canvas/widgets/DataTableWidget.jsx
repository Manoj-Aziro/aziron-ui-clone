import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

function normalizeColumns(rawColumns, sampleRow) {
  if (Array.isArray(rawColumns) && rawColumns.length) {
    return rawColumns.map((col) =>
      typeof col === 'string'
        ? { key: col, label: col, format: undefined }
        : { key: col.key, label: col.label ?? col.key, format: col.format }
    );
  }
  return Object.keys(sampleRow || {}).map((key) => ({ key, label: key, format: undefined }));
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function formatCell(value, format) {
  if (value == null || value === '') return '';
  const num = Number(value);
  const numeric = value !== '' && Number.isFinite(num) && typeof value !== 'boolean';
  if (format === '$' && numeric) {
    return `$${num.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }
  if (format === '%' && numeric) {
    return `${num.toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
  }
  if (isFiniteNumber(value) || (numeric && /^-?\d*\.?\d+$/.test(String(value).trim()))) {
    return num.toLocaleString();
  }
  return String(value);
}

function compareValues(a, b) {
  const na = Number(a);
  const nb = Number(b);
  const bothNumeric =
    a != null && b != null && a !== '' && b !== '' && Number.isFinite(na) && Number.isFinite(nb);
  if (bothNumeric) return na - nb;
  return String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });
}

export default function DataTableWidget({ widget, rows }) {
  const cfg = widget.config || {};
  const data = Array.isArray(rows) ? rows : widget.data || [];

  const columns = useMemo(() => normalizeColumns(cfg.columns, data[0]), [cfg.columns, data]);
  const searchable = !!cfg.searchable;
  const sortable = !!cfg.sortable;
  const pageSize = Number(cfg.pageSize) > 0 ? Number(cfg.pageSize) : 8;

  const [query, setQuery] = useState('');
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    if (!searchable || !query.trim()) return data;
    const q = query.trim().toLowerCase();
    return data.filter((row) =>
      columns.some((col) =>
        String(row?.[col.key] ?? '')
          .toLowerCase()
          .includes(q)
      )
    );
  }, [data, columns, searchable, query]);

  const sorted = useMemo(() => {
    if (!sortable || !sortCol) return filtered;
    const copy = filtered.slice();
    copy.sort((ra, rb) => {
      const cmp = compareValues(ra?.[sortCol], rb?.[sortCol]);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filtered, sortable, sortCol, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const paged = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const paginated = sorted.length > pageSize;

  if (!columns.length || !data.length) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-slate-400">No data</div>
    );
  }

  function onSearch(value) {
    setQuery(value);
    setPage(0);
  }

  function onSort(key) {
    if (!sortable) return;
    if (sortCol === key) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(key);
      setSortDir('asc');
    }
    setPage(0);
  }

  return (
    <div className="flex flex-col gap-3">
      {searchable ? (
        <Input
          type="search"
          value={query}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search…"
          className="h-8 max-w-xs text-xs"
          aria-label="Search table"
        />
      ) : null}

      <div className="max-h-72 overflow-auto rounded-md border border-slate-200">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-white">
            <TableRow>
              {columns.map((col) => {
                const active = sortable && sortCol === col.key;
                return (
                  <TableHead
                    key={col.key}
                    aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className={
                      sortable
                        ? 'cursor-pointer select-none whitespace-nowrap'
                        : 'whitespace-nowrap'
                    }
                    onClick={sortable ? () => onSort(col.key) : undefined}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      {active ? (
                        <span aria-hidden className="text-slate-900">
                          {sortDir === 'asc' ? '▲' : '▼'}
                        </span>
                      ) : null}
                    </span>
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.map((row, i) => (
              <TableRow key={safePage * pageSize + i}>
                {columns.map((col) => (
                  <TableCell key={col.key} className="whitespace-nowrap text-slate-900">
                    {formatCell(row?.[col.key], col.format)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {paginated ? (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            page {safePage + 1} of {pageCount}
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={safePage <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Prev
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
