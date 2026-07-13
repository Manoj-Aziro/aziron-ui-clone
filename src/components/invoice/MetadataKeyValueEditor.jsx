import { useState, useCallback, useRef } from 'react';
import { Plus, Trash2, ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// ─── helpers ──────────────────────────────────────────────────────────────────

function parseToRows(jsonStr) {
  try {
    const obj = JSON.parse(jsonStr || '{}');
    if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) return [];
    return Object.entries(obj).map(([key, value]) => ({
      id: `row-${Math.random().toString(36).slice(2, 8)}`,
      key,
      isComplex: typeof value === 'object' && value !== null,
      displayValue:
        typeof value === 'object' && value !== null
          ? JSON.stringify(value, null, 2)
          : String(value ?? ''),
    }));
  } catch {
    return [];
  }
}

function rowsToJsonStr(rows) {
  const obj = {};
  rows.forEach(({ key, isComplex, displayValue }) => {
    const k = key.trim();
    if (!k) return;
    if (isComplex) {
      try {
        obj[k] = JSON.parse(displayValue);
      } catch {
        obj[k] = displayValue;
      }
    } else {
      const v = displayValue.trim();
      if (v === 'true') obj[k] = true;
      else if (v === 'false') obj[k] = false;
      else if (v !== '' && !Number.isNaN(Number(v))) obj[k] = Number(v);
      else obj[k] = v;
    }
  });
  return JSON.stringify(obj, null, 2);
}

function complexLabel(displayValue) {
  try {
    const p = JSON.parse(displayValue || 'null');
    if (Array.isArray(p)) return `array · ${p.length} item${p.length !== 1 ? 's' : ''}`;
    if (typeof p === 'object' && p !== null) return 'object';
    return 'complex';
  } catch {
    return 'complex (invalid JSON)';
  }
}

// ─── Component ────────────────────────────────────────────────────────────────

/**
 * MetadataKeyValueEditor
 *
 * A form-based editor for flat JSON metadata objects.
 * Each top-level key renders as an editable row.
 * Complex values (objects/arrays) show a collapsible raw-JSON textarea.
 * New fields can be added with the "Add field" button.
 *
 * Props:
 *   value    — current JSON string (controlled)
 *   onChange — called with the updated JSON string on every change
 */
export default function MetadataKeyValueEditor({ value, onChange }) {
  const [rows, setRows] = useState(() => parseToRows(value));
  const [expandedIds, setExpandedIds] = useState(new Set());

  // Track the last JSON string we emitted so we can skip re-parsing when the
  // parent feeds our own output back to us (which is what causes the scroll reset).
  const lastEmitted = useRef(value);

  // Re-sync rows only when the parent changes the value from an *external* source
  // (e.g. an inline viewer edit), not when the change originated here.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (value !== lastEmitted.current) {
      setRows(parseToRows(value));
    }
  }

  const syncRows = useCallback(
    (newRows) => {
      setRows(newRows);
      const json = rowsToJsonStr(newRows);
      lastEmitted.current = json;
      onChange(json);
    },
    [onChange]
  );

  function updateKey(id, newKey) {
    syncRows(rows.map((r) => (r.id === id ? { ...r, key: newKey } : r)));
  }

  function updateDisplayValue(id, val) {
    syncRows(rows.map((r) => (r.id === id ? { ...r, displayValue: val } : r)));
  }

  function removeRow(id) {
    syncRows(rows.filter((r) => r.id !== id));
  }

  function addRow() {
    const row = {
      id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      key: '',
      isComplex: false,
      displayValue: '',
    };
    syncRows([...rows, row]);
  }

  function toggleExpand(id) {
    setExpandedIds((prev) => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">
        Edit existing fields or add new key–value pairs. Changes are saved when you confirm.
      </p>

      <div className="overflow-hidden rounded-md border border-border divide-y divide-border/60">
        {/* Header row */}
        <div className="grid grid-cols-[2fr_3fr_28px] bg-muted/30 px-3 py-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Key
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Value
          </span>
          <span />
        </div>

        {rows.length === 0 && (
          <div className="py-5 text-center text-xs text-muted-foreground">
            No fields yet. Click <strong>Add field</strong> below to add one.
          </div>
        )}

        {rows.map((row) => (
          <div key={row.id}>
            <div className="grid grid-cols-[2fr_3fr_28px] items-start gap-0 px-2 py-1.5">
              {/* Key input */}
              <input
                className="w-full rounded bg-transparent px-1 py-0.5 font-mono text-xs text-foreground focus:bg-primary/5 focus:outline-none focus:ring-1 focus:ring-primary"
                value={row.key}
                onChange={(e) => updateKey(row.id, e.target.value)}
                placeholder="field_name"
                spellCheck={false}
              />

              {/* Value input or complex toggle */}
              {row.isComplex ? (
                <button
                  type="button"
                  className="flex items-center gap-1 px-1 py-0.5 text-left text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => toggleExpand(row.id)}
                >
                  {expandedIds.has(row.id) ? (
                    <ChevronDown className="h-3 w-3 shrink-0" />
                  ) : (
                    <ChevronRight className="h-3 w-3 shrink-0" />
                  )}
                  <span className="italic truncate">{complexLabel(row.displayValue)}</span>
                </button>
              ) : (
                <input
                  className="w-full rounded bg-transparent px-1 py-0.5 text-xs text-foreground focus:bg-primary/5 focus:outline-none focus:ring-1 focus:ring-primary"
                  value={row.displayValue}
                  onChange={(e) => updateDisplayValue(row.id, e.target.value)}
                  placeholder="value"
                  spellCheck={false}
                />
              )}

              {/* Delete button */}
              <button
                type="button"
                className={cn(
                  'mt-0.5 flex h-5 w-5 items-center justify-center rounded',
                  'text-muted-foreground hover:bg-destructive/10 hover:text-destructive'
                )}
                title="Remove field"
                onClick={() => removeRow(row.id)}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>

            {/* Expanded JSON editor for complex values */}
            {row.isComplex && expandedIds.has(row.id) && (
              <div className="px-3 pb-2 pt-0.5">
                <textarea
                  className="min-h-[80px] w-full resize-y rounded border border-border bg-background px-2 py-1.5 font-mono text-[10px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  value={row.displayValue}
                  onChange={(e) => updateDisplayValue(row.id, e.target.value)}
                  spellCheck={false}
                />
              </div>
            )}
          </div>
        ))}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7 self-start text-xs"
        onClick={addRow}
      >
        <Plus className="mr-1.5 h-3 w-3" />
        Add field
      </Button>
    </div>
  );
}
