import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchDashboards, deleteDashboard } from '@/redux/slices/pulseDashboardSlice';
import { fetchApps } from '@/redux/slices/pulseAppsSlice';
import DashboardGalleryCard from '@/components/pulse/DashboardGalleryCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Plus, AlertCircle, AppWindow, LayoutDashboard } from 'lucide-react';
import noDataFound from '@/assets/svg/noDataFound.svg';

const CardSkeleton = () => (
  <div className="rounded-xl border bg-card overflow-hidden">
    <Skeleton className="h-24 w-full rounded-none" />
    <div className="p-4 space-y-2">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
      <Skeleton className="h-3 w-1/3" />
    </div>
  </div>
);

const STATUS_COLORS = {
  active: 'bg-emerald-100 text-emerald-700',
  provisioning: 'bg-amber-100 text-amber-700',
  error: 'bg-red-100 text-red-700',
  archived: 'bg-muted text-muted-foreground',
};

const AppCard = ({ app, onDelete }) => (
  <Link to={`/pulse-apps/${app.id}`} className="group rounded-xl border border-border bg-card overflow-hidden shadow-sm hover:shadow-md transition-shadow">
    <div className="h-20 bg-gradient-to-br from-violet-500/20 to-pink-500/20" />
    <div className="p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold line-clamp-1 text-foreground">{app.title ?? app.app_id}</p>
        <Badge className={`text-xs shrink-0 ${STATUS_COLORS[app.status] ?? STATUS_COLORS.archived}`}>
          {app.status}
        </Badge>
      </div>
      {app.description && (
        <p className="text-xs text-muted-foreground line-clamp-2">{app.description}</p>
      )}
      <div className="flex items-center justify-between pt-1">
        <span className="text-xs text-muted-foreground">{app.original_prompt?.slice(0, 40)}</span>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-xs text-destructive hover:text-destructive"
          onClick={(e) => { e.preventDefault(); onDelete(app.id); }}
        >
          Delete
        </Button>
      </div>
    </div>
  </Link>
);

const PulseHome = () => {
  const dispatch = useDispatch();
  const { dashboards, listLoading: dashLoading, listError: dashError, pagination } = useSelector((s) => s.pulse);
  const { apps, listLoading: appsLoading, listError: appsError } = useSelector((s) => s.pulseApps);
  const [tab, setTab] = useState('apps');

  useEffect(() => {
    dispatch(fetchDashboards({ page: 1, limit: 20 }));
    dispatch(fetchApps({ limit: 20, offset: 0 }));
  }, [dispatch]);

  const handleDeleteDashboard = (id) => {
    if (window.confirm('Delete this dashboard?')) dispatch(deleteDashboard(id));
  };

  const hasDashboards = dashboards.length > 0;
  const hasApps = apps.length > 0;

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      {/* Page header */}
      <header className="flex flex-col justify-between gap-4 border-b border-border/70 pb-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Observe</p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Pulse</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            AI-generated dashboards and interactive apps from any data source.
          </p>
        </div>
        <div className="flex gap-2">
          {tab === 'apps' ? (
            <Link to="/pulse-apps/generate">
              <Button variant="primary" className="rounded-xl shadow-sm gap-2">
                <Plus className="h-4 w-4" />
                New App
              </Button>
            </Link>
          ) : (
            <Link to="/pulse/new">
              <Button variant="primary" className="rounded-xl shadow-sm gap-2">
                <Plus className="h-4 w-4" />
                New Dashboard
              </Button>
            </Link>
          )}
        </div>
      </header>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="apps" className="flex items-center gap-2">
            <AppWindow className="h-4 w-4" />
            Apps
          </TabsTrigger>
          <TabsTrigger value="dashboards" className="flex items-center gap-2">
            <LayoutDashboard className="h-4 w-4" />
            Dashboards (Legacy)
          </TabsTrigger>
        </TabsList>

        {/* APPS TAB */}
        <TabsContent value="apps">
          {appsError && !appsLoading && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Failed to load apps.
            </div>
          )}
          {appsLoading && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
            </div>
          )}
          {!appsLoading && !appsError && !hasApps && (
            <div className="flex flex-col items-center justify-center gap-5 py-20 text-center">
              <img src={noDataFound} alt="No apps" className="h-32 w-auto opacity-80" />
              <div>
                <p className="font-semibold text-foreground">No apps yet</p>
                <p className="text-sm text-muted-foreground mt-1 max-w-xs">
                  Generate an app by describing what you need in plain English.
                </p>
              </div>
              <Link to="/pulse-apps/generate">
                <Button variant="primary" className="rounded-xl shadow-sm gap-2">
                  <Plus className="h-4 w-4" />
                  Generate your first app
                </Button>
              </Link>
            </div>
          )}
          {!appsLoading && hasApps && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {apps.map((a) => (
                <AppCard key={a.id} app={a} onDelete={() => {}} />
              ))}
            </div>
          )}
        </TabsContent>

        {/* DASHBOARDS TAB */}
        <TabsContent value="dashboards">
          {dashError && !dashLoading && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Failed to load dashboards. Check your connection and try again.
            </div>
          )}
          {dashLoading && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
            </div>
          )}
          {!dashLoading && !dashError && !hasDashboards && (
            <div className="flex flex-col items-center justify-center gap-5 py-20 text-center">
              <img src={noDataFound} alt="No dashboards" className="h-32 w-auto opacity-80" />
              <div>
                <p className="font-semibold text-foreground">No dashboards yet</p>
                <p className="text-sm text-muted-foreground mt-1 max-w-xs">
                  Describe any dataset in plain English and AI will build a live dashboard for you.
                </p>
              </div>
              <Link to="/pulse/new">
                <Button variant="primary" className="rounded-xl shadow-sm gap-2">
                  <Plus className="h-4 w-4" />
                  Create your first dashboard
                </Button>
              </Link>
            </div>
          )}
          {!dashLoading && hasDashboards && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {dashboards.map((d) => (
                  <DashboardGalleryCard key={d.id} dashboard={d} onDelete={handleDeleteDashboard} />
                ))}
              </div>
              {pagination.total > pagination.limit && (
                <p className="text-xs text-muted-foreground text-center pt-2">
                  Showing {dashboards.length} of {pagination.total} dashboards
                </p>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>
    </section>
  );
};

export default PulseHome;
