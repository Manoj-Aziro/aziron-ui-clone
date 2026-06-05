import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Sparkles, Plus, LayoutDashboard, Loader2, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { fetchProjects, createProject } from '@/redux/slices/canvasSlice';
import { CANVAS_APP_NAME } from '@/constants/canvas-constants';
import ModelSelector from '@/components/canvas/ModelSelector';

const STATUS_TONE = {
  ready: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  generating: 'bg-blue-50 text-blue-700 border-blue-200',
  error: 'bg-red-50 text-red-700 border-red-200',
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
};

function HeroPrompt({ onCreate, creating }) {
  const [prompt, setPrompt] = useState('');
  const submit = () => {
    const text = prompt.trim();
    if (!text || creating) return;
    onCreate(text);
  };
  return (
    <div className="rounded-2xl border bg-gradient-to-br from-primary/5 to-transparent p-6">
      <div className="mb-3 flex items-center gap-2 text-sm font-medium text-primary">
        <Sparkles className="h-4 w-4" /> Describe the dashboard you want
      </div>
      <Textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
        }}
        placeholder="e.g. A sales dashboard with monthly revenue, orders trend, revenue by region, and a top-products table."
        rows={3}
        className="resize-none bg-background"
      />
      <div className="mt-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ModelSelector />
          <span className="hidden text-xs text-muted-foreground sm:inline">
            ⌘/Ctrl + Enter to generate
          </span>
        </div>
        <Button onClick={submit} disabled={creating || !prompt.trim()} className="gap-1.5">
          {creating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Generate dashboard
        </Button>
      </div>
    </div>
  );
}

function ProjectCard({ project, onOpen }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(project.id)}
      className="group flex flex-col rounded-2xl border bg-card p-5 text-left transition hover:border-primary/40 hover:shadow-md"
    >
      <div className="flex items-start justify-between">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <LayoutDashboard className="h-5 w-5" />
        </div>
        <Badge variant="outline" className={STATUS_TONE[project.status] || STATUS_TONE.draft}>
          {project.status}
        </Badge>
      </div>
      <h3 className="mt-4 font-semibold">{project.name || 'Untitled dashboard'}</h3>
      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{project.prompt}</p>
      <div className="mt-4 flex items-center text-xs font-medium text-primary opacity-0 transition group-hover:opacity-100">
        Open <ArrowRight className="ml-1 h-3.5 w-3.5" />
      </div>
    </button>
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

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <LayoutDashboard className="h-6 w-6 text-primary" /> {CANVAS_APP_NAME}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Generate a dashboard from a prompt, refine it in chat, host it in a sandbox, and publish.
        </p>
      </header>

      <HeroPrompt onCreate={handleCreate} creating={creating} />

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-muted-foreground">Your dashboards</h2>
        </div>

        {projectsLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-40 rounded-2xl" />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Plus className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium">No dashboards yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Describe one above and Canvas will build it for you.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} onOpen={(id) => navigate(`/canvas/${id}`)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
