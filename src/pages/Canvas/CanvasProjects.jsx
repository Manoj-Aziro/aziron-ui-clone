import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Database,
  Globe,
  Loader2,
  Plus,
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
import SourceCatalogSheet from '@/components/studio/SourceCatalogSheet';
import { canvasApi } from '@/services/canvasApiService';
import {
  fetchProjects,
  fetchAccessible,
  createProject,
  deleteProject,
} from '@/redux/slices/canvasSlice';

// Starter ideas — clicking one drops its description into the prompt so the user can tweak + build.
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
];

const PDOT = {
  ready: 'bg-emerald-500',
  generating: 'bg-blue-500',
  error: 'bg-red-500',
  draft: 'bg-amber-500',
};

// A compact app pill (used for "Your apps" + "Accessible apps").
function AppPill({ project, onOpen, sub }) {
  const published = Boolean(project.published_slug);
  return (
    <button
      type="button"
      onClick={() => onOpen(project)}
      className="flex items-center gap-2.5 rounded-xl border bg-card px-3.5 py-2.5 text-left transition hover:border-primary/40 hover:shadow-sm"
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${PDOT[project.status] || PDOT.draft}`} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">
          {project.name || 'Untitled app'}
        </span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {sub || (published ? 'live' : project.status)}
        </span>
      </span>
    </button>
  );
}

export default function CanvasProjects() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { projects, projectsLoading, accessible, accessibleLoading } = useSelector((s) => s.canvas);

  const [prompt, setPrompt] = useState('');
  const [starting, setStarting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  // Data sources chosen on this landing page BEFORE a project exists. Buffered locally and attached
  // to the draft project on Start building, so the agent's very first build already knows them.
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [pickedSources, setPickedSources] = useState([]);
  const taRef = useRef(null);

  useEffect(() => {
    dispatch(fetchProjects());
    dispatch(fetchAccessible());
  }, [dispatch]);

  // SourceCatalogSheet emits a source cfg ({ kind, connRef, provider, name, ... }). Dedup by name,
  // mirroring the backend AddSource (idempotent replace-by-name).
  const addPickedSource = (cfg) => {
    setPickedSources((prev) => [...prev.filter((s) => s.name !== cfg.name), cfg]);
    setCatalogOpen(false);
  };
  const removePickedSource = (name) =>
    setPickedSources((prev) => prev.filter((s) => s.name !== name));

  // Start building: create a DRAFT project, attach any picked data sources, then drop into the
  // studio with the prompt. Sources are persisted BEFORE we navigate so the studio's first build
  // (architect → coder → reviewer) already has them in its preamble — no mid-build steering.
  const startBuilding = async (text) => {
    const p = (text ?? prompt).trim();
    if (starting) return;
    setStarting(true);
    try {
      const project = await dispatch(createProject('')).unwrap();
      // Sequential on purpose: AddSource is a read-modify-write of one .fusionx/sources.json row,
      // so parallel writes would clobber each other (last writer wins).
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
          `Couldn't attach ${failed.join(', ')} — you can add it from the studio once inside.`
        );
      }
      navigate(`/canvas/${project.id}${p ? `?prompt=${encodeURIComponent(p)}` : ''}`);
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to create canvas');
      setStarting(false);
    }
  };

  const applyTemplate = (t) => {
    setPrompt(t.prompt);
    taRef.current?.focus();
  };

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

  return (
    <div className="min-h-full bg-gradient-to-b from-primary/[0.04] via-transparent to-transparent">
      <div className="mx-auto max-w-3xl px-6 py-12">
        {/* Hero + prompt */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-indigo-400 text-white shadow-lg shadow-primary/25">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">
            What should we build?
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
            Describe the app you need — Canvas builds it from your company data and keeps it live.
            Plain words work best; no code needed.
          </p>
        </div>

        <div className="mt-7 rounded-2xl border bg-card p-3 shadow-sm focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/30">
          <textarea
            ref={taRef}
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) startBuilding();
            }}
            placeholder="e.g. A dashboard of revenue by region, with our top open deals from the warehouse…"
            className="w-full resize-none bg-transparent px-2 py-1.5 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
          />
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCatalogOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
              >
                {pickedSources.length ? (
                  <Plus className="h-3.5 w-3.5" />
                ) : (
                  <Database className="h-3.5 w-3.5" />
                )}
                {pickedSources.length ? 'Add source' : 'Add data source'}
              </button>
              {pickedSources.map((src) => (
                <span
                  key={src.name}
                  className="inline-flex items-center gap-1 rounded-lg border bg-muted/60 py-1 pl-2 pr-1 text-xs"
                  title={`${src.provider || src.kind} · ${src.name}`}
                >
                  <Database className="h-3 w-3 shrink-0 text-primary" />
                  <span className="max-w-[10rem] truncate font-medium">{src.name}</span>
                  <button
                    type="button"
                    onClick={() => removePickedSource(src.name)}
                    aria-label={`Remove ${src.name}`}
                    className="rounded p-0.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <Button
              onClick={() => startBuilding()}
              disabled={starting}
              className="shrink-0 gap-1.5 bg-gradient-to-r from-primary to-indigo-500 text-white shadow-md shadow-primary/25 transition hover:opacity-95"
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

        {/* Templates */}
        <p className="mt-10 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Or start from an idea
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {TEMPLATES.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.title}
                type="button"
                onClick={() => applyTemplate(t)}
                className="rounded-2xl border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="mt-3 block text-sm font-semibold">{t.title}</span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  {t.sub}
                </span>
                <span className="mt-2.5 flex flex-wrap gap-1">
                  {t.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>

        {/* Your apps */}
        {projectsLoading ? (
          <div className="mt-10 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : projects.length > 0 ? (
          <section className="mt-10">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Your apps
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {projects.map((p) => (
                <div key={p.id} className="group relative">
                  <AppPill
                    project={p}
                    onOpen={() => navigate(`/canvas/${p.id}`)}
                    sub={p.published_slug ? 'live' : p.status}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(p);
                    }}
                    aria-label="Delete app"
                    className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground opacity-0 transition hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Accessible (shared) apps — published across the org */}
        {!accessibleLoading && accessible.length > 0 ? (
          <section className="mt-8">
            <p className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Globe className="h-3.5 w-3.5" /> Available to you
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {accessible.map((p) => (
                <AppPill
                  key={p.id}
                  project={p}
                  onOpen={() => navigate(`/canvas/p/${p.published_slug}`)}
                  sub="live · org"
                />
              ))}
            </div>
          </section>
        ) : null}

        <p className="mt-12 flex items-center justify-center gap-1.5 text-center text-[11px] leading-relaxed text-muted-foreground">
          <ArrowRight className="h-3 w-3" />
          Apps are mobile-first, ship in Aziron light &amp; dark, and run on the shared Canvas
          runtime — every data call is checked against your permissions, never a shared account.
        </p>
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
