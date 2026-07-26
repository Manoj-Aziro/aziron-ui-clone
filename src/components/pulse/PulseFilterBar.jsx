import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  GitBranch,
  LayoutGrid,
  List as ListIcon,
  Maximize2,
  Minimize2,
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { ITEM_TYPE_FILTERS, SEVERITY_OPTIONS, STATUS_OPTIONS } from '@/lib/pulse/format';
import { emptyFilters } from '@/lib/pulse/filters';

const NO_REPOS_VALUE = '__pulse_no_repos_selected__';

function MultiSelect({
  label,
  icon: Icon,
  options,
  selected,
  onToggle,
  onClear,
  onSelectNone,
  noneSelected = false,
  allWhenEmpty = false,
  allLabel = 'All',
  searchable = false,
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const count = noneSelected ? 0 : selected.size;
  const allActive = !noneSelected && allWhenEmpty && count === 0 && options.length > 0;
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(query));
  }, [options, q]);
  const triggerLabel = noneSelected ? label : allActive ? allLabel : label;
  const badgeLabel = noneSelected ? '0' : allActive ? 'All' : count > 0 ? count : null;
  const summary = allWhenEmpty
    ? noneSelected
      ? `No ${label.toLowerCase()} selected`
      : allActive
        ? `All ${options.length} ${label.toLowerCase()} included`
        : `${count} of ${options.length} ${label.toLowerCase()} selected`
    : null;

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
          {triggerLabel}
          {badgeLabel ? (
            <Badge variant="secondary" className="ml-0.5 px-1.5">
              {badgeLabel}
            </Badge>
          ) : null}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(28rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <div className="min-w-0">
            <div className="text-sm font-medium">{label}</div>
            {summary ? <div className="text-xs text-muted-foreground">{summary}</div> : null}
          </div>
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
          {allWhenEmpty && options.length > 0 ? (
            <button
              type="button"
              onClick={allActive ? onSelectNone : onClear}
              aria-pressed={allActive}
              className="mb-1 flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
            >
              <span
                className={cn(
                  'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                  allActive ? 'border-primary bg-primary text-primary-foreground' : 'border-input'
                )}
              >
                {allActive ? <Check className="h-3 w-3" /> : null}
              </span>
              <span className="min-w-0 flex-1 whitespace-normal break-words font-medium leading-snug">
                {allLabel}
              </span>
            </button>
          ) : null}
          {filtered.length === 0 ? (
            <div className="px-2 py-6 text-center text-xs text-muted-foreground">
              {options.length === 0 ? 'No options' : 'No matches'}
            </div>
          ) : (
            filtered.map((opt) => {
              const active = !noneSelected && (allActive || selected.has(opt.value));
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onToggle(opt.value)}
                  aria-pressed={active}
                  className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                      active ? 'border-primary bg-primary text-primary-foreground' : 'border-input'
                    )}
                  >
                    {active ? <Check className="h-3 w-3" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                    {opt.label}
                  </span>
                  {opt.meta ? (
                    <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                      {opt.meta}
                    </span>
                  ) : null}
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
  showLaneControls = false,
  onExpandVisible,
  onCollapseVisible,
  total,
}) {
  const repoOptionValues = useMemo(
    () => repoOptions.map((repo) => repo.value || repo),
    [repoOptions]
  );
  const noReposSelected = filters.repos?.has(NO_REPOS_VALUE);

  const toggleSet = (key, value) =>
    setFilters((current) => {
      const next = new Set(current[key]);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return { ...current, [key]: next };
    });

  const toggleRepo = (value) =>
    setFilters((current) => {
      const currentRepos = current.repos || new Set();
      if (currentRepos.has(NO_REPOS_VALUE)) {
        return { ...current, repos: new Set([value]) };
      }

      const next =
        currentRepos.size === 0
          ? new Set(repoOptionValues.filter((repo) => repo !== value))
          : new Set(currentRepos);

      if (currentRepos.size > 0) {
        if (next.has(value)) next.delete(value);
        else next.add(value);
      }

      return {
        ...current,
        repos:
          next.size === repoOptionValues.length
            ? new Set()
            : next.size === 0
              ? new Set([NO_REPOS_VALUE])
              : next,
      };
    });

  const repoChips = noReposSelected
    ? [
        {
          key: 'repo:none',
          label: 'No repositories',
          onRemove: () => setFilters((f) => ({ ...f, repos: new Set() })),
        },
      ]
    : [...filters.repos].map((r) => ({
        key: `repo:${r}`,
        label: r,
        onRemove: () => toggleSet('repos', r),
      }));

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
    ...repoChips,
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
          options={repoOptions.map((repo) =>
            typeof repo === 'string' ? { value: repo, label: repo } : repo
          )}
          selected={filters.repos}
          onToggle={toggleRepo}
          onClear={() => setFilters((f) => ({ ...f, repos: new Set() }))}
          onSelectNone={() => setFilters((f) => ({ ...f, repos: new Set([NO_REPOS_VALUE]) }))}
          noneSelected={noReposSelected}
          allWhenEmpty
          allLabel="All repositories"
          searchable
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1 lg:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.q}
            onChange={(event) => setFilters((f) => ({ ...f, q: event.target.value }))}
            placeholder="Search title, repo, author…"
            className="h-9 w-full pl-8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
        </div>

        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <span className="shrink-0 text-xs text-muted-foreground">
            {shown}
            {typeof total === 'number' && total !== shown ? ` / ${total}` : ''} items
          </span>
          <div className="flex overflow-hidden rounded-md border bg-background">
            <button
              type="button"
              onClick={() => onViewChange('board')}
              className={cn(
                'flex h-8 items-center gap-1 px-2.5 text-xs',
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
                'flex h-8 items-center gap-1 border-l px-2.5 text-xs',
                view === 'list' ? 'bg-muted font-medium' : 'text-muted-foreground hover:bg-muted/50'
              )}
            >
              <ListIcon className="h-3.5 w-3.5" /> List
            </button>
          </div>
          {showLaneControls ? (
            <TooltipProvider delayDuration={150}>
              <div
                className="flex overflow-hidden rounded-md border bg-background"
                aria-label="Repo lane controls"
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={onExpandVisible}
                      className="flex h-8 w-8 items-center justify-center text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                      aria-label="Expand visible repo lanes"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Expand visible repo lanes</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={onCollapseVisible}
                      className="flex h-8 w-8 items-center justify-center border-l text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                      aria-label="Collapse visible repo lanes"
                    >
                      <Minimize2 className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Collapse visible repo lanes</TooltipContent>
                </Tooltip>
              </div>
            </TooltipProvider>
          ) : null}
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
