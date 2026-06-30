import React, { useMemo, useContext, useState, createContext } from 'react';
import { createRenderer } from '@json-render/react';
import PropTypes from 'prop-types';
import {
  FileText,
  Calendar,
  Building2,
  DollarSign,
  Shield,
  Users,
  Layers,
  FileCheck,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// Context that FactRowImpl consumes to support inline editing.
// Value: { editable: bool, onValueChange: (path: string[], rawValue: any) => void } | null
const MetadataEditContext = createContext(null);

// Pure deep-set helper — creates new objects along the path (no mutation).
function setDeep(obj, path, value) {
  if (!path || path.length === 0) return value;
  const [head, ...rest] = path;
  const current = typeof obj === 'object' && obj !== null ? obj : {};
  return {
    ...current,
    [head]: rest.length === 0 ? value : setDeep(current[head], rest, value),
  };
}

// ─── Scalar formatting ────────────────────────────────────────────────────────

const DATE_RE = /^\d{4}-\d{2}-\d{2}(T.*)?$/;
const CURRENCY_KEYS = /fee|amount|value|price|salary|cost|total|billing|payment|revenue|budget/i;
const PERCENT_KEYS = /percent|percentage|rate_percent|_pct|gst_rate/i;

function formatScalar(key, value) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value === null || value === undefined || value === '') return '—';

  // Nested object inside a scalar context (e.g. table cell) → join non-empty leaf values
  if (typeof value === 'object' && !Array.isArray(value)) {
    const parts = Object.values(value)
      .filter((v) => v !== null && v !== undefined && v !== '')
      .map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v)));
    return parts.join(' · ') || '—';
  }

  // Array inside a scalar context → comma-join
  if (Array.isArray(value)) {
    return (
      value
        .filter((v) => v !== null && v !== undefined)
        .map(String)
        .join(', ') || '—'
    );
  }

  const str = String(value);

  if (DATE_RE.test(str)) {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(str));
    } catch {
      return str;
    }
  }

  if (typeof value === 'number') {
    if (PERCENT_KEYS.test(key)) return `${value}%`;
    if (CURRENCY_KEYS.test(key)) {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
      }).format(value);
    }
    return new Intl.NumberFormat('en-IN').format(value);
  }

  return str;
}

function toTitle(key) {
  return String(key)
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// ─── Section icon map ─────────────────────────────────────────────────────────

const SECTION_ICONS = {
  parties: Building2,
  party: Building2,
  client: Building2,
  vendor: Building2,
  contact: Users,
  contacts: Users,
  signatories: Users,
  signatory: Users,
  team: Users,
  financial: DollarSign,
  finance: DollarSign,
  payment: DollarSign,
  pricing: DollarSign,
  dates: Calendar,
  timeline: Calendar,
  schedule: Calendar,
  legal: Shield,
  termination: Shield,
  compliance: Shield,
  governing: Shield,
  scope: Layers,
  deliverables: Layers,
  engagement: Layers,
  objectives: Layers,
  document: FileCheck,
  identity: FileCheck,
};

function getSectionIcon(key) {
  const k = key.toLowerCase();
  for (const [pattern, Icon] of Object.entries(SECTION_ICONS)) {
    if (k.includes(pattern)) return Icon;
  }
  return FileText;
}

// ─── Spec builder ─────────────────────────────────────────────────────────────

let _idCounter = 0;
const nextId = (prefix) => `${prefix}-${++_idCounter}`;

// path — full path from metadata root to `value` (already includes `key`)
function processValue(key, value, elements, path = []) {
  if (value === null || value === undefined) return [];

  // Array
  if (Array.isArray(value)) {
    if (value.length === 0) return [];

    // All primitives → tag list
    if (value.every((v) => typeof v !== 'object' || v === null)) {
      const id = nextId('tags');
      elements[id] = {
        type: 'LabeledTagList',
        props: { label: toTitle(key), tags: value.map(String) },
        children: [],
      };
      return [id];
    }

    // Objects → table
    if (value.every((v) => typeof v === 'object' && v !== null && !Array.isArray(v))) {
      const allCols = [...new Set(value.flatMap((obj) => Object.keys(obj)))];
      const id = nextId('table');
      elements[id] = {
        type: 'LabeledDataTable',
        props: {
          label: toTitle(key),
          columns: allCols,
          rows: value.map((row) =>
            Object.fromEntries(allCols.map((c) => [c, formatScalar(c, row[c] ?? '')]))
          ),
        },
        children: [],
      };
      return [id];
    }

    // Mixed → tag list (stringify everything)
    const id = nextId('tags');
    elements[id] = {
      type: 'LabeledTagList',
      props: { label: toTitle(key), tags: value.map(String) },
      children: [],
    };
    return [id];
  }

  // Nested object
  if (typeof value === 'object' && value !== null) {
    const cardId = nextId('nested');
    const childIds = [];
    for (const [k, v] of Object.entries(value)) {
      childIds.push(...processValue(k, v, elements, [...path, k]));
    }
    elements[cardId] = { type: 'NestedCard', props: { title: toTitle(key) }, children: childIds };
    return [cardId];
  }

  // Scalar — store raw value + path so FactRowImpl can support inline editing
  const id = nextId('fact');
  elements[id] = {
    type: 'FactRow',
    props: { label: toTitle(key), value: formatScalar(key, value), path, rawValue: value },
    children: [],
  };
  return [id];
}

function buildSpec(metadata) {
  _idCounter = 0;
  const elements = {};

  const sectionIds = [];

  for (const [key, value] of Object.entries(metadata ?? {})) {
    if (value === null || value === undefined) continue;

    const sectionId = nextId('section');
    const childIds = [];

    if (typeof value === 'object' && !Array.isArray(value)) {
      // Object → expand children directly into section card, threading paths
      for (const [k, v] of Object.entries(value)) {
        childIds.push(...processValue(k, v, elements, [key, k]));
      }
    } else {
      // Array or scalar at top level
      childIds.push(...processValue(key, value, elements, [key]));
    }

    if (childIds.length === 0) continue;

    elements[sectionId] = {
      type: 'SectionCard',
      props: { title: toTitle(key), sectionKey: key },
      children: childIds,
    };
    sectionIds.push(sectionId);
  }

  elements['root'] = { type: 'Container', props: {}, children: sectionIds };

  return { root: 'root', elements };
}

// ─── Component implementations ────────────────────────────────────────────────

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileInfoStripImpl({
  docType,
  version,
  fileName,
  fileSize,
  status,
  id,
  collectionId,
  createdAt,
}) {
  const statusColors = {
    completed: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    extracting: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    processing: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    pending: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
    failed: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  };
  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3 mb-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
        <span className="font-semibold text-sm text-foreground">{docType}</span>
        {version && <span className="text-xs text-muted-foreground">v{version}</span>}
        <span
          className={cn(
            'text-xs font-medium px-2 py-0.5 rounded-full',
            statusColors[status] ?? statusColors.pending
          )}
        >
          {status}
        </span>
        <span className="text-xs text-muted-foreground truncate max-w-[260px]" title={fileName}>
          {fileName}
        </span>
        {fileSize && <span className="text-xs text-muted-foreground">{formatBytes(fileSize)}</span>}
      </div>
      {(id || collectionId) && (
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1.5 text-[10px] text-muted-foreground font-mono">
          {id && <span>doc: {id.slice(0, 8)}…</span>}
          {collectionId && <span>kb: {collectionId.slice(0, 8)}…</span>}
          {createdAt && (
            <span>
              {new Date(createdAt).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

DynamicMetadataViewer.propTypes = {
  fileInfo: PropTypes.shape({
    id: PropTypes.string,
    projectId: PropTypes.string,
    documentType: PropTypes.string,
    fileName: PropTypes.string,
    fileSize: PropTypes.number,
    mimeType: PropTypes.string,
    version: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    azironFileMetadataId: PropTypes.string,
    azironCollectionId: PropTypes.string,
    extractionStatus: PropTypes.string,
    createdAt: PropTypes.string,
  }),
  metadata: PropTypes.object,
  loading: PropTypes.bool,
  editable: PropTypes.bool,
  onMetadataChange: PropTypes.func,
};

function SectionCardImpl({ title, sectionKey, children }) {
  const iconEl = React.createElement(getSectionIcon(sectionKey ?? title), {
    className: 'h-3.5 w-3.5 text-muted-foreground shrink-0',
  });
  return (
    <div className="mb-3 rounded-lg border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 bg-muted/30 border-b border-border">
        {iconEl}
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h3>
      </div>
      <div className="px-4 py-3 space-y-1.5">{children}</div>
    </div>
  );
}

function NestedCardImpl({ title, children }) {
  return (
    <div className="ml-1 mt-1 mb-1 rounded border border-border/60 overflow-hidden">
      <div className="px-3 py-1 bg-muted/20 border-b border-border/60">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
          {title}
        </span>
      </div>
      <div className="px-3 py-2 space-y-1">{children}</div>
    </div>
  );
}

function FactRowImpl({ label, value, path, rawValue }) {
  const ctx = useContext(MetadataEditContext);
  const isEditable = ctx?.editable && Array.isArray(path) && path.length > 0;
  const [isEditing, setIsEditing] = useState(false);
  const [localValue, setLocalValue] = useState('');

  const isLong = String(value).length > 80;

  function startEdit() {
    setLocalValue(rawValue !== null && rawValue !== undefined ? String(rawValue) : '');
    setIsEditing(true);
  }

  function commitEdit() {
    setIsEditing(false);
    if (!ctx || !path) return;
    // Preserve the original type when possible
    let parsed = localValue;
    if (typeof rawValue === 'number') {
      const n = Number(localValue);
      parsed = Number.isNaN(n) ? localValue : n;
    } else if (typeof rawValue === 'boolean') {
      parsed = localValue === 'true' || localValue === '1';
    }
    ctx.onValueChange(path, parsed);
  }

  function cancelEdit() {
    setIsEditing(false);
  }

  if (isEditing) {
    return (
      <div className={cn('flex gap-3 text-sm py-0.5', isLong && 'flex-col gap-0.5')}>
        <span className={cn('text-muted-foreground text-xs shrink-0', !isLong && 'w-36 pt-0.5')}>
          {label}
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <input
            autoFocus
            className="min-w-0 flex-1 rounded border border-input bg-background px-2 py-0.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            value={localValue}
            onChange={(e) => setLocalValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitEdit();
              if (e.key === 'Escape') cancelEdit();
            }}
            onBlur={commitEdit}
          />
          <button
            type="button"
            // Prevent onBlur from firing on the input before this click registers
            onMouseDown={(e) => e.preventDefault()}
            onClick={commitEdit}
            className="shrink-0 rounded p-0.5 text-primary hover:bg-primary/10"
            title="Save"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={cancelEdit}
            className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted"
            title="Cancel"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('group flex gap-3 text-sm py-0.5', isLong && 'flex-col gap-0.5')}>
      <span className={cn('text-muted-foreground text-xs shrink-0', !isLong && 'w-36 pt-0.5')}>
        {label}
      </span>
      <span className="flex items-start gap-1 break-words text-sm leading-snug text-foreground">
        {value}
        {isEditable && (
          <button
            type="button"
            onClick={startEdit}
            className="ml-0.5 shrink-0 rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover:opacity-100"
            title="Edit value"
          >
            <Pencil className="h-3 w-3" />
          </button>
        )}
      </span>
    </div>
  );
}

function LabeledTagListImpl({ label, tags }) {
  return (
    <div className="flex flex-col gap-1 py-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-1">
        {(tags ?? []).map((tag, i) => (
          <span
            key={i}
            className="px-2 py-0.5 text-xs rounded-full bg-primary/10 text-primary border border-primary/20 leading-tight"
          >
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}

function LabeledDataTableImpl({ label, columns, rows }) {
  return (
    <div className="py-0.5">
      {label && <span className="text-xs text-muted-foreground block mb-1">{label}</span>}
      <div className="overflow-x-auto rounded border border-border">
        <table className="w-full text-xs">
          <thead className="bg-muted/30">
            <tr>
              {(columns ?? []).map((col) => (
                <th
                  key={col}
                  className="text-left py-1.5 px-3 font-medium text-muted-foreground capitalize whitespace-nowrap"
                >
                  {col.replaceAll('_', ' ')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((row, i) => (
              <tr key={i} className="border-t border-border hover:bg-muted/20">
                {(columns ?? []).map((col) => (
                  <td
                    key={col}
                    className="py-1.5 px-3 text-foreground max-w-[200px] truncate"
                    title={String(row[col] ?? '')}
                  >
                    {String(row[col] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── json-render renderer ─────────────────────────────────────────────────────

function RendererContainer({ children }) {
  return <div className="space-y-0">{children}</div>;
}

function RendererFileInfoStrip({ element }) {
  return <FileInfoStripImpl {...element.props} />;
}

function RendererSectionCard({ element, children }) {
  return (
    <SectionCardImpl title={element.props.title} sectionKey={element.props.sectionKey}>
      {children}
    </SectionCardImpl>
  );
}

function RendererNestedCard({ element, children }) {
  return <NestedCardImpl title={element.props.title}>{children}</NestedCardImpl>;
}

function RendererFactRow({ element }) {
  return (
    <FactRowImpl
      label={element.props.label}
      value={element.props.value}
      path={element.props.path}
      rawValue={element.props.rawValue}
    />
  );
}

function RendererLabeledTagList({ element }) {
  return <LabeledTagListImpl label={element.props.label} tags={element.props.tags} />;
}

function RendererLabeledDataTable({ element }) {
  return (
    <LabeledDataTableImpl
      label={element.props.label}
      columns={element.props.columns}
      rows={element.props.rows}
    />
  );
}

const scalarPropType = PropTypes.oneOfType([PropTypes.string, PropTypes.number, PropTypes.bool]);

const metadataValuePropType = PropTypes.oneOfType([
  scalarPropType,
  PropTypes.array,
  PropTypes.object,
]);

const rendererElementPropType = (propsShape) =>
  PropTypes.shape({
    props: PropTypes.shape(propsShape).isRequired,
  });

FileInfoStripImpl.propTypes = {
  docType: PropTypes.string,
  version: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  fileName: PropTypes.string,
  fileSize: PropTypes.number,
  status: PropTypes.string,
  id: PropTypes.string,
  collectionId: PropTypes.string,
  createdAt: PropTypes.string,
};

SectionCardImpl.propTypes = {
  title: PropTypes.string,
  sectionKey: PropTypes.string,
  children: PropTypes.node,
};

NestedCardImpl.propTypes = {
  title: PropTypes.string,
  children: PropTypes.node,
};

FactRowImpl.propTypes = {
  label: PropTypes.string,
  value: PropTypes.node,
  path: PropTypes.arrayOf(PropTypes.string),
  rawValue: metadataValuePropType,
};

LabeledTagListImpl.propTypes = {
  label: PropTypes.string,
  tags: PropTypes.arrayOf(PropTypes.node),
};

LabeledDataTableImpl.propTypes = {
  label: PropTypes.string,
  columns: PropTypes.arrayOf(PropTypes.string),
  rows: PropTypes.arrayOf(PropTypes.object),
};

RendererContainer.propTypes = {
  children: PropTypes.node,
};

RendererFileInfoStrip.propTypes = {
  element: rendererElementPropType({
    docType: PropTypes.string,
    version: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    fileName: PropTypes.string,
    fileSize: PropTypes.number,
    status: PropTypes.string,
    id: PropTypes.string,
    collectionId: PropTypes.string,
    createdAt: PropTypes.string,
  }).isRequired,
};

RendererSectionCard.propTypes = {
  element: rendererElementPropType({
    title: PropTypes.string,
    sectionKey: PropTypes.string,
  }).isRequired,
  children: PropTypes.node,
};

RendererNestedCard.propTypes = {
  element: rendererElementPropType({
    title: PropTypes.string,
  }).isRequired,
  children: PropTypes.node,
};

RendererFactRow.propTypes = {
  element: rendererElementPropType({
    label: PropTypes.string,
    value: PropTypes.node,
    path: PropTypes.arrayOf(PropTypes.string),
    rawValue: metadataValuePropType,
  }).isRequired,
};

RendererLabeledTagList.propTypes = {
  element: rendererElementPropType({
    label: PropTypes.string,
    tags: PropTypes.arrayOf(PropTypes.node),
  }).isRequired,
};

RendererLabeledDataTable.propTypes = {
  element: rendererElementPropType({
    label: PropTypes.string,
    columns: PropTypes.arrayOf(PropTypes.string),
    rows: PropTypes.arrayOf(PropTypes.object),
  }).isRequired,
};

const MetadataRenderer = createRenderer(
  // catalog arg is unused internally by createRenderer — components map is the registry
  {},
  {
    Container: RendererContainer,
    FileInfoStrip: RendererFileInfoStrip,
    SectionCard: RendererSectionCard,
    NestedCard: RendererNestedCard,
    FactRow: RendererFactRow,
    LabeledTagList: RendererLabeledTagList,
    LabeledDataTable: RendererLabeledDataTable,
  }
);

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonCard({ rows = 3 }) {
  return (
    <div className="mb-3 rounded-lg border border-border overflow-hidden animate-pulse">
      <div className="h-8 bg-muted/50 border-b border-border" />
      <div className="px-4 py-3 space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex gap-3">
            <div className="h-3 w-28 rounded bg-muted" />
            <div
              className="h-3 flex-1 rounded bg-muted/60"
              style={{ maxWidth: `${60 + ((i * 13) % 30)}%` }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function SkeletonFileInfo() {
  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3 mb-3 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="h-4 w-4 rounded bg-muted" />
        <div className="h-4 w-16 rounded bg-muted" />
        <div className="h-4 w-12 rounded bg-muted/60" />
        <div className="h-4 w-48 rounded bg-muted/40" />
      </div>
    </div>
  );
}

// ─── Public component ─────────────────────────────────────────────────────────

/**
 * DynamicMetadataViewer
 *
 * Renders extracted document metadata using json-render + custom components.
 * Shows a skeleton while extraction is in progress.
 *
 * Props:
 *  fileInfo         — { id, projectId, documentType, fileName, fileSize, mimeType,
 *                      version, azironFileMetadataId, azironCollectionId,
 *                      extractionStatus, createdAt }
 *  metadata         — extracted_metadata object (empty {} while loading)
 *  loading          — true while status is pending/extracting/processing
 *  editable         — when true, scalar fields show a pencil icon on hover for inline editing
 *  onMetadataChange — (newMetadata: object) => void — called on each inline field edit
 */
SkeletonCard.propTypes = {
  rows: PropTypes.number,
};

export default function DynamicMetadataViewer({
  fileInfo,
  metadata,
  loading,
  editable = false,
  onMetadataChange,
}) {
  const spec = useMemo(() => {
    if (loading || !metadata || Object.keys(metadata).length === 0) return null;
    return buildSpec(metadata);
  }, [metadata, loading]);

  // Build stable edit context (recreated when metadata/callbacks change)
  const editContextValue = useMemo(() => {
    if (!editable || !onMetadataChange) return null;
    return {
      editable: true,
      onValueChange: (path, newValue) => {
        const updatedMetadata = setDeep(metadata ?? {}, path, newValue);
        onMetadataChange(updatedMetadata);
      },
    };
  }, [editable, onMetadataChange, metadata]);

  return (
    <div className="flex flex-col gap-0">
      {/* File info strip — always show immediately */}
      {fileInfo ? (
        <FileInfoStripImpl
          docType={fileInfo.documentType}
          version={fileInfo.version}
          fileName={fileInfo.fileName}
          fileSize={fileInfo.fileSize}
          status={fileInfo.extractionStatus}
          id={fileInfo.id}
          collectionId={fileInfo.azironCollectionId}
          fileMetadataId={fileInfo.azironFileMetadataId}
          createdAt={fileInfo.createdAt}
        />
      ) : (
        <SkeletonFileInfo />
      )}

      {loading ? (
        <>
          <SkeletonCard rows={4} />
          <SkeletonCard rows={3} />
          <SkeletonCard rows={5} />
          <SkeletonCard rows={2} />
        </>
      ) : spec ? (
        <MetadataEditContext.Provider value={editContextValue}>
          <MetadataRenderer spec={spec} />
        </MetadataEditContext.Provider>
      ) : (
        <div className="py-8 text-center text-sm text-muted-foreground">
          No metadata extracted yet.
        </div>
      )}
    </div>
  );
}
