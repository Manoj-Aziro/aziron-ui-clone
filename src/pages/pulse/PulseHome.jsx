import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchDashboards, deleteDashboard } from '@/redux/slices/pulseDashboardSlice';
import DashboardGalleryCard from '@/components/pulse/DashboardGalleryCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Plus, AlertCircle } from 'lucide-react';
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

const PulseHome = () => {
  const dispatch = useDispatch();
  const { dashboards, listLoading, listError, pagination } = useSelector((s) => s.pulse);

  useEffect(() => {
    dispatch(fetchDashboards({ page: 1, limit: 20 }));
  }, [dispatch]);

  const handleDelete = (id) => {
    if (window.confirm('Delete this dashboard?')) {
      dispatch(deleteDashboard(id));
    }
  };

  const hasDashboards = dashboards.length > 0;

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      {/* Page header — identical pattern to Flows page */}
      <header className="flex flex-col justify-between gap-4 border-b border-border/70 pb-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Observe
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Pulse</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            AI-generated dashboards from any data source. Describe what you want to see and Claude builds it.
          </p>
        </div>

        {hasDashboards && (
          <div className="flex gap-2">
            <Link to="/pulse/new">
              <Button variant="primary" className="rounded-xl shadow-sm">
                <Plus className="h-4 w-4" />
                New Dashboard
              </Button>
            </Link>
          </div>
        )}
      </header>

      {/* Error */}
      {listError && !listLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          Failed to load dashboards. Check your connection and try again.
        </div>
      )}

      {/* Loading skeletons */}
      {listLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      )}

      {/* Empty state — matches Flows empty state style */}
      {!listLoading && !listError && !hasDashboards && (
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

      {/* Gallery */}
      {!listLoading && hasDashboards && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {dashboards.map((d) => (
              <DashboardGalleryCard key={d.id} dashboard={d} onDelete={handleDelete} />
            ))}
          </div>

          {pagination.total > pagination.limit && (
            <p className="text-xs text-muted-foreground text-center pt-2">
              Showing {dashboards.length} of {pagination.total} dashboards
            </p>
          )}
        </>
      )}
    </section>
  );
};

export default PulseHome;
