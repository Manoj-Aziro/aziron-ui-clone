import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  GitBranch,
  LayoutGrid,
  List as ListIcon,
  Search,
  ShieldAlert,
  Tag,
  X,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { ITEM_TYPE_FILTERS, SEVERITY_OPTIONS, STATUS_OPTIONS } from '@/lib/pulse/format';

const emptyFilters = () => ({
  type: 'all',
  repos: new Set(),
  statuses: new Set(),
  severities: new Set(),
  q: '',
});

function MultiSelect({
  label,
  icon: Icon,
  options,
  selected,
  onToggle,
  onClear,
  searchable = false,
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const count = selected.size;
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(query));
  }, [options, q]);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQ('');
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          {Icon ? <Icon className="h-4 w-4 opacity-70" /> : null}
          {label}
          {count > 0 ? (
            <Badge variant="secondary" className="ml-0.5 px-1.5">
              {count}
            </Badge>
          ) : null}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <span className="text-sm font-medium">{label}</span>
          {count > 0 ? (
            <button
              type="button"
              onClick={onClear}
              className="text-xs text-primary underline-offset-4 hover:underline"
            >
              Clear ({count})
            </button>
          ) : null}
        </div>
        {searchable ? (
          <div className="border-b p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder={`Search ${label.toLowerCase()}…`}
                className="h-8 pl-8 text-sm"
              />
            </div>
          </div>
        ) : null}
        <div className="max-h-64 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div className="px-2 py-6 text-center text-xs text-muted-foreground">
              {options.length === 0 ? 'No options' : 'No matches'}
            </div>
          ) : (
            filtered.map((opt) => {
              const active = selected.has(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onToggle(opt.value)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <span
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                      active ? 'border-primary bg-primary text-primary-foreground' : 'border-input'
                    )}
                  >
                    {active ? <Check className="h-3 w-3" /> : null}
                  </span>
                  <span className="truncate" title={opt.label}>
                    {opt.label}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function PulseFilterBar({
  filters,
  setFilters,
  repoOptions = [],
  view,
  onViewChange,
  shown,
  total,
}) {
  const toggleSet = (key, value) =>
    setFilters((current) => {
      const next = new Set(current[key]);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return { ...current, [key]: next };
    });

  const chips = [
    ...(filters.type !== 'all'
      ? [
          {
            key: 'type',
            label: ITEM_TYPE_FILTERS.find((t) => t.value === filters.type)?.label || filters.type,
            onRemove: () => setFilters((f) => ({ ...f, type: 'all' })),
          },
        ]
      : []),
    ...[...filters.repos].map((r) => ({
      key: `repo:${r}`,
      label: r,
      onRemove: () => toggleSet('repos', r),
    })),
    ...[...filters.statuses].map((s) => ({
      key: `status:${s}`,
      label: s,
      onRemove: () => toggleSet('statuses', s),
    })),
    ...[...filters.severities].map((s) => ({
      key: `sev:${s}`,
      label: s,
      onRemove: () => toggleSet('severities', s),
    })),
    ...(filters.q
      ? [
          {
            key: 'q',
            label: `“${filters.q}”`,
            onRemove: () => setFilters((f) => ({ ...f, q: '' })),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs
          value={filters.type}
          onValueChange={(value) => setFilters((f) => ({ ...f, type: value }))}
        >
          <TabsList>
            {ITEM_TYPE_FILTERS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <MultiSelect
          label="Repos"
          icon={GitBranch}
          options={repoOptions.map((r) => ({ value: r, label: r }))}
          selected={filters.repos}
          onToggle={(v) => toggleSet('repos', v)}
          onClear={() => setFilters((f) => ({ ...f, repos: new Set() }))}
          searchable
        />
        <MultiSelect
          label="Status"
          icon={Tag}
          options={STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
          selected={filters.statuses}
          onToggle={(v) => toggleSet('statuses', v)}
          onClear={() => setFilters((f) => ({ ...f, statuses: new Set() }))}
        />
        <MultiSelect
          label="Severity"
          icon={ShieldAlert}
          options={SEVERITY_OPTIONS.map((s) => ({ value: s, label: s }))}
          selected={filters.severities}
          onToggle={(v) => toggleSet('severities', v)}
          onClear={() => setFilters((f) => ({ ...f, severities: new Set() }))}
        />

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.q}
            onChange={(event) => setFilters((f) => ({ ...f, q: event.target.value }))}
            placeholder="Search title, repo, author…"
            className="h-9 w-56 pl-8"
          />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {shown}
            {typeof total === 'number' && total !== shown ? ` / ${total}` : ''} items
          </span>
          <div className="flex overflow-hidden rounded-md border">
            <button
              type="button"
              onClick={() => onViewChange('board')}
              className={cn(
                'flex items-center gap-1 px-2.5 py-1.5 text-xs',
                view === 'board'
                  ? 'bg-muted font-medium'
                  : 'text-muted-foreground hover:bg-muted/50'
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => onViewChange('list')}
              className={cn(
                'flex items-center gap-1 border-l px-2.5 py-1.5 text-xs',
                view === 'list' ? 'bg-muted font-medium' : 'text-muted-foreground hover:bg-muted/50'
              )}
            >
              <ListIcon className="h-3.5 w-3.5" /> List
            </button>
          </div>
        </div>
      </div>

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onRemove}
              className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted"
            >
              {chip.label}
              <X className="h-3 w-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFilters(emptyFilters())}
            className="text-xs text-primary underline-offset-4 hover:underline"
          >
            Clear all
          </button>
        </div>
      ) : null}
    </div>
  );
}

export { emptyFilters };
