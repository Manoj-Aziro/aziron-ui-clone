import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Sparkles, LayoutDashboard, Loader2, ArrowRight, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { fetchProjects, createProject, deleteProject } from '@/redux/slices/canvasSlice';
import { CANVAS_APP_NAME } from '@/constants/canvas-constants';
import ModelSelector from '@/components/canvas/ModelSelector';

const STATUS_TONE = {
  ready: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  generating: 'bg-blue-50 text-blue-700 border-blue-200',
  error: 'bg-red-50 text-red-700 border-red-200',
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
};

// One-click starters that fill the prompt — the fastest path from blank page to a dashboard.
const EXAMPLES = [
  {
    label: 'Sales overview',
    prompt:
      'A sales dashboard with monthly revenue, orders trend, revenue by region, and a top-products table.',
  },
  {
    label: 'Support tickets',
    prompt:
      'A support overview with open tickets by status, CSAT trend over time, an agents leaderboard, and SLA breaches.',
  },
  {
    label: 'Marketing funnel',
    prompt:
      'A marketing funnel dashboard: sessions, signups, conversion rate over time, and a channel breakdown.',
  },
  {
    label: 'Sprint health',
    prompt:
      'A Jira sprint health board: issues by status, team velocity, assignee workload, and aging bugs.',
  },
];

function HeroPrompt({ onCreate, creating }) {
  const [prompt, setPrompt] = useState('');
  const taRef = useRef(null);

  const submit = () => {
    const text = prompt.trim();
    if (!text || creating) return;
    onCreate(text);
  };
  const useExample = (p) => {
    setPrompt(p);
    requestAnimationFrame(() => taRef.current?.focus());
  };

  return (
    <div className="relative overflow-hidden rounded-3xl border bg-card shadow-sm transition focus-within:border-primary/40 focus-within:shadow-lg focus-within:shadow-primary/10">
      {/* soft brand glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-28 h-64 w-64 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative p-6">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-primary">
          <Sparkles className="h-4 w-4" /> Describe the dashboard you want
        </div>

        <Textarea
          ref={taRef}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
          }}
          placeholder="e.g. A sales dashboard with monthly revenue, orders trend, revenue by region, and a top-products table."
          rows={4}
          className="resize-none border-0 bg-transparent px-0 text-base shadow-none focus-visible:ring-0"
        />

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Try a starter:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => useExample(ex.prompt)}
              className="rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground transition hover:border-primary/40 hover:text-primary"
            >
              {ex.label}
            </button>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <div className="flex items-center gap-3">
            <ModelSelector />
            <span className="hidden text-xs text-muted-foreground sm:inline">
              ⌘/Ctrl + Enter to generate
            </span>
          </div>
          <Button
            onClick={submit}
            disabled={creating || !prompt.trim()}
            className="gap-1.5 bg-gradient-to-r from-primary to-indigo-500 text-white shadow-lg shadow-primary/25 transition hover:opacity-95"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Generate dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}

function ProjectCard({ project, onOpen, onDelete }) {
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => onOpen(project.id)}
        className="flex h-full w-full flex-col rounded-2xl border bg-card p-5 text-left transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 text-primary">
          <LayoutDashboard className="h-5 w-5" />
        </div>
        <h3 className="mt-4 font-semibold">{project.name || 'Untitled dashboard'}</h3>
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{project.prompt}</p>
        <div className="mt-4 flex items-center justify-between">
          <span className="flex items-center text-xs font-medium text-primary opacity-0 transition group-hover:opacity-100">
            Open <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </span>
          <Badge variant="outline" className={STATUS_TONE[project.status] || STATUS_TONE.draft}>
            {project.status}
          </Badge>
        </div>
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(project);
        }}
        aria-label="Delete dashboard"
        title="Delete dashboard"
        className="absolute right-3 top-3 z-10 rounded-md p-1.5 text-muted-foreground opacity-0 transition hover:bg-destructive/10 hover:text-destructive focus:opacity-100 group-hover:opacity-100"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function CanvasProjects() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { projects, projectsLoading } = useSelector((s) => s.canvas);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    dispatch(fetchProjects());
  }, [dispatch]);

  const handleCreate = async (prompt) => {
    setCreating(true);
    try {
      const project = await dispatch(createProject(prompt)).unwrap();
      navigate(`/canvas/${project.id}`);
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to create dashboard');
    } finally {
      setCreating(false);
    }
  };

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await dispatch(deleteProject(deleteTarget.id)).unwrap();
      toast.success('Dashboard deleted');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to delete dashboard');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-full bg-gradient-to-b from-primary/[0.04] via-transparent to-transparent">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <header className="mb-7 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-indigo-400 text-white shadow-lg shadow-primary/25">
            <LayoutDashboard className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{CANVAS_APP_NAME}</h1>
            <p className="text-sm text-muted-foreground">
              Generate a dashboard from a prompt, refine it in chat, host it in a sandbox, and
              publish.
            </p>
          </div>
        </header>

        <HeroPrompt onCreate={handleCreate} creating={creating} />

        <div className="mt-10">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground">Your dashboards</h2>
            {projects.length > 0 ? (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {projects.length}
              </span>
            ) : null}
          </div>

          {projectsLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-40 rounded-2xl" />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card/40 py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/15 to-primary/5 text-primary">
                <Sparkles className="h-7 w-7" />
              </div>
              <p className="mt-4 text-sm font-medium">No dashboards yet</p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Describe what you want above — or pick a starter — and Canvas will build it in
                seconds.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  onOpen={(id) => navigate(`/canvas/${id}`)}
                  onDelete={setDeleteTarget}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete dashboard?"
        description={`"${deleteTarget?.name || 'Untitled dashboard'}" and its history will be permanently removed. This can't be undone.`}
        confirmText="Delete"
      />
    </div>
  );
}
