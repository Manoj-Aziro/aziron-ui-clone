import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { ArrowLeft, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { createProject } from '@/redux/slices/canvasSlice';
import { CANVAS_APP_NAME } from '@/constants/canvas-constants';
import ModelSelector from '@/components/canvas/ModelSelector';

// Dedicated "Create Canvas" page (route /canvas/new). The projects landing now only lists
// existing canvases + a "Create Canvas" button that lands here; the describe-your-app prompt
// lives on this page so the list stays a clean gallery.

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

export default function CanvasCreate() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [creating, setCreating] = useState(false);
  const taRef = useRef(null);

  const submit = async () => {
    const text = prompt.trim();
    if (!text || creating) return;
    setCreating(true);
    try {
      const project = await dispatch(createProject(text)).unwrap();
      navigate(`/canvas/${project.id}`);
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to create canvas');
      setCreating(false);
    }
  };

  const applyExample = (p) => {
    setPrompt(p);
    requestAnimationFrame(() => taRef.current?.focus());
  };

  return (
    <div className="min-h-full bg-gradient-to-b from-primary/[0.04] via-transparent to-transparent">
      <div className="mx-auto max-w-3xl px-6 py-10">
        <button
          type="button"
          onClick={() => navigate('/canvas')}
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> {CANVAS_APP_NAME}
        </button>

        <header className="mb-7">
          <h1 className="text-2xl font-semibold tracking-tight">Create a canvas</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Describe the app you want in plain words — Canvas builds it live, then you refine it in
            chat and connect your data.
          </p>
        </header>

        <div className="relative overflow-hidden rounded-3xl border bg-card shadow-sm transition focus-within:border-primary/40 focus-within:shadow-lg focus-within:shadow-primary/10">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-28 h-64 w-64 rounded-full bg-primary/10 blur-3xl"
          />
          <div className="relative p-6">
            <div className="mb-3 flex items-center gap-2 text-sm font-medium text-primary">
              <Sparkles className="h-4 w-4" /> Describe the app you want
            </div>

            <Textarea
              ref={taRef}
              autoFocus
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
                  onClick={() => applyExample(ex.prompt)}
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
                  ⌘/Ctrl + Enter to create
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
                Create canvas
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
