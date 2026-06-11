import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Segmented filter control (self-surface). Renders its own Card with an optional
// label and a wrap row of toggle Buttons — one per option. It is a FILTER SOURCE:
// clicking an option calls onSelectRegion(value) and the host cross-filters the
// dashboard. The active option (String(selected) === String(value)) is highlighted.
// Options come from config.options, else the distinct values of the configured
// filter key across rows (first-seen order, nulls dropped).
// MIRRORED in the aziron-canvas starter (src/widgets/SegmentedWidget.jsx) with a
// dark, theme-aware palette.

function distinctValues(data, key) {
  const seen = new Set();
  const out = [];
  for (const row of data) {
    if (!row || typeof row !== 'object') continue;
    const value = row[key];
    if (value === null || value === undefined) continue;
    const str = String(value);
    if (seen.has(str)) continue;
    seen.add(str);
    out.push(value);
  }
  return out;
}

export default function SegmentedWidget({ widget, rows, selected, onSelectRegion, filterKey }) {
  const cfg = widget.config || {};
  const data = Array.isArray(rows) ? rows : widget.data || [];
  const key = cfg.filterKey || filterKey || 'region';
  const label = widget.title || cfg.label;

  const options =
    Array.isArray(cfg.options) && cfg.options.length ? cfg.options : distinctValues(data, key);

  const hasSelection = selected !== null && selected !== undefined && String(selected) !== '';

  return (
    <Card className="h-full border-slate-200 bg-white">
      <CardContent className="flex flex-col gap-3 p-4">
        {label ? (
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        ) : null}

        {options.length === 0 ? (
          <div className="flex h-20 items-center justify-center text-sm text-slate-400">
            No data
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {options.map((value) => {
              const active = String(selected) === String(value);
              return (
                <Button
                  key={String(value)}
                  type="button"
                  size="sm"
                  variant={active ? 'default' : 'outline'}
                  aria-pressed={active}
                  onClick={() => onSelectRegion?.(value)}
                  className={cn(active && 'shadow-sm')}
                >
                  {String(value)}
                </Button>
              );
            })}

            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!hasSelection}
              onClick={() => onSelectRegion?.(selected)}
              className="text-slate-500"
            >
              All
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
