import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Boxes,
  BriefcaseBusiness,
  ClipboardList,
  Clock3,
  Database,
  Filter,
  Globe2,
  ImagePlus,
  Layers3,
  Loader2,
  Megaphone,
  Plus,
  Search,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  SquareKanban,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ModelSelector from '@/components/canvas/ModelSelector';
import SourceCatalogSheet from '@/components/studio/SourceCatalogSheet';
import { canvasApi } from '@/services/canvasApiService';
import { canvasImageAttachmentsStorageKey } from '@/constants/canvas-constants';
import {
  fetchProjects,
  fetchAccessible,
  createProject,
  deleteProject,
} from '@/redux/slices/canvasSlice';

const TEMPLATES = [
  {
    icon: BarChart3,
    title: 'Revenue dashboard',
    sub: 'KPIs, region split, pipeline trend, top-deals table.',
    tags: ['postgres'],
    prompt:
      'A revenue dashboard: four KPI stats, revenue by region as bars, a 12-week pipeline trend, and a top open-deals table.',
  },
  {
    icon: SquareKanban,
    title: 'Support triage',
    sub: 'Jira queue with SLA flags + suggested KB fixes.',
    tags: ['jira', 'kb'],
    prompt:
      'A support triage board: the open Jira queue with SLA breach flags, grouped by priority, with suggested KB fixes per ticket.',
  },
  {
    icon: Users,
    title: 'Onboarding tracker',
    sub: 'Checklists per hire, progress by team, linked docs.',
    tags: ['confluence', 'kb'],
    prompt:
      'An onboarding tracker: a checklist per new hire, completion progress by team, and the linked Confluence docs for each step.',
  },
  {
    icon: Boxes,
    title: 'Inventory explorer',
    sub: 'Low-stock alerts, SKU search, supplier view.',
    tags: ['oracle'],
    prompt:
      'An inventory explorer: searchable SKUs from the Oracle ERP, low-stock alerts, and a per-supplier breakdown.',
  },
  {
    icon: Activity,
    title: 'Executive scorecard',
    sub: 'Goals, risks, owner notes, and monthly movement.',
    tags: ['warehouse', 'kb'],
    prompt:
      'An executive scorecard: company goals, KPI movement, owner notes, open risks, and a monthly trend for each metric.',
  },
  {
    icon: ShieldAlert,
    title: 'Incident command center',
    sub: 'Sev tickets, owners, timeline, customer impact.',
    tags: ['jira', 'slack'],
    prompt:
      'An incident command center: active Sev tickets, owners, timeline updates, customer impact, and next actions by team.',
  },
  {
    icon: Megaphone,
    title: 'Campaign performance',
    sub: 'Spend, leads, conversion, and channel ROI.',
    tags: ['ads', 'crm'],
    prompt:
      'A campaign performance app: spend by channel, leads generated, funnel conversion, ROI, and top follow-up opportunities.',
  },
  {
    icon: BriefcaseBusiness,
    title: 'Customer health monitor',
    sub: 'Renewal risk, usage trends, issues, CSM notes.',
    tags: ['crm', 'jira'],
    prompt:
      'A customer health monitor: renewal risk, product usage trends, open issues, CSM notes, and next-best actions.',
  },
  {
    icon: ClipboardList,
    title: 'Finance close tracker',
    sub: 'Tasks, owners, blockers, approvals, status.',
    tags: ['erp', 'sheets'],
    prompt:
      'A finance close tracker: close tasks by owner, blocker status, approval steps, due dates, and overdue exceptions.',
  },
  {
    icon: ShoppingCart,
    title: 'Vendor spend explorer',
    sub: 'Contracts, renewals, spend trend, exceptions.',
    tags: ['erp', 'contracts'],
    prompt:
      'A vendor spend explorer: contract list, renewal dates, spend trends, owner assignments, and unusual payment exceptions.',
  },
];

const MAX_IMAGE_ATTACHMENTS = 4;

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'live', label: 'Live' },
  { key: 'building', label: 'Building' },
  { key: 'draft', label: 'Draft' },
  { key: 'error', label: 'Needs attention' },
];

const STATUS_META = {
  live: {
    label: 'Live',
    dot: 'bg-emerald-500',
    badge:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300',
  },
  ready: {
    label: 'Ready',
    dot: 'bg-emerald-500',
    badge:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300',
  },
  building: {
    label: 'Building',
    dot: 'bg-blue-500',
    badge:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300',
  },
  draft: {
    label: 'Draft',
    dot: 'bg-amber-500',
    badge:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300',
  },
  error: {
    label: 'Needs attention',
    dot: 'bg-red-500',
    badge:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300',
  },
};

const asArray = (value) => (Array.isArray(value) ? value : []);

const projectName = (project) => project?.name || 'Untitled app';

const projectStage = (project, shared = false) => {
  const status = String(project?.status || '').toLowerCase();
  const hostStatus = String(project?.host_status || '').toLowerCase();
  if (project?.published_slug || shared) return 'live';
  if (status === 'error' || hostStatus === 'host_error') return 'error';
  if (
    status === 'generating' ||
    hostStatus === 'provisioning' ||
    hostStatus === 'building' ||
    project?.active_session_id
  ) {
    return 'building';
  }
  if (status === 'ready' || hostStatus === 'live') return 'ready';
  return 'draft';
};

const projectTimestamp = (project) => {
  const raw =
    project?.updated_at ||
    project?.created_at ||
    project?.published_data_at ||
    project?.last_opened_at ||
    '';
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
};

const formatShortDate = (project) => {
  const time = projectTimestamp(project);
  if (!time) return null;
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(time);
};

const matchesProject = (project, query) => {
  const haystack = [
    projectName(project),
    project?.prompt,
    project?.status,
    project?.host_status,
    project?.git_branch,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
};

const sortProjects = (items, sortBy) =>
  [...items].sort((a, b) => {
    if (sortBy === 'name') return projectName(a).localeCompare(projectName(b));
    if (sortBy === 'status') return projectStage(a).localeCompare(projectStage(b));
    const diff = projectTimestamp(b) - projectTimestamp(a);
    return diff || (a.__index ?? 0) - (b.__index ?? 0);
  });

const formatFileSize = (bytes = 0) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 10 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
};

const createPreviewUrl = (file) => {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return '';
  return URL.createObjectURL(file);
};

const revokePreviewUrl = (url) => {
  if (!url || typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
  URL.revokeObjectURL(url);
};

const isImageFile = (file) =>
  file.type?.startsWith('image/') || /\.(avif|gif|jpe?g|png|svg|webp)$/i.test(file.name);

const createImageAttachmentToken = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const arrayBufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  if (typeof btoa === 'function') return btoa(binary);
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  throw new Error('Image attachments are not supported in this browser.');
};

const stringToBase64 = (text) => {
  if (typeof btoa === 'function') return btoa(text);
  if (typeof Buffer !== 'undefined') return Buffer.from(text).toString('base64');
  throw new Error('Image attachments are not supported in this browser.');
};

const readFileAsDataUrl = async (file) => {
  if (typeof file?.arrayBuffer === 'function') {
    const base64 = arrayBufferToBase64(await file.arrayBuffer());
    return `data:${file.type || 'application/octet-stream'};base64,${base64}`;
  }
  if (typeof file?.text === 'function') {
    const base64 = stringToBase64(await file.text());
    return `data:${file.type || 'application/octet-stream'};base64,${base64}`;
  }

  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error('Image attachments are not supported in this browser.'));
      return;
    }
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result || '')));
    reader.addEventListener('error', () => reject(new Error('Failed to read image attachment.')));
    reader.readAsDataURL(file);
  });
};

const serializeImageAttachments = async (attachments) =>
  Promise.all(
    attachments.map(async (attachment) => ({
      name: attachment.name,
      size: attachment.size,
      type: attachment.type || 'image',
      dataUrl: await readFileAsDataUrl(attachment.file),
    }))
  );

const storeImageAttachmentsForStudio = async (attachments) => {
  if (!attachments.length) return null;
  if (typeof sessionStorage === 'undefined') {
    throw new Error('Image attachments are not supported in this browser.');
  }
  const token = createImageAttachmentToken();
  const serialized = await serializeImageAttachments(attachments);
  sessionStorage.setItem(canvasImageAttachmentsStorageKey(token), JSON.stringify(serialized));
  return token;
};

function StatusBadge({ stage }) {
  const meta = STATUS_META[stage] || STATUS_META.draft;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${meta.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

function StatTile({ icon: Icon, label, value }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-2.5">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        <span className="text-[11px] font-medium">{label}</span>
      </div>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  );
}

function SourceChip({ source, onRemove }) {
  return (
    <span
      className="inline-flex max-w-full items-center gap-1.5 rounded-md border bg-muted/60 py-1 pl-2 pr-1 text-xs"
      title={`${source.provider || source.kind} - ${source.name}`}
    >
      <Database className="h-3 w-3 shrink-0 text-primary" />
      <span className="max-w-[11rem] truncate font-medium">{source.name}</span>
      <button
        type="button"
        onClick={() => onRemove(source.name)}
        aria-label={`Remove ${source.name}`}
        className="rounded p-0.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function ImageAttachmentChip({ attachment, onRemove }) {
  return (
    <span
      className="inline-flex max-w-full items-center gap-1.5 rounded-md border bg-muted/60 py-1 pl-1 pr-1 text-xs"
      title={`${attachment.name} - ${formatFileSize(attachment.size)}`}
    >
      <span className="grid h-6 w-6 shrink-0 place-items-center overflow-hidden rounded bg-background">
        {attachment.previewUrl ? (
          <img
            src={attachment.previewUrl}
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
        ) : (
          <ImagePlus className="h-3.5 w-3.5 text-primary" />
        )}
      </span>
      <span className="min-w-0">
        <span className="block max-w-[9rem] truncate font-medium">{attachment.name}</span>
        <span className="block text-[10px] leading-none text-muted-foreground">
          {formatFileSize(attachment.size)}
        </span>
      </span>
      <button
        type="button"
        onClick={() => onRemove(attachment.id)}
        aria-label={`Remove image ${attachment.name}`}
        className="rounded p-0.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function TemplateButton({ template, onApply }) {
  const Icon = template.icon;
  return (
    <button
      type="button"
      data-testid={`canvas-template-${template.title.toLowerCase().replace(/\s+/g, '-')}`}
      onClick={() => onApply(template)}
      className="rounded-lg border bg-card p-2.5 text-left transition hover:border-primary/40 hover:bg-muted/30"
    >
      <span className="flex items-start gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
          <Icon className="h-3.5 w-3.5" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{template.title}</span>
          <span className="mt-0.5 block line-clamp-2 text-xs leading-snug text-muted-foreground">
            {template.sub}
          </span>
        </span>
      </span>
      <span className="mt-2 flex flex-wrap gap-1">
        {template.tags.map((tag) => (
          <span
            key={tag}
            className="rounded border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
          >
            {tag}
          </span>
        ))}
      </span>
    </button>
  );
}

function ConnectorPreview({ connectors, loading, onOpenCatalog }) {
  const ready = connectors.filter((c) => c.state === 'ready');
  const preview = (ready.length ? ready : connectors).slice(0, 4);

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Available data</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {ready.length ? `${ready.length} ready connectors` : 'Connector catalog'}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={onOpenCatalog}
        >
          <Plus className="h-3.5 w-3.5" />
          Add source
        </Button>
      </div>

      <div className="mt-3 space-y-2">
        {loading ? (
          [0, 1, 2].map((i) => <Skeleton key={i} className="h-9 rounded-md" />)
        ) : preview.length > 0 ? (
          preview.map((connector) => (
            <div
              key={`${connector.kind}-${connector.name}`}
              className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-2"
            >
              <Database className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium">{connector.name}</span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {connector.sub || connector.kind || connector.hint || 'Data source'}
                </span>
              </span>
              <span className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {connector.state || 'ready'}
              </span>
            </div>
          ))
        ) : (
          <div className="rounded-md border border-dashed px-3 py-5 text-center text-xs text-muted-foreground">
            No connectors returned yet.
          </div>
        )}
      </div>
    </div>
  );
}

function AppShortcutList({ title, items, onOpen, emptyLabel }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-sm font-semibold">{title}</p>
      <div className="mt-3 space-y-2">
        {items.length > 0 ? (
          items.slice(0, 3).map((project) => (
            <button
              type="button"
              key={`${title}-${project.id}`}
              onClick={() => onOpen(project)}
              className="flex w-full items-center gap-2 rounded-md border bg-background px-2.5 py-2 text-left transition hover:border-primary/40 hover:bg-muted/30"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  STATUS_META[projectStage(project, title === 'Shared live')]?.dot ||
                  STATUS_META.draft.dot
                }`}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium">{projectName(project)}</span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {project.prompt || project.git_branch || project.status || 'Canvas app'}
                </span>
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </button>
          ))
        ) : (
          <p className="rounded-md border border-dashed px-3 py-4 text-xs text-muted-foreground">
            {emptyLabel}
          </p>
        )}
      </div>
    </div>
  );
}

function AppCard({ project, shared = false, onOpen, onDelete }) {
  const stage = projectStage(project, shared);
  const dateLabel = formatShortDate(project);

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => onOpen(project)}
        className="flex h-full min-h-[10rem] w-full flex-col rounded-lg border bg-card p-4 text-left transition hover:border-primary/40 hover:bg-muted/20 hover:shadow-sm"
      >
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{projectName(project)}</span>
            <span className="mt-1 block line-clamp-2 text-xs leading-relaxed text-muted-foreground">
              {project.prompt || project.git_branch || 'Canvas app'}
            </span>
          </span>
          <StatusBadge stage={stage} />
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4 text-[11px] text-muted-foreground">
          {project.published_slug || shared ? (
            <span className="rounded-md border bg-background px-2 py-1">Published</span>
          ) : null}
          {project.active_session_id ? (
            <span className="rounded-md border bg-background px-2 py-1">Active session</span>
          ) : null}
          {project.last_session_id && !project.active_session_id ? (
            <span className="rounded-md border bg-background px-2 py-1">Has history</span>
          ) : null}
          {project.host_status ? (
            <span className="rounded-md border bg-background px-2 py-1">{project.host_status}</span>
          ) : null}
          {dateLabel ? (
            <span className="ml-auto inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1">
              <Clock3 className="h-3 w-3" />
              {dateLabel}
            </span>
          ) : null}
        </div>
      </button>

      {onDelete ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onDelete(project);
          }}
          aria-label="Delete app"
          className="absolute right-2 top-2 rounded-md border bg-background/95 p-1.5 text-muted-foreground opacity-100 shadow-sm transition hover:bg-destructive/10 hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}

export default function CanvasProjects() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const {
    projects = [],
    projectsLoading,
    accessible = [],
    accessibleLoading,
  } = useSelector((state) => state.canvas);

  const [prompt, setPrompt] = useState('');
  const [starting, setStarting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [pickedSources, setPickedSources] = useState([]);
  const [connectors, setConnectors] = useState([]);
  const [connectorsLoading, setConnectorsLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('recent');
  const [imageAttachments, setImageAttachments] = useState([]);
  const taRef = useRef(null);
  const imageInputRef = useRef(null);
  const imageAttachmentsRef = useRef([]);

  const ownedApps = asArray(projects);
  const sharedApps = asArray(accessible);

  useEffect(() => {
    dispatch(fetchProjects());
    dispatch(fetchAccessible());
  }, [dispatch]);

  useEffect(() => {
    let cancelled = false;
    canvasApi
      .listConnectors()
      .then((res) => {
        if (!cancelled) setConnectors(asArray(res?.data));
      })
      .catch(() => {
        if (!cancelled) setConnectors([]);
      })
      .finally(() => {
        if (!cancelled) setConnectorsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      dispatch(fetchProjects());
    }, 5000);
    return () => window.clearInterval(timer);
  }, [dispatch]);

  useEffect(() => {
    imageAttachmentsRef.current = imageAttachments;
  }, [imageAttachments]);

  useEffect(
    () => () => {
      imageAttachmentsRef.current.forEach((attachment) => revokePreviewUrl(attachment.previewUrl));
    },
    []
  );

  const stats = useMemo(() => {
    const building = ownedApps.filter((project) => projectStage(project) === 'building').length;
    const live =
      ownedApps.filter((project) => ['live', 'ready'].includes(projectStage(project))).length +
      sharedApps.length;
    return {
      owned: ownedApps.length,
      shared: sharedApps.length,
      live,
      building,
    };
  }, [ownedApps, sharedApps]);

  const filteredOwned = useMemo(() => {
    const q = query.trim().toLowerCase();
    const indexed = ownedApps.map((project, index) => ({ ...project, __index: index }));
    return sortProjects(
      indexed.filter((project) => {
        const stage = projectStage(project);
        const stageMatch =
          statusFilter === 'all' ||
          stage === statusFilter ||
          (statusFilter === 'live' && stage === 'ready');
        return stageMatch && (!q || matchesProject(project, q));
      }),
      sortBy
    );
  }, [ownedApps, query, sortBy, statusFilter]);

  const filteredShared = useMemo(() => {
    const q = query.trim().toLowerCase();
    const indexed = sharedApps.map((project, index) => ({ ...project, __index: index }));
    return sortProjects(
      indexed.filter((project) => {
        const stage = projectStage(project, true);
        const stageMatch =
          statusFilter === 'all' ||
          statusFilter === 'live' ||
          stage === statusFilter ||
          (statusFilter === 'ready' && stage === 'live');
        return stageMatch && (!q || matchesProject(project, q));
      }),
      sortBy
    );
  }, [query, sharedApps, sortBy, statusFilter]);

  const recentOwned = useMemo(() => sortProjects(ownedApps, 'recent'), [ownedApps]);

  // SourceCatalogSheet emits a source cfg ({ kind, connRef, provider, name, ... }). Dedup by name,
  // mirroring the backend AddSource (idempotent replace-by-name).
  const addPickedSource = (cfg) => {
    setPickedSources((prev) => [...prev.filter((source) => source.name !== cfg.name), cfg]);
    setCatalogOpen(false);
  };

  const removePickedSource = (name) =>
    setPickedSources((prev) => prev.filter((source) => source.name !== name));

  const handleImageAttachments = (event) => {
    const files = Array.from(event.target.files || []);
    const imageFiles = files.filter(isImageFile);

    if (imageFiles.length !== files.length) {
      toast.warning('Only image files can be attached to the Canvas prompt.');
    }

    const availableSlots = Math.max(MAX_IMAGE_ATTACHMENTS - imageAttachmentsRef.current.length, 0);
    const acceptedFiles = imageFiles.slice(0, availableSlots);

    if (imageFiles.length && !acceptedFiles.length) {
      toast.warning(`Canvas supports up to ${MAX_IMAGE_ATTACHMENTS} images for a new build.`);
    } else if (imageFiles.length > acceptedFiles.length) {
      toast.warning(`Added ${acceptedFiles.length} images. Limit is ${MAX_IMAGE_ATTACHMENTS}.`);
    }

    if (acceptedFiles.length) {
      const nextAttachments = acceptedFiles.map((file) => ({
        id: `${file.name}-${file.size}-${file.lastModified}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2)}`,
        name: file.name,
        size: file.size,
        type: file.type || 'image',
        file,
        previewUrl: createPreviewUrl(file),
      }));
      setImageAttachments((prev) => [...prev, ...nextAttachments]);
    }

    event.target.value = '';
  };

  const removeImageAttachment = (id) => {
    const attachment = imageAttachmentsRef.current.find((item) => item.id === id);
    revokePreviewUrl(attachment?.previewUrl);
    setImageAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const startBuilding = async (text) => {
    const p = ((text ?? prompt) || '').trim();
    if (starting) return;
    setStarting(true);
    let imageToken = null;
    try {
      imageToken = await storeImageAttachmentsForStudio(imageAttachments);
      const project = await dispatch(createProject('')).unwrap();
      const failed = [];
      for (const src of pickedSources) {
        try {
          await canvasApi.addSource(project.id, src);
        } catch {
          failed.push(src.name);
        }
      }
      if (failed.length) {
        toast.warning(
          `Couldn't attach ${failed.join(', ')} - you can add it from the studio once inside.`
        );
      }
      const params = [];
      if (p) params.push(`prompt=${encodeURIComponent(p)}`);
      if (imageToken) params.push(`imageToken=${encodeURIComponent(imageToken)}`);
      const queryString = params.join('&');
      navigate(`/canvas/${project.id}${queryString ? `?${queryString}` : ''}`);
    } catch (err) {
      if (imageToken) {
        sessionStorage.removeItem(canvasImageAttachmentsStorageKey(imageToken));
      }
      toast.error(typeof err === 'string' ? err : 'Failed to create canvas');
      setStarting(false);
    }
  };

  const applyTemplate = (template) => {
    setPrompt(template.prompt);
    taRef.current?.focus();
  };

  const openOwned = (project) => navigate(`/canvas/${project.id}`);
  const openShared = (project) =>
    navigate(
      project.published_slug ? `/canvas/p/${project.published_slug}` : `/canvas/${project.id}`
    );

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await dispatch(deleteProject(deleteTarget.id)).unwrap();
      toast.success('App deleted');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to delete app');
    } finally {
      setDeleting(false);
    }
  };

  const noFilteredApps =
    !projectsLoading &&
    !accessibleLoading &&
    filteredOwned.length === 0 &&
    filteredShared.length === 0;

  return (
    <div className="min-h-full bg-background">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <header className="border-b pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-md border bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Aziron Canvas
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                What should we build?
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
                Start with a prompt, attach data sources, or reopen an app already in motion.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:w-[34rem]">
              <StatTile icon={Layers3} label="Your apps" value={stats.owned} />
              <StatTile icon={Globe2} label="Shared" value={stats.shared} />
              <StatTile icon={Activity} label="Ready/live" value={stats.live} />
              <StatTile icon={Sparkles} label="Building" value={stats.building} />
            </div>
          </div>
        </header>

        <section className="grid gap-4 py-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="rounded-lg border bg-card p-4 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-base font-semibold">Create an app</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  The first build opens in Canvas Studio.
                </p>
              </div>
              <div className="w-full sm:w-64">
                <ModelSelector />
              </div>
            </div>

            <div className="mt-3 rounded-lg border bg-background p-3 focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/30">
              <textarea
                ref={taRef}
                rows={3}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) startBuilding();
                }}
                placeholder="A dashboard of revenue by region, with our top open deals from the warehouse..."
                className="min-h-[5.25rem] w-full resize-none bg-transparent px-1 py-1 text-sm leading-6 outline-none placeholder:text-muted-foreground"
              />
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                aria-label="Attach images"
                className="sr-only"
                onChange={handleImageAttachments}
              />
              <div className="flex flex-col gap-2 border-t pt-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCatalogOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-dashed px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                  >
                    {pickedSources.length ? (
                      <Plus className="h-3.5 w-3.5" />
                    ) : (
                      <Database className="h-3.5 w-3.5" />
                    )}
                    {pickedSources.length ? 'Add source' : 'Add data source'}
                  </button>
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-dashed px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {imageAttachments.length ? 'Add image' : 'Attach image'}
                  </button>
                  {pickedSources.map((source) => (
                    <SourceChip key={source.name} source={source} onRemove={removePickedSource} />
                  ))}
                  {imageAttachments.map((attachment) => (
                    <ImageAttachmentChip
                      key={attachment.id}
                      attachment={attachment}
                      onRemove={removeImageAttachment}
                    />
                  ))}
                </div>
                <Button
                  type="button"
                  onClick={() => startBuilding()}
                  disabled={starting}
                  className="shrink-0 gap-1.5"
                >
                  {starting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Start building
                </Button>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5" />
                Starter ideas
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                {TEMPLATES.map((template) => (
                  <TemplateButton
                    key={template.title}
                    template={template}
                    onApply={applyTemplate}
                  />
                ))}
              </div>
            </div>
          </div>

          <aside className="space-y-4">
            <ConnectorPreview
              connectors={connectors}
              loading={connectorsLoading}
              onOpenCatalog={() => setCatalogOpen(true)}
            />
            <AppShortcutList
              title="Recent apps"
              items={recentOwned}
              onOpen={openOwned}
              emptyLabel="Your apps will appear here after the first draft is created."
            />
            <AppShortcutList
              title="Shared live"
              items={sharedApps}
              onOpen={openShared}
              emptyLabel="Shared published apps will appear here."
            />
          </aside>
        </section>

        <section className="border-t pt-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-semibold">App workspace</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Owned drafts, live builds, and published apps available to you.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="relative block sm:w-72">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search apps"
                  className="h-9 w-full rounded-md border bg-background py-2 pl-8 pr-3 text-sm outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                <Filter className="h-3.5 w-3.5" />
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                  aria-label="Sort apps"
                  className="h-9 rounded-md border bg-background px-2 text-sm text-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                >
                  <option value="recent">Recent</option>
                  <option value="name">Name</option>
                  <option value="status">Status</option>
                </select>
              </label>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {FILTERS.map((filter) => {
              const active = statusFilter === filter.key;
              return (
                <button
                  key={filter.key}
                  type="button"
                  aria-label={`Filter by ${filter.label}`}
                  onClick={() => setStatusFilter(filter.key)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-primary/50 bg-primary/10 text-primary'
                      : 'bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>

          {projectsLoading || accessibleLoading ? (
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((item) => (
                <Skeleton key={item} className="h-40 rounded-lg" />
              ))}
            </div>
          ) : noFilteredApps ? (
            <div className="mt-5 rounded-lg border border-dashed px-4 py-10 text-center">
              <p className="text-sm font-medium">
                {query || statusFilter !== 'all' ? 'No apps match those filters' : 'No apps yet'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {query || statusFilter !== 'all'
                  ? 'Adjust the search or status filter.'
                  : 'Create a draft from the composer above.'}
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-8">
              {filteredOwned.length > 0 ? (
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Your apps
                    </p>
                    <span className="rounded-md border bg-background px-2 py-1 text-[11px] text-muted-foreground">
                      {filteredOwned.length}
                    </span>
                  </div>
                  <div
                    data-testid="canvas-owned-grid"
                    className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
                  >
                    {filteredOwned.map((project) => (
                      <AppCard
                        key={project.id}
                        project={project}
                        onOpen={openOwned}
                        onDelete={setDeleteTarget}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {filteredShared.length > 0 ? (
                <div>
                  <div className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Globe2 className="h-3.5 w-3.5" />
                    Available to you
                  </div>
                  <div
                    data-testid="canvas-shared-grid"
                    className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
                  >
                    {filteredShared.map((project) => (
                      <AppCard key={project.id} project={project} shared onOpen={openShared} />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>

      <SourceCatalogSheet
        open={catalogOpen}
        onOpenChange={setCatalogOpen}
        onSave={addPickedSource}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete app?"
        description={`"${deleteTarget?.name || 'Untitled app'}" and its history will be permanently removed. This can't be undone.`}
        confirmText="Delete"
      />
    </div>
  );
}
