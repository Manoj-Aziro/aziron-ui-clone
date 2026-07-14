import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Cloud,
  Database,
  Github,
  Globe,
  Loader2,
  Plug,
  Settings,
  ShieldCheck,
  SquareKanban,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { canvasApi } from '@/services/canvasApiService';
import { fetchAppConnections } from '@/lib/appConnections';

// Maps the backend connector icon keys (canvas.go ListConnectors) to lucide icons.
const ICONS = {
  database: Database,
  globe: Globe,
  cloud: Cloud,
  'book-open': BookOpen,
  'square-kanban': SquareKanban,
  github: Github,
  'shield-check': ShieldCheck,
};

const SQL_DRIVER = { PostgreSQL: 'postgres', MySQL: 'mysql', Oracle: 'oracle' };

// Which App Connect providers can back each canvas source kind. The user SELECTS a connected
// account; pulse resolves its credentials server-side (the canvas never holds the secret).
// Values MUST match the backend provider IDs (internal/appconnect/providers.go): the DB
// connectors register as 'postgres'/'oracle' (NOT 'postgresql'/'oracledb'), so a mismatch here
// silently hides a connected account from the picker.
const KIND_PROVIDERS = {
  sql: ['postgres', 'mysql', 'oracle'],
  rest: ['rest_api', 'github', 'jira', 'confluence', 'servicenow', 'mongodb'],
  kb: ['knowledge_hub'],
  mcp: ['aws', 'azure_service_principal', 'jira', 'confluence', 'github'],
};

const providersForConnector = (connector) => {
  const explicit = Array.isArray(connector?.providers) ? connector.providers : [];
  if (explicit.length > 0) return explicit.map((p) => String(p).toLowerCase());
  if (connector?.provider) return [String(connector.provider).toLowerCase()];
  return KIND_PROVIDERS[connector?.kind] || [];
};

const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

// Default the source name from a connected DB account's metadata: "<database>_<last two ip octets>"
// (e.g. aziron-invoice @ 172.30.36.100 -> "aziron_invoice_36_100"). Falls back to the connector slug
// for non-DB accounts (no host/database in metadata).
const defaultSourceName = (connector, acct) => {
  const md = acct?.metadata || {};
  const tail = String(md.host || '')
    .split('.')
    .filter(Boolean)
    .slice(-2)
    .join('_');
  const fromDb = [md.database, tail].filter(Boolean).join('_');
  return slug(fromDb) || slug(connector?.name) || 'source';
};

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

// The agent-shaping fields the connected account can't supply (name + the query/path the agent
// needs to wire the route). No connection/credential inputs — those come from the selected account.
function initialForm(connector) {
  const name = slug(connector.name) || 'source';
  // SQL sources carry only the name (+ driver) — the agent writes the actual queries into
  // canvas.routes.json during the build, so no query is entered here.
  if (connector.kind === 'sql') return { name, driver: SQL_DRIVER[connector.name] || 'postgres' };
  if (connector.kind === 'kb') return { name, query: '' };
  if (connector.kind === 'mcp') return { name };
  return { name, path: '', rowsPath: '' }; // rest
}

// SourceCatalogSheet — "Add source": pick a connector, SELECT a connected App Connect account, and
// save the binding to the project's data-source memory. No secrets are entered or stored here — the
// source carries the account id (connRef); pulse resolves the credentials at build/serve time.
export default function SourceCatalogSheet({ open, onOpenChange, onSave }) {
  const navigate = useNavigate();
  const [connectors, setConnectors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null); // the connector being configured
  const [form, setForm] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [account, setAccount] = useState(null); // the chosen App Connect account
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setSelected(null);
      setForm(null);
      setAccount(null);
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

  // When a connector is picked, load the user's connected accounts for its provider family.
  useEffect(() => {
    if (!selected) return undefined;
    let cancelled = false;
    setAccountsLoading(true);
    setAccount(null);
    const allowed = providersForConnector(selected);
    fetchAppConnections()
      .then((rows) => {
        if (cancelled) return;
        const list = (Array.isArray(rows) ? rows : []).filter(
          (c) =>
            allowed.includes(String(c.provider || '').toLowerCase()) &&
            ['active', 'connected', ''].includes(String(c.status || '').toLowerCase())
        );
        setAccounts(list);
      })
      .catch(() => {
        if (!cancelled) setAccounts([]);
      })
      .finally(() => {
        if (!cancelled) setAccountsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const pick = (c) => {
    setSelected(c);
    setForm(initialForm(c));
  };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form?.name?.trim() || !account?.id) return;
    setSaving(true);
    try {
      const cfg = { kind: selected.kind, connRef: account.id, provider: account.provider };
      if (selected.kind === 'mcp') {
        cfg.mcpProvider = selected.mcpProvider || selected.provider || account.provider;
        if (selected.toolCategory) cfg.toolCategory = selected.toolCategory;
        if (Array.isArray(selected.toolCategories)) cfg.toolCategories = selected.toolCategories;
        if (Array.isArray(selected.tools))
          cfg.tools = selected.tools.map((t) => t.name).filter(Boolean);
      }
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
            {selected ? `Connect ${selected.name}` : 'Add a data source'}
          </SheetTitle>
        </SheetHeader>

        {!selected ? (
          <>
            <p className="px-4 py-2 text-xs leading-relaxed text-muted-foreground">
              Pick a source, then select one of your connected accounts. The canvas only stores the
              account reference — credentials stay in App Connect and are resolved server-side.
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
                          Select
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
              {/* Connected accounts to choose from */}
              <div>
                <span className="text-[11px] font-medium text-foreground">Connected account</span>
                {accountsLoading ? (
                  <div className="mt-1 grid place-items-center rounded-md border py-6 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                ) : accounts.length === 0 ? (
                  <div className="mt-1 rounded-md border border-dashed px-3 py-4 text-center">
                    <p className="text-xs text-muted-foreground">
                      No connected {selected.name} account.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-2 gap-1.5"
                      onClick={() => navigate('/settings/integration')}
                    >
                      <Settings className="h-3.5 w-3.5" /> Connect in App Connect
                    </Button>
                  </div>
                ) : (
                  <div className="mt-1 space-y-1.5">
                    {accounts.map((a) => {
                      const active = account?.id === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setAccount(a);
                            setForm((f) => ({ ...f, name: defaultSourceName(selected, a) }));
                          }}
                          className={
                            'flex w-full items-center gap-2.5 rounded-md border px-3 py-2 text-left transition ' +
                            (active ? 'border-primary/50 bg-primary/5' : 'hover:bg-muted/50')
                          }
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-medium">
                              {a.account_email || a.provider}
                            </span>
                            <span className="block truncate text-[10px] text-muted-foreground">
                              {a.provider}
                            </span>
                          </span>
                          {active ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <Field label="Source name" hint="(used in canvas.routes.json)">
                <input
                  className={inputCls}
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                />
              </Field>
              {selected.kind === 'sql' ? (
                <p className="text-[10.5px] leading-relaxed text-muted-foreground">
                  The agent writes the SQL into your app from your prompt — just name the connection
                  here.
                </p>
              ) : selected.kind === 'mcp' ? (
                <div className="space-y-2 rounded-md border bg-muted/30 p-3 text-[10.5px] leading-relaxed text-muted-foreground">
                  <p>
                    Canvas stores only this vault reference. Aziron resolves credentials internally
                    when the agent or runtime calls the MCP tool.
                  </p>
                  {Array.isArray(selected.tools) && selected.tools.length > 0 ? (
                    <div className="space-y-1">
                      <span className="block font-medium text-foreground">Available tools</span>
                      <div className="flex flex-wrap gap-1">
                        {selected.tools.slice(0, 8).map((tool) => (
                          <Badge key={tool.name} variant="secondary" className="text-[10px]">
                            {tool.name}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p>
                      MCP tool discovery is unavailable or no tools were reported for this provider.
                    </p>
                  )}
                </div>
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
                  <Field label="Path" hint="(appended to the account's base URL)">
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
            </div>
            <div className="flex items-center justify-end gap-2 border-t px-4 py-3">
              <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
                Back
              </Button>
              <Button
                size="sm"
                onClick={save}
                disabled={saving || !form.name?.trim() || !account?.id}
              >
                {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                Add source
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
