import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Layers, Plus, Search } from 'lucide-react';

import { cn } from '@/lib/utils';
import {
  workstationDisplayName,
  workstationLabels,
  workstationSummary,
} from '@/pages/Signal/hooks/useSignalWorkstations';

// WorkstationBar — the hybrid workstation switcher ported from the vanilla renderWsBar():
// up to 3 recent chips (active always shown, with a label chip + summary line + an
// ACTIVE / WIP badge) plus an "All · N ▾" searchable dropdown with keyboard nav,
// "+ New workstation" and "Manage workstations…". No shared state with the page beyond
// the workstation list — a pure presentational switcher.

function LabelChip({ k, v }) {
  return (
    <span className="inline-flex items-center rounded border border-border bg-muted/50 px-1.5 font-mono text-[10px] leading-[1.6] text-muted-foreground">
      <span className="text-muted-foreground/70">{k}:</span>
      {v}
    </span>
  );
}

function orderByRecent(workstations, recent) {
  return [...workstations].sort((a, b) => {
    const ia = recent.indexOf(a.id);
    const ib = recent.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
}

export default function WorkstationBar({
  workstations,
  active,
  recent,
  onSwitch,
  onNew,
  onManage,
  trailing,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState(0);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  const ordered = useMemo(() => orderByRecent(workstations, recent), [workstations, recent]);

  // Chip set: up to 3 recent; the active workstation is always included.
  const chips = useMemo(() => {
    let top = ordered.slice(0, 3);
    if (!top.some((w) => w.id === active)) {
      const act = workstations.find((w) => w.id === active);
      if (act) top = top.slice(0, 2).concat(act);
    }
    return top;
  }, [ordered, workstations, active]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ordered;
    return ordered.filter((w) => {
      const hay = (
        w.name +
        ' ' +
        Object.entries(w.labels || {})
          .map(([k, v]) => `${k}:${v} ${v}`)
          .join(' ')
      ).toLowerCase();
      return q.split(/\s+/).every((t) => hay.includes(t));
    });
  }, [ordered, query]);

  // Clamp the highlighted index to the current filtered length at read time,
  // rather than syncing it back through an effect.
  const activeSel = filtered.length ? Math.min(sel, filtered.length - 1) : 0;

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const openDrop = () => {
    setOpen(true);
    setQuery('');
    setSel(0);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const pick = (id) => {
    setOpen(false);
    onSwitch(id);
  };

  const onKeyDown = (e) => {
    const n = filtered.length;
    if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (n) setSel((s) => (s + 1) % n);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (n) setSel((s) => (s - 1 + n) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const w = filtered[activeSel];
      if (w) pick(w.id);
    }
  };

  return (
    <nav
      aria-label="Workstations"
      className="flex flex-wrap items-stretch gap-2.5 rounded-xl border border-border bg-muted/30 px-3 py-2.5"
    >
      <span className="self-center text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
        Workstation
      </span>

      {chips.map((w) => {
        const on = w.id === active;
        // Only a localStorage draft that never reached the server is flagged; a
        // real server-persisted workstation is first-class (no badge).
        const local = Boolean(w.local);
        const first = Object.entries(w.labels || {})[0];
        return (
          <button
            key={w.id}
            type="button"
            aria-pressed={on}
            onClick={() => onSwitch(w.id)}
            title={`Switch to workstation ${workstationDisplayName(w)}`}
            className={cn(
              'flex min-w-[205px] flex-col gap-0.5 rounded-[11px] border px-3 py-1.5 text-left transition-colors',
              on ? 'border-primary bg-primary/10' : 'border-border bg-card hover:border-primary/60'
            )}
          >
            <span className="flex items-center gap-1.5">
              <span className="text-[13px] font-bold text-foreground">
                {workstationDisplayName(w)}
              </span>
              {first ? <LabelChip k={first[0]} v={first[1]} /> : null}
              {on ? (
                <span className="ml-auto rounded border border-primary bg-primary/15 px-1.5 py-px text-[9.5px] font-bold tracking-[0.08em] text-primary">
                  ACTIVE
                </span>
              ) : local ? (
                <span className="ml-auto rounded border border-warning bg-warning/15 px-1.5 py-px text-[9.5px] font-bold tracking-[0.08em] text-warning">
                  local
                </span>
              ) : null}
            </span>
            <span className="text-[11px] text-muted-foreground">{workstationSummary(w)}</span>
          </button>
        );
      })}

      <div ref={wrapRef} className="relative self-center">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => (open ? setOpen(false) : openDrop())}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-[11px] border px-3.5 py-2.5 text-[12.5px] font-semibold transition-colors',
            open
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-border bg-card text-muted-foreground hover:border-primary/60 hover:text-primary'
          )}
        >
          All · <span className="font-mono tabular-nums">{workstations.length}</span>
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        </button>

        {open ? (
          <div
            role="dialog"
            aria-label="Switch workstation"
            className="absolute left-0 top-[calc(100%+6px)] z-50 flex w-[410px] max-w-[92vw] flex-col overflow-hidden rounded-xl border border-border bg-popover shadow-xl"
          >
            <div className="flex items-center gap-2 border-b border-border p-2.5">
              <div className="flex flex-1 items-center gap-2 rounded-lg border border-border bg-muted/50 px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  placeholder="Find a workstation — name or label…"
                  aria-label="Find a workstation"
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSel(0);
                  }}
                  onKeyDown={onKeyDown}
                  className="w-full min-w-0 bg-transparent text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground"
                />
              </div>
            </div>

            <div
              role="listbox"
              aria-label="Workstations"
              className="max-h-[330px] overflow-y-auto p-1.5"
            >
              {query ? null : (
                <div className="px-2 pb-1 pt-1.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                  Recent first
                </div>
              )}
              {filtered.length ? (
                filtered.map((w, i) => (
                  <button
                    key={w.id}
                    type="button"
                    role="option"
                    aria-selected={w.id === active}
                    onMouseEnter={() => setSel(i)}
                    onClick={() => pick(w.id)}
                    className={cn(
                      'flex w-full flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors',
                      i === activeSel ? 'border-border bg-muted/60' : 'border-transparent',
                      w.id === active ? 'border-primary bg-primary/10' : ''
                    )}
                  >
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[12.5px] font-semibold text-foreground">
                        {workstationDisplayName(w)}
                      </span>
                      {workstationLabels(w.labels, 3).map(([k, v]) => (
                        <LabelChip key={k} k={k} v={v} />
                      ))}
                      {w.id === active ? (
                        <span className="ml-auto flex items-center gap-1 whitespace-nowrap text-[10.5px] font-bold text-primary">
                          <Check className="h-3 w-3" /> active
                        </span>
                      ) : null}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {workstationSummary(w)}
                    </span>
                  </button>
                ))
              ) : (
                <div className="px-3 py-4 text-center text-[12px] text-muted-foreground">
                  No workstations match “{query}”.
                </div>
              )}
            </div>

            <div className="flex flex-col border-t border-border p-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNew();
                }}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-muted-foreground hover:bg-muted/60 hover:text-primary"
              >
                <Plus className="h-3.5 w-3.5" /> New workstation
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onManage();
                }}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-muted-foreground hover:bg-muted/60 hover:text-primary"
              >
                <Layers className="h-3.5 w-3.5" /> Manage workstations…
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {trailing ? <div className="ml-auto self-center">{trailing}</div> : null}
    </nav>
  );
}
