/**
 * CustomQueryWidget — fetches live data from an app endpoint and renders it
 * as a table, list, or JSON dump.
 *
 * Props (from node.config):
 *   dataBinding  — {endpoint, refresh_on: [stateKey, ...]}
 *   display      — "table" | "list" | "json" (default "table")
 *   appId        — app UUID (from AppNode)
 */
import { useEffect, useState } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
import { useAppState } from '../app-renderer/AppStateContext';

export default function CustomQueryWidget({ node, appId }) {
  const cfg = node?.config ?? node?.props ?? {};
  const { dataBinding, display = 'table' } = cfg;

  const { appState } = useAppState();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Build a dependency signature from appState keys listed in refresh_on
  const refreshKeys = dataBinding?.refresh_on ?? [];
  const depSignature = refreshKeys.map((k) => appState[k]).join('|');

  useEffect(() => {
    if (!dataBinding?.endpoint || !appId) return;
    setLoading(true);
    setError(null);

    const url = API_ENDPOINTS.PULSE_APPS.DATA(appId, dataBinding.endpoint);
    const params = {};
    for (const key of refreshKeys) {
      if (appState[key] != null) params[key] = appState[key];
    }

    apiClient
      .get(url, { params })
      .then((res) => setRows(Array.isArray(res.data) ? res.data : [res.data]))
      .catch((err) => setError(err?.message ?? 'Failed to load'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId, dataBinding?.endpoint, depSignature]);

  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full rounded" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
        <AlertCircle className="h-4 w-4 shrink-0" />
        {error}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="flex h-24 items-center justify-center text-sm text-muted-foreground">
        No data
      </div>
    );
  }

  // ── Table ──────────────────────────────────────────────────────────────────
  if (display === 'table') {
    const cols = Object.keys(rows[0] ?? {});
    return (
      <div className="overflow-auto rounded-xl border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              {cols.map((c) => (
                <TableHead key={c} className="text-xs">
                  {c}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, i) => (
              <TableRow key={i}>
                {cols.map((c) => (
                  <TableCell key={c} className="text-sm">
                    {String(row[c] ?? '')}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  // ── List ──────────────────────────────────────────────────────────────────
  if (display === 'list') {
    return (
      <ul className="divide-y divide-border rounded-xl border border-border overflow-hidden">
        {rows.map((row, i) => {
          const label = row.label ?? row.name ?? row.title ?? JSON.stringify(row);
          const sub = row.description ?? row.value ?? row.subtitle;
          return (
            <li key={i} className="flex flex-col gap-0.5 px-4 py-3 bg-card hover:bg-accent/30">
              <span className="text-sm font-medium text-foreground">{String(label)}</span>
              {sub != null && (
                <span className="text-xs text-muted-foreground">{String(sub)}</span>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  // ── JSON fallback ─────────────────────────────────────────────────────────
  return (
    <pre className="overflow-auto rounded-xl border border-border bg-muted p-4 text-xs text-foreground max-h-72">
      {JSON.stringify(rows, null, 2)}
    </pre>
  );
}
