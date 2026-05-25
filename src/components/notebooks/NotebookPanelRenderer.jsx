/**
 * NotebookPanelRenderer
 *
 * Renders the `panels` array from a notebook run result.
 *
 * Panel shapes — current __AZIRON_PANEL__ contract (matches what
 * yolov8_video_inference_v3.ipynb emits and what FlowNodeResultCard renders):
 *   chart_image  – { type, title?, artifact_path: "/tmp/...png" (filesystem),
 *                    image_data?: base64 (legacy/inline) }
 *   table        – { type, title?,
 *                    columns: [{key, label?}],
 *                    rows: [{<key>: <value>, ...}]    (object-keyed by column.key)
 *                  }
 *   metric_group – { type, title?,
 *                    metrics: { <label>: { value, unit?, highlight? }
 *                               OR scalar (legacy) }
 *                  }
 *   text         – { type, title?, body: markdown      (current)
 *                                  OR content: string  (legacy) }
 *   rich_output  – { type, mime, data }  (from kernel display_data)
 */

/* eslint-disable react/no-danger */
import DOMPurify from 'dompurify';
import { memo } from 'react';
import { useSelector } from 'react-redux';

import { joinBackendUrl } from '@/lib/backendUrl';

// buildArtifactUrl mirrors FlowNodeResultCard's helper: PNGs written to /tmp
// or the workspace are auth-gated by /api/v1/flows/artifacts. The backend
// only emits the filesystem path; the browser must build the URL with the
// current user's JWT or the response is 401 → the <img> shows the broken
// icon you saw in the screenshot.
const buildArtifactUrl = (path, token) => {
  if (!path) return null;
  if (typeof path === 'string' && path.startsWith('data://')) {
    const id = path.slice('data://'.length);
    if (!id) return null;
    const base = joinBackendUrl(`/api/v1/notebooks/data/${encodeURIComponent(id)}`);
    return token ? `${base}?token=${encodeURIComponent(token)}` : base;
  }
  const base = joinBackendUrl(`/api/v1/flows/artifacts`);
  const params = new URLSearchParams({ path });
  if (token) params.set('token', token);
  return `${base}?${params.toString()}`;
};

const RICH_OUTPUT_SVG_SANITIZE_CONFIG = {
  USE_PROFILES: { svg: true, svgFilters: true },
  FORBID_TAGS: ['script', 'foreignObject'],
};

const RICH_OUTPUT_HTML_SANITIZE_CONFIG = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ['script', 'iframe', 'object', 'embed'],
};

const sanitizeRichMarkup = (markup, contentType) => {
  if (typeof markup !== 'string') return '';
  if (contentType === 'image/svg+xml') {
    return DOMPurify.sanitize(markup, RICH_OUTPUT_SVG_SANITIZE_CONFIG);
  }
  return DOMPurify.sanitize(markup, RICH_OUTPUT_HTML_SANITIZE_CONFIG);
};

// ── helpers ──────────────────────────────────────────────────────────────────

function PanelWrapper({ title, children }) {
  // Each panel is an accordion that's open by default. Using <details>/<summary>
  // keeps the toggle keyboard-accessible without managing useState; the styles
  // hide the native disclosure marker and draw our own chevron so the look
  // matches the rest of the chat / notebook UI.
  if (!title) {
    return (
      <div className="rounded-lg border border-border overflow-hidden bg-card text-card-foreground">
        <div className="p-3">{children}</div>
      </div>
    );
  }
  return (
    <details
      open
      className="group rounded-lg border border-border overflow-hidden bg-card text-card-foreground"
    >
      <summary
        className="flex items-center gap-2 px-3 py-1.5 border-b bg-muted/30 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden"
      >
        <svg
          className="h-3 w-3 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="9 6 15 12 9 18" />
        </svg>
        <span className="text-xs font-semibold text-foreground">{title}</span>
      </summary>
      <div className="p-3">{children}</div>
    </details>
  );
}

// ── panel-type renderers ──────────────────────────────────────────────────────

function ChartImagePanel({ panel, token }) {
  // Three source forms, in order of preference:
  //   1. Inline base64 (image_data) — legacy/kernel rich-output path.
  //   2. Filesystem artifact_path → auth-gated URL via /api/v1/flows/artifacts.
  //      (matplotlib charts written to /tmp by the v3 notebook take this path.)
  //   3. Pre-built artifact_url — emitted by the Go-side enrichArtifactURLs,
  //      lacks the auth token, so we only fall back to it when there's no path.
  let src = null;
  if (panel.image_data) {
    src = panel.image_data.startsWith('data:')
      ? panel.image_data
      : `data:image/png;base64,${panel.image_data}`;
  } else if (panel.artifact_path) {
    src = buildArtifactUrl(panel.artifact_path, token);
  } else if (panel.artifact_url) {
    src = panel.artifact_url;
  }

  if (!src) {
    return (
      <PanelWrapper title={panel.title}>
        <span className="text-xs text-muted-foreground">Image not available</span>
      </PanelWrapper>
    );
  }

  return (
    <PanelWrapper title={panel.title}>
      <img
        key={src}
        src={src}
        alt={panel.title || 'Chart output'}
        className="max-w-full h-auto rounded"
      />
    </PanelWrapper>
  );
}

function TablePanel({ panel }) {
  const rawColumns = Array.isArray(panel.columns) ? panel.columns : [];
  const rawRows = Array.isArray(panel.rows) ? panel.rows : [];

  // Normalise both legacy shapes (columns=string[], rows=any[][]) and the
  // current shape (columns=[{key,label?}], rows=[{<key>:<value>,...}]).
  const columns = rawColumns.map((c, i) =>
    typeof c === 'string'
      ? { key: String(i), label: c }
      : { key: c?.key ?? String(i), label: c?.label ?? c?.key ?? String(i) },
  );

  const formatCell = (cell) => {
    if (cell == null) return null;
    if (typeof cell === 'object') {
      // Last-resort safety net for nested objects (e.g. classes encoded as
      // arrays) — JSON-stringify rather than the [object Object] default.
      try {
        return JSON.stringify(cell);
      } catch {
        return '';
      }
    }
    return String(cell);
  };

  return (
    <PanelWrapper title={panel.title}>
      <div className="overflow-x-auto">
        <table className="text-xs w-full border-collapse">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className="text-left px-2 py-1 border-b border-border font-semibold text-muted-foreground"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rawRows.map((row, ri) => (
              <tr key={ri} className="even:bg-muted/20">
                {columns.map((col) => {
                  const cellValue = Array.isArray(row)
                    ? row[Number(col.key)]
                    : row?.[col.key];
                  const formatted = formatCell(cellValue);
                  return (
                    <td
                      key={col.key}
                      className="px-2 py-1 border-b border-border/40 font-mono"
                    >
                      {formatted == null ? (
                        <span className="text-muted-foreground/60">—</span>
                      ) : (
                        formatted
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {rawRows.length === 0 && (
          <p className="text-xs text-muted-foreground py-1">No rows</p>
        )}
      </div>
    </PanelWrapper>
  );
}

function MetricGroupPanel({ panel }) {
  const metrics = panel.metrics || {};
  const entries = Object.entries(metrics);

  // Backend (current): { label: { value, unit?, highlight? } }
  // Backend (legacy):  { label: number | string }
  // Pick the value out cleanly so we don't render `[object Object]`.
  const formatValue = (v) => {
    let num = v;
    let unit;
    let highlight = false;
    if (v && typeof v === 'object') {
      num = v.value;
      unit = v.unit;
      highlight = !!v.highlight;
    }
    let text;
    if (num == null) text = '—';
    else if (typeof num === 'number' && !Number.isInteger(num)) text = num.toFixed(4);
    else text = String(num);
    return { text, unit, highlight };
  };

  return (
    <PanelWrapper title={panel.title || 'Metrics'}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {entries.map(([k, v]) => {
          const { text, unit, highlight } = formatValue(v);
          return (
            <div
              key={k}
              className={
                'rounded border px-3 py-2 ' +
                (highlight
                  ? 'border-amber-300/60 bg-amber-50/60 dark:border-amber-700/40 dark:bg-amber-950/30'
                  : 'border-border bg-muted/20')
              }
            >
              <div className="text-[10px] text-muted-foreground uppercase tracking-wide truncate">{k}</div>
              <div className="text-sm font-semibold font-mono tabular-nums mt-0.5 truncate">
                {text}
                {unit && <span className="text-xs text-muted-foreground ml-1">{unit}</span>}
              </div>
            </div>
          );
        })}
        {entries.length === 0 && (
          <span className="text-xs text-muted-foreground col-span-full">No metrics</span>
        )}
      </div>
    </PanelWrapper>
  );
}

function TextPanel({ panel }) {
  // Current notebook contract uses `body` (markdown). Older runs/kernels
  // may have used `content` (plain text) — keep both for backward compat.
  const text = panel.body ?? panel.content ?? '';
  if (!text) {
    return (
      <PanelWrapper title={panel.title}>
        <span className="text-xs text-muted-foreground">—</span>
      </PanelWrapper>
    );
  }
  return (
    <PanelWrapper title={panel.title}>
      <pre className="text-xs whitespace-pre-wrap break-words text-foreground/80 leading-relaxed">
        {text}
      </pre>
    </PanelWrapper>
  );
}

function RichOutputPanel({ panel }) {
  const { mime, data } = panel;
  if (!mime || !data) return null;

  if (mime === 'image/png' || mime === 'image/jpeg') {
    return (
      <PanelWrapper title={panel.title}>
        <img
          src={`data:${mime};base64,${data}`}
          alt="Notebook output"
          className="max-w-full h-auto rounded"
        />
      </PanelWrapper>
    );
  }

  if (mime === 'image/svg+xml') {
    const sanitizedSvg = sanitizeRichMarkup(data, mime);
    // SVG is already an XML string, not base64
    return (
      <PanelWrapper title={panel.title}>
        <div
          className="max-w-full overflow-auto"
          dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
        />
      </PanelWrapper>
    );
  }

  if (mime === 'text/html') {
    const sanitizedHtml = sanitizeRichMarkup(data, mime);
    return (
      <PanelWrapper title={panel.title}>
        <div
          className="text-xs overflow-auto"
          dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
        />
      </PanelWrapper>
    );
  }

  // Fallback: show as preformatted text
  return (
    <PanelWrapper title={panel.title}>
      <pre className="text-xs whitespace-pre-wrap break-words text-foreground/80">{data}</pre>
    </PanelWrapper>
  );
}

// ── main export ───────────────────────────────────────────────────────────────

function renderPanel(panel, idx, token) {
  switch (panel?.type) {
    case 'chart_image':
      return <ChartImagePanel key={idx} panel={panel} token={token} />;
    case 'table':
      return <TablePanel key={idx} panel={panel} />;
    case 'metric_group':
      return <MetricGroupPanel key={idx} panel={panel} />;
    case 'text':
      return <TextPanel key={idx} panel={panel} />;
    case 'rich_output':
      return <RichOutputPanel key={idx} panel={panel} />;
    default:
      // Fallback for an unknown panel type — show its title + JSON so a
      // typo or future panel kind doesn't silently disappear from the UI.
      return (
        <PanelWrapper key={idx} title={panel?.title || `panel ${idx + 1}`}>
          <pre className="text-[10px] text-muted-foreground overflow-auto max-h-40">
            {(() => {
              try {
                return JSON.stringify(panel, null, 2);
              } catch {
                return String(panel);
              }
            })()}
          </pre>
        </PanelWrapper>
      );
  }
}

export const NotebookPanelRenderer = memo(function NotebookPanelRenderer({ panels }) {
  // useSelector here so each render-pass picks up the current token; the
  // memo() wrapper still helps because token only changes on
  // login/refresh, which is rare relative to panel-list updates.
  const token = useSelector((state) => state.auth?.token);

  if (!panels || panels.length === 0) return null;

  return (
    <div className="flex flex-col gap-3 p-3">
      {panels.map((panel, i) => renderPanel(panel, i, token))}
    </div>
  );
});
