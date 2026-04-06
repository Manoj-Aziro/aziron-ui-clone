/**
 * PulseApps — gallery page for all generated Pulse Apps (Dynamic Application Factory).
 */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchApps, deleteApp } from '@/redux/slices/pulseAppsSlice';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Plus, AppWindow, Clock, ArrowRight, Trash2, AlertCircle } from 'lucide-react';
import noDataFound from '@/assets/svg/noDataFound.svg';

function hue(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = str.charCodeAt(i) + ((h << 5) - h);
  return Math.abs(h) % 360;
}

const AppCard = ({ app, onDelete }) => {
  const createdAt = app.created_at
    ? new Date(app.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : '—';
  const h = hue(app.title ?? '');

  return (
    <Card className="group flex flex-col overflow-hidden hover:shadow-lg transition-all duration-200 hover:-translate-y-0.5">
      <Link to={`/pulse-apps/${app.id}`} className="block">
        <div
          className="h-24 w-full flex items-center justify-center relative"
          style={{
            background: `linear-gradient(135deg, hsl(${h},60%,55%) 0%, hsl(${(h + 40) % 360},50%,45%) 100%)`,
          }}
        >
          <AppWindow className="h-8 w-8 text-white/60" />
          {app.status && (
            <Badge className="absolute top-2 right-2 bg-black/30 text-white border-0 text-[10px]">
              {app.status}
            </Badge>
          )}
        </div>
      </Link>
      <CardContent className="flex-1 p-4 space-y-1">
        <Link to={`/pulse-apps/${app.id}`}>
          <h3 className="font-medium text-sm text-foreground group-hover:text-primary transition-colors line-clamp-1">
            {app.title ?? 'Untitled App'}
          </h3>
        </Link>
        {app.description && (
          <p className="text-xs text-muted-foreground line-clamp-2">{app.description}</p>
        )}
        <div className="flex items-center gap-1 text-[11px] text-muted-foreground pt-1">
          <Clock className="h-3 w-3" />
          {createdAt}
        </div>
      </CardContent>
      <CardFooter className="p-3 pt-0 flex justify-between items-center">
        <Link to={`/pulse-apps/${app.id}`}>
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1">
            Open <ArrowRight className="h-3 w-3" />
          </Button>
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-muted-foreground hover:text-destructive"
          onClick={() => onDelete(app.id)}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </CardFooter>
    </Card>
  );
};

const CardSkeleton = () => (
  <div className="rounded-xl border bg-card overflow-hidden">
    <Skeleton className="h-24 w-full rounded-none" />
    <div className="p-4 space-y-2">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  </div>
);

const PulseApps = () => {
  const dispatch = useDispatch();
  const { apps, listLoading, listError } = useSelector((s) => s.pulseApps);

  useEffect(() => {
    dispatch(fetchApps({ limit: 30, offset: 0 }));
  }, [dispatch]);

  const handleDelete = (id) => {
    if (window.confirm('Delete this app? This cannot be undone.')) {
      dispatch(deleteApp(id));
    }
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 border-b border-border/70 pb-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Build
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Pulse Apps</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            AI-generated full-stack applications. Describe what you need and the seven-agent pipeline builds it.
          </p>
        </div>
        <Link to="/pulse-apps/generate">
          <Button variant="primary" className="rounded-xl shadow-sm">
            <Plus className="h-4 w-4" />
            Generate App
          </Button>
        </Link>
      </header>

      {listError && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {String(listError)}
        </div>
      )}

      {listLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
      )}

      {!listLoading && apps.length === 0 && !listError && (
        <div className="flex flex-col items-center justify-center gap-4 py-20">
          <img src={noDataFound} alt="No apps yet" className="h-32 opacity-60" />
          <p className="text-sm text-muted-foreground">
            No apps yet.{' '}
            <Link to="/pulse-apps/generate" className="text-primary underline-offset-4 hover:underline">
              Generate your first app
            </Link>
          </p>
        </div>
      )}

      {!listLoading && apps.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {apps.map((app) => (
            <AppCard key={app.id} app={app} onDelete={handleDelete} />
          ))}
        </div>
      )}
    </section>
  );
};

export default PulseApps;
