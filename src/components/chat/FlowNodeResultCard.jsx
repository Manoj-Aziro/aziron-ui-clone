import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Film,
  Gauge,
  Layers,
  ShieldAlert,
  Video,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { Fragment, useState } from 'react';
import { useSelector } from 'react-redux';

import { cn } from '@/lib/utils';
import { joinBackendUrl } from '@/lib/backendUrl';

// ── helpers ─────────────────────────────────────────────────────────────────

const fmt = (v, decimals = 0) => {
  if (v === undefined || v === null || v === '') return '—';
  const n = Number(v);
  return Number.isNaN(n) ? String(v) : n.toFixed(decimals);
};

const formatDetailValue = (value) => {
  if (value === undefined || value === null || value === '') return '—';
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

const buildArtifactUrl = (path, token) => {
  if (!path) return null;
  // data://<id> identifies a ds-service-owned upload — served via the
  // notebooks/data proxy (a different auth-gated endpoint than the
  // filesystem-path /flows/artifacts route).
  if (typeof path === 'string' && path.startsWith('data://')) {
    const id = path.slice('data://'.length);
    if (!id) return null;
    const base = joinBackendUrl(`/api/v1/notebooks/data/${encodeURIComponent(id)}`);
    if (!token) return base;
    return `${base}?token=${encodeURIComponent(token)}`;
  }
  const base = joinBackendUrl(`/api/v1/flows/artifacts`);
  const params = new URLSearchParams({ path });
  if (token) params.set('token', token);
  return `${base}?${params.toString()}`;
};

const isVideoPath = (path) => /\.(mp4|webm|ogg|mov|avi)$/i.test(path ?? '');
const isImagePath = (path) => /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(path ?? '');
// data:// URIs are opaque (no extension), so callers should fall back to
// nodeOutput.media_type to decide between <video> and <img>.
const isDataUri = (path) => typeof path === 'string' && path.startsWith('data://');
const EMPTY_CAPTIONS_TRACK = 'data:text/vtt;charset=utf-8,WEBVTT%0A';

// ── AdaptiveCardBlock ────────────────────────────────────────────────────────

function AdaptiveCardBlock({ block }) {
  if (!block?.type) return null;
  if (block.type === 'TextBlock') {
    return (
      <p
        className={cn(
          'text-sm text-foreground',
          block.size === 'Large' || block.size === 'ExtraLarge' ? 'text-base' : '',
          block.weight === 'Bolder' ? 'font-bold' : ''
        )}
      >
        {block.text}
      </p>
    );
  }
  if (block.type === 'FactSet' && Array.isArray(block.facts)) {
    return (
      <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {block.facts.map((fact, i) => (
          <Fragment key={i}>
            <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">
              {fact.title}
            </span>
            <span className="text-xs text-foreground break-words">{fact.value}</span>
          </Fragment>
        ))}
      </div>
    );
  }
  if (block.type === 'Container' && Array.isArray(block.items)) {
    return (
      <div className="space-y-1.5">
        {block.items.map((item, i) => (
          <AdaptiveCardBlock key={i} block={item} />
        ))}
      </div>
    );
  }
  return null;
}

AdaptiveCardBlock.propTypes = {
  block: PropTypes.object,
};

// ── StatCard ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, unit, icon: Icon, highlight }) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 rounded-xl border p-3',
        highlight
          ? 'border-amber-300/60 bg-amber-50/60 dark:border-amber-700/40 dark:bg-amber-950/30'
          : 'border-border/50 bg-muted/30 dark:bg-zinc-800/40'
      )}
    >
      <div className="flex items-center gap-1.5 text-muted-foreground">
        {Icon && <Icon className="h-3.5 w-3.5 flex-shrink-0" />}
        <span className="text-xs font-medium uppercase tracking-wide truncate">{label}</span>
      </div>
      <div className="flex items-baseline gap-1">
        <span
          className={cn(
            'text-xl font-bold tabular-nums leading-none',
            highlight ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'
          )}
        >
          {value}
        </span>
        {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
      </div>
    </div>
  );
}

StatCard.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  unit: PropTypes.string,
  icon: PropTypes.elementType,
  highlight: PropTypes.bool,
};

// ── PanelBlock ───────────────────────────────────────────────────────────────
// Renders a single live-streamed panel (chart_image / table / metric_group / text).
// Unrecognised types degrade to a labelled JSON dump so a typo doesn't silently
// drop content.

const getPanelHeading = (title) =>
  title ? (
    <p className="px-4 pt-3 pb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {title}
    </p>
  ) : null;

const renderChartImagePanel = (panel, token, heading) => {
  const src = panel.artifact_path
    ? buildArtifactUrl(panel.artifact_path, token)
    : panel.artifact_url || null;
  if (!src) return null;

  return (
    <div className="border-t border-border/40 dark:border-zinc-800">
      {heading}
      <div className="px-4 pb-3">
        <img
          key={src}
          src={src}
          alt={panel.title || 'chart'}
          className="w-full rounded-xl border border-border/40 dark:border-zinc-700 object-contain bg-white"
          style={{ maxHeight: '320px' }}
        />
      </div>
    </div>
  );
};

const normalizePanelColumns = (columns) =>
  (Array.isArray(columns) ? columns : [])
    .map((col, idx) => {
      if (typeof col === 'string') {
        return { key: `col_${idx}`, label: col };
      }
      if (col && typeof col === 'object') {
        const key = col.key || col.label || `col_${idx}`;
        return { key, label: col.label || col.key || `Column ${idx + 1}` };
      }
      return null;
    })
    .filter(Boolean);

const normalizePanelRows = (rows, columns) =>
  (Array.isArray(rows) ? rows : []).map((row) => {
    if (Array.isArray(row)) {
      const mapped = {};
      columns.forEach((column, idx) => {
        mapped[column.key] = row[idx];
      });
      return mapped;
    }
    return row && typeof row === 'object' ? row : {};
  });

const renderTablePanel = (panel, heading) => {
  const columns = normalizePanelColumns(panel.columns);
  const rows = normalizePanelRows(panel.rows, columns);
  if (columns.length === 0 || rows.length === 0) return null;

  return (
    <div className="border-t border-border/40 dark:border-zinc-800">
      {heading}
      <div
        className="mx-4 mb-3 overflow-auto rounded-xl border border-border/40 dark:border-zinc-700"
        style={{ maxHeight: '300px' }}
      >
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-muted/40 dark:bg-zinc-900/50 backdrop-blur">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className="px-3 py-2 text-left font-semibold text-muted-foreground">
                  {c.label || c.key}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} className="border-t border-border/30 dark:border-zinc-800">
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className="px-3 py-1.5 text-foreground tabular-nums whitespace-nowrap"
                  >
                    {row?.[c.key] === undefined || row?.[c.key] === null ? '—' : String(row[c.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const renderMetricGroupPanel = (panel, heading) => {
  const entries =
    panel.metrics && typeof panel.metrics === 'object' ? Object.entries(panel.metrics) : [];
  if (entries.length === 0) return null;

  return (
    <div className="border-t border-border/40 dark:border-zinc-800">
      {heading}
      <div className="px-4 pb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {entries.map(([label, m]) => {
          const value = m && typeof m === 'object' ? m.value : m;
          return (
            <StatCard
              key={label}
              label={label}
              value={value === undefined || value === null ? '—' : value}
              unit={m?.unit}
              highlight={!!m?.highlight}
            />
          );
        })}
      </div>
    </div>
  );
};

const renderTextPanel = (panel, heading) => {
  if (!panel.body) return null;

  return (
    <div className="border-t border-border/40 dark:border-zinc-800">
      {heading}
      <div className="px-4 pb-3">
        <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{panel.body}</p>
      </div>
    </div>
  );
};

const renderUnknownPanel = (panel, heading) => (
  <div className="border-t border-border/40 dark:border-zinc-800">
    {heading}
    <pre className="px-4 pb-3 text-[10px] text-muted-foreground overflow-auto">
      {JSON.stringify(panel, null, 2)}
    </pre>
  </div>
);

function PanelBlock({ panel, token }) {
  if (!panel || typeof panel !== 'object') return null;
  const heading = getPanelHeading(panel.title);

  if (panel.type === 'chart_image') return renderChartImagePanel(panel, token, heading);
  if (panel.type === 'table') return renderTablePanel(panel, heading);
  if (panel.type === 'metric_group') return renderMetricGroupPanel(panel, heading);
  if (panel.type === 'text') return renderTextPanel(panel, heading);

  return renderUnknownPanel(panel, heading);
}

PanelBlock.propTypes = {
  panel: PropTypes.object.isRequired,
  token: PropTypes.string,
};

// ── FlowNodeResultCard ────────────────────────────────────────────────────────

const getFlowNodeMetadataRows = (nodeOutput) => {
  const metadataConfig = [
    ['uploaded_count', 'Uploaded Images', (value) => value !== undefined],
    ['upload_summary', 'Upload Summary', Boolean],
    ['batch_id', 'Batch ID', Boolean],
    ['image_data_dir_relative', 'Image Path', Boolean],
    ['image_data_dir', 'Image Path (Absolute)', Boolean],
    ['inference_status', 'Inference Status', Boolean],
  ];

  return metadataConfig
    .filter(([key, , shouldInclude]) => shouldInclude(nodeOutput?.[key]))
    .map(([key, label]) => ({ label, value: nodeOutput[key] }));
};

const hasAdaptiveCardBody = (adaptiveCard) =>
  !!adaptiveCard && Array.isArray(adaptiveCard.body) && adaptiveCard.body.length > 0;

const getFlowNodeMediaState = ({ artifactPath, fallbackArtifactUrl, declaredMediaType, token }) => {
  const artifactUrl = artifactPath
    ? buildArtifactUrl(artifactPath, token)
    : fallbackArtifactUrl || null;
  const showVideo =
    artifactUrl &&
    (isVideoPath(artifactPath) || (isDataUri(artifactPath) && declaredMediaType === 'video'));
  const showImage =
    artifactUrl &&
    (isImagePath(artifactPath) || (isDataUri(artifactPath) && declaredMediaType === 'image'));

  return {
    artifactUrl,
    showVideo,
    showImage,
    hasMedia: showVideo || showImage,
  };
};

export function FlowNodeResultCard({ nodeOutput, nodeName, nodeType, executionId }) {
  const [mediaExpanded, setMediaExpanded] = useState(true);
  const token = useSelector((state) => state.auth?.token);

  // Normalise output shape — the script returns `metrics`, the flow contract may use
  // `inference_metrics`. Support both.
  const metrics = nodeOutput?.inference_metrics || nodeOutput?.metrics || {};
  const artifactPath = nodeOutput?.artifact_path || '';
  const fallbackArtifactUrl = nodeOutput?.artifact_url || '';
  const status = nodeOutput?.inference_status || nodeOutput?.status || 'success';
  const isSuccess = nodeOutput?.success !== false && status !== 'error' && status !== 'failed';
  const adaptiveCard = nodeOutput?.adaptive_card || null;

  // For data:// URIs the path has no extension, so fall back to nodeOutput.media_type
  // to decide between <video> and <img>. The display_media node always emits
  // a concrete media_type ("video" | "image" | "auto") for data:// inputs.
  const declaredMediaType = (nodeOutput?.media_type || '').toLowerCase();
  const { artifactUrl, showVideo, hasMedia } = getFlowNodeMediaState({
    artifactPath,
    fallbackArtifactUrl,
    declaredMediaType,
    token,
  });

  const hasMetrics = Object.keys(metrics).length > 0;
  const hasAdaptiveCard = hasAdaptiveCardBody(adaptiveCard);
  const panels = Array.isArray(nodeOutput?.panels) ? nodeOutput.panels : [];
  const hasPanels = panels.length > 0;

  const metadataRows = getFlowNodeMetadataRows(nodeOutput);
  const hasMetadataRows = metadataRows.length > 0;

  const violationRate = metrics.violation_rate_pct ?? null;
  const isHighRisk = violationRate !== null && violationRate > 50;

  // ── render ─────────────────────────────────────────────────────────────────

  return (
    <div className="w-full rounded-2xl border border-border/60 bg-card shadow-sm overflow-hidden dark:border-zinc-800">
      {/* ── header ── */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border/40 bg-muted/20 dark:bg-zinc-900/50 dark:border-zinc-800">
        <div
          className={cn(
            'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full',
            isSuccess
              ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400'
              : 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400'
          )}
        >
          {isSuccess ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground truncate">
            {nodeName || 'Node Result'}
          </p>
          {nodeType && (
            <p className="text-xs text-muted-foreground capitalize">
              {nodeType.replaceAll('_', ' ')}
              {executionId && (
                <span className="ml-2 font-mono opacity-50">#{executionId.slice(-6)}</span>
              )}
            </p>
          )}
        </div>
        <span
          className={cn(
            'flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold',
            isSuccess
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400'
              : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400'
          )}
        >
          {isSuccess ? 'Success' : 'Failed'}
        </span>
      </div>

      {/* ── metrics grid ── */}
      {hasMetrics && (
        <div className="px-4 py-3">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Inference Metrics
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {metrics.violations_count !== undefined && (
              <StatCard
                label="Violations"
                value={fmt(metrics.violations_count)}
                icon={ShieldAlert}
                highlight={metrics.violations_count > 0}
              />
            )}
            {metrics.violation_rate_pct !== undefined && (
              <StatCard
                label="Violation Rate"
                value={fmt(metrics.violation_rate_pct, 1)}
                unit="%"
                icon={Activity}
                highlight={isHighRisk}
              />
            )}
            {metrics.fps !== undefined && (
              <StatCard label="FPS" value={fmt(metrics.fps, 0)} icon={Gauge} />
            )}
            {metrics.total_frames !== undefined && (
              <StatCard label="Total Frames" value={fmt(metrics.total_frames)} icon={Layers} />
            )}
            {metrics.violation_frames !== undefined && (
              <StatCard
                label="Violation Frames"
                value={fmt(metrics.violation_frames)}
                icon={Clock}
              />
            )}
            {metrics.resolution !== undefined && (
              <StatCard label="Resolution" value={String(metrics.resolution)} icon={Film} />
            )}
          </div>

          {/* violation classes list */}
          {Array.isArray(metrics.violation_classes_detected) &&
            metrics.violation_classes_detected.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {metrics.violation_classes_detected.map((cls) => (
                  <span
                    key={cls}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-50/60 px-2 py-0.5 text-xs font-medium text-amber-700 dark:border-amber-700/40 dark:bg-amber-950/30 dark:text-amber-400"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    {cls}
                  </span>
                ))}
              </div>
            )}
        </div>
      )}

      {/* ── execution details ── */}
      {hasMetadataRows && (
        <div
          className={cn(
            'px-4 py-3',
            hasMetrics ? 'border-t border-border/40 dark:border-zinc-800' : ''
          )}
        >
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Execution Details
          </p>
          <div className="space-y-1.5">
            {metadataRows.map((row) => (
              <div key={row.label} className="grid grid-cols-[auto_1fr] gap-x-3 items-start">
                <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">
                  {row.label}
                </span>
                <span className="text-xs text-foreground break-all font-mono">
                  {formatDetailValue(row.value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── media section ── */}
      {hasMedia && (
        <div className="border-t border-border/40 dark:border-zinc-800">
          {/* collapsible toggle */}
          <button
            type="button"
            onClick={() => setMediaExpanded((v) => !v)}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:bg-muted/30 transition-colors"
          >
            <Video className="h-3.5 w-3.5" />
            <span>{showVideo ? 'Output Video' : 'Output Image'}</span>
            {mediaExpanded ? (
              <ChevronUp className="ml-auto h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="ml-auto h-3.5 w-3.5" />
            )}
          </button>

          {mediaExpanded && (
            <div className="px-4 pb-4">
              {showVideo ? (
                // key={artifactUrl} forces a remount when the URL changes
                // (e.g. after the auth token finishes hydrating). Without
                // this React updates the src prop in place but <video>
                // does not refetch unless .load() is called.
                <video
                  key={artifactUrl}
                  className="w-full rounded-xl border border-border/40 dark:border-zinc-700 bg-black"
                  controls
                  preload="metadata"
                  src={artifactUrl}
                  style={{ maxHeight: '360px' }}
                >
                  <source src={artifactUrl} type="video/mp4" />
                  <track kind="captions" src={EMPTY_CAPTIONS_TRACK} srcLang="en" label="Captions" />
                  Your browser does not support the video element.
                </video>
              ) : (
                <img
                  key={artifactUrl}
                  className="w-full rounded-xl border border-border/40 dark:border-zinc-700 object-contain"
                  src={artifactUrl}
                  alt={nodeOutput?.alt || 'Inference output'}
                  style={{ maxHeight: '360px' }}
                />
              )}
              <p className="mt-1.5 truncate text-xs text-muted-foreground font-mono">
                {artifactPath || fallbackArtifactUrl}
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── streaming panels ── */}
      {hasPanels && (
        <div className="border-t border-border/40 dark:border-zinc-800">
          {panels.map((panel, i) => (
            <PanelBlock key={i} panel={panel} token={token} />
          ))}
        </div>
      )}

      {/* ── adaptive card preview ── */}
      {hasAdaptiveCard && (
        <div className="border-t border-border/40 dark:border-zinc-800 px-4 py-3">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
            <Bell className="h-3.5 w-3.5" />
            Notification Card
          </p>
          <div className="rounded-xl border border-border/50 bg-muted/30 dark:bg-zinc-800/40 px-3 py-3 space-y-2.5">
            {adaptiveCard.body.map((block, i) => (
              <AdaptiveCardBlock key={i} block={block} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

FlowNodeResultCard.propTypes = {
  nodeOutput: PropTypes.object,
  nodeName: PropTypes.string,
  nodeType: PropTypes.string,
  executionId: PropTypes.string,
};

export default FlowNodeResultCard;
