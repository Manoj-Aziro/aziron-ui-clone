import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Cloud,
  Database,
  Github,
  Globe,
  Loader2,
  Plug,
  SquareKanban,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { canvasApi } from '@/services/canvasApiService';

// Maps the backend connector icon keys (canvas.go ListConnectors) to lucide icons.
const ICONS = {
  database: Database,
  globe: Globe,
  cloud: Cloud,
  'book-open': BookOpen,
  'square-kanban': SquareKanban,
  github: Github,
};

// Pre-fills a sensible SQL driver from the connector name (the catalog kind is just "sql").
const SQL_DRIVER = { PostgreSQL: 'postgres', MySQL: 'mysql', Oracle: 'oracle' };

const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const inputCls =
  'mt-1 w-full rounded-md border bg-background px-2.5 py-1.5 text-xs shadow-sm focus:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary/30';

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="text-[11px] font-medium text-foreground">{label}</span>
      {hint ? <span className="ml-1 text-[10px] text-muted-foreground">{hint}</span> : null}
      {children}
    </label>
  );
}

// Builds the initial config form for a connector kind (sensible defaults; the user fills the rest).
function initialForm(connector) {
  const name = slug(connector.name) || 'source';
  const env = `${name.toUpperCase()}_URL`;
  const base = { name, connEnv: env, authEnv: '', authScheme: '' };
  if (connector.kind === 'sql')
    return { ...base, driver: SQL_DRIVER[connector.name] || 'postgres', query: '' };
  if (connector.kind === 'kb') return { ...base, query: '' };
  return { ...base, path: '', rowsPath: '', method: '', format: '' }; // rest
}

// SourceCatalogSheet — "Add source": pick a connector, fill its connection config, and SAVE it to
// the project's data-source memory. This does NOT run the agent — it just registers the source so a
// later build prompt designs + codes against it. Secrets are referenced by env-var NAME only.
export default function SourceCatalogSheet({ open, onOpenChange, onSave }) {
  const [connectors, setConnectors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null); // the connector being configured
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setSelected(null);
      setForm(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    canvasApi
      .listConnectors()
      .then((res) => {
        if (!cancelled) setConnectors(Array.isArray(res?.data) ? res.data : []);
      })
      .catch(() => {
        if (!cancelled) setConnectors([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const pick = (c) => {
    setSelected(c);
    setForm(initialForm(c));
  };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form?.name?.trim() || !form?.connEnv?.trim()) return;
    setSaving(true);
    try {
      // Strip empties so the stored config stays clean.
      const cfg = { kind: selected.kind };
      Object.entries(form).forEach(([k, v]) => {
        if (String(v ?? '').trim() !== '') cfg[k] = v;
      });
      await onSave?.(cfg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b px-4 py-3">
          <SheetTitle className="flex items-center gap-2 text-sm">
            {selected ? (
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="grid h-6 w-6 place-items-center rounded-md hover:bg-muted"
                aria-label="Back to catalog"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <Plug className="h-4 w-4 text-muted-foreground" />
            )}
            {selected ? `Configure ${selected.name}` : 'Add a data source'}
          </SheetTitle>
        </SheetHeader>

        {!selected ? (
          <>
            <p className="px-4 py-2 text-xs leading-relaxed text-muted-foreground">
              Pick a source and enter its connection. It&apos;s saved to the project — the agent
              uses it on your next build. Credentials are referenced by environment variable, never
              stored.
            </p>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-6">
              {loading ? (
                <div className="grid place-items-center py-10 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : (
                connectors.map((c) => {
                  const Icon = ICONS[c.icon] || Database;
                  const ready = c.state === 'ready';
                  return (
                    <div
                      key={c.name}
                      className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5"
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{c.name}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {c.sub}
                        </span>
                      </span>
                      {ready ? (
                        <button
                          type="button"
                          onClick={() => pick(c)}
                          className="shrink-0 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary transition hover:bg-primary/10"
                        >
                          Connect
                        </button>
                      ) : (
                        <Badge
                          variant="outline"
                          className="shrink-0 text-[10px] text-muted-foreground"
                        >
                          Soon
                        </Badge>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
              {selected.hint ? (
                <p className="rounded-md bg-muted/60 px-2.5 py-2 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
                  {selected.hint}
                </p>
              ) : null}
              <Field label="Source name" hint="(used in canvas.routes.json)">
                <input
                  className={inputCls}
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                />
              </Field>
              <Field label="Connection env var" hint="(name only — holds the DSN/URL)">
                <input
                  className={inputCls}
                  value={form.connEnv}
                  onChange={(e) => set('connEnv', e.target.value)}
                />
              </Field>
              {selected.kind === 'sql' ? (
                <>
                  <Field label="Driver">
                    <select
                      className={inputCls}
                      value={form.driver}
                      onChange={(e) => set('driver', e.target.value)}
                    >
                      <option value="postgres">postgres</option>
                      <option value="mysql">mysql</option>
                      <option value="oracle">oracle</option>
                    </select>
                  </Field>
                  <Field label="Query">
                    <textarea
                      rows={3}
                      className={inputCls}
                      placeholder="SELECT ... FROM ..."
                      value={form.query}
                      onChange={(e) => set('query', e.target.value)}
                    />
                  </Field>
                </>
              ) : selected.kind === 'kb' ? (
                <Field label="Search query">
                  <input
                    className={inputCls}
                    value={form.query}
                    onChange={(e) => set('query', e.target.value)}
                  />
                </Field>
              ) : (
                <>
                  <Field label="Path" hint="(appended to the base URL)">
                    <input
                      className={inputCls}
                      value={form.path}
                      onChange={(e) => set('path', e.target.value)}
                    />
                  </Field>
                  <Field label="Rows path" hint="(key holding the array, e.g. issues)">
                    <input
                      className={inputCls}
                      value={form.rowsPath}
                      onChange={(e) => set('rowsPath', e.target.value)}
                    />
                  </Field>
                </>
              )}
              <Field label="Auth env var" hint="(optional — name only)">
                <input
                  className={inputCls}
                  value={form.authEnv}
                  onChange={(e) => set('authEnv', e.target.value)}
                />
              </Field>
              {selected.kind !== 'sql' ? (
                <Field label="Auth scheme" hint="(bearer | basic | header:Name)">
                  <input
                    className={inputCls}
                    value={form.authScheme}
                    onChange={(e) => set('authScheme', e.target.value)}
                  />
                </Field>
              ) : null}
            </div>
            <div className="flex items-center justify-end gap-2 border-t px-4 py-3">
              <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
                Back
              </Button>
              <Button
                size="sm"
                onClick={save}
                disabled={saving || !form.name?.trim() || !form.connEnv?.trim()}
              >
                {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                Save source
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
