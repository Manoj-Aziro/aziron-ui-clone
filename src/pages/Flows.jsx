import { useState, useCallback, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import FlowBuilder from '@/components/flow-builder/FlowBuilder';
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/EmptyState';
import noDataFound from '@/assets/svg/noDataFound.svg';
import { Plus } from 'lucide-react';
import { IconDotsVertical } from '@tabler/icons-react';

import { Button } from '@/components/ui/button';
import { getFlows, createFlow } from '@/services/apiService';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

function FlowsSkeleton() {
  return (
    <div className="grid items-stretch gap-3 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
      {Array.from({ length: 10 }).map((_, index) => (
        <Card
          key={index}
          className="min-w-[20rem] w-full flex h-full flex-col justify-between border border-border"
        >
          <CardHeader className="flex flex-row items-start gap-3 p-2">
            <div className="flex-1 space-y-2 min-w-0">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
            <Skeleton className="h-6 w-6 rounded-md" />
          </CardHeader>

          <CardFooter className="flex items-center justify-between border-t border-border p-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-16" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

function Flows() {
  const navigate = useNavigate();
  const { flowId } = useParams();
  const location = useLocation();
  const [flows, setFlows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const isCreatePage = location.pathname === '/flows/create';
  const isEditPage = location.pathname.includes('/edit');
  const isBuilderView = isCreatePage || isEditPage;

  useEffect(() => {
    let isMounted = true;

    // Fetch flows on component mount (only for list view)
    if (!isBuilderView) {
      const fetchFlows = async () => {
        setLoading(true);
        setError(null);

        try {
          const response = await getFlows();
          const data = Array.isArray(response?.data) ? response.data : [];

          if (isMounted) {
            setFlows(data);
          }
        } catch (fetchError) {
          if (isMounted) {
            const message =
              fetchError instanceof Error ? fetchError.message : 'Unable to load flows right now.';
            setError(message);
          }
        } finally {
          if (isMounted) {
            setLoading(false);
          }
        }
      };

      fetchFlows();
    }

    return () => {
      isMounted = false;
    };
  }, [isBuilderView]);

  const handleCreateFlow = useCallback(() => {
    navigate('/flows/create');
  }, [navigate]);

  const handleSubmit = useCallback(async (flowPayload) => {
    try {
      console.log('Submitting flow from Flows page:', flowPayload);
      const response = await createFlow(flowPayload);
      toast.success('Flow submitted successfully!');

      // Refresh flows list
      const flowsResponse = await getFlows();
      setFlows(Array.isArray(flowsResponse?.data) ? flowsResponse.data : []);
    } catch (error) {
      console.error('Submit error:', error);
      toast.error(error.response?.data?.message || error.message || 'Failed to submit flow');
    }
  }, []);

  const hasFlows = flows.length > 0;

  // Show builder view for create or edit
  if (isBuilderView) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold text-foreground">
            {isEditPage ? 'Edit Flow' : 'Create New Flow'}
          </h1>
          <p className="text-muted-foreground">
            Drag nodes, connect steps, and orchestrate automated workflows.
          </p>
        </header>
        <Card className="overflow-hidden border border-border bg-card shadow-sm">
          <FlowBuilder flowId={flowId} onSubmit={handleSubmit} />
        </Card>
      </section>
    );
  }

  // Show list view
  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2 flex justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Flows</h1>
          <p className="text-muted-foreground">Manage your workflows and automation flows.</p>
        </div>
        {hasFlows && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleCreateFlow} className="bg-[#222B36]">
              <Plus className="h-4 w-4" />
              Create Flow
            </Button>
          </div>
        )}
      </header>

      {loading && <FlowsSkeleton />}

      {!loading && !hasFlows && !error && (
        <EmptyState
          image={noDataFound}
          imageAlt="no flows"
          title="No flows created yet"
          description="Create your first workflow to automate tasks by connecting nodes and defining execution paths."
          buttonLabel="Create your first Flow"
          buttonIcon={Plus}
          onButtonClick={handleCreateFlow}
        />
      )}

      {!loading && error && (
        <Card className="border-destructive/40 bg-destructive/5 text-destructive">
          <CardHeader>
            <CardTitle>Unable to load flows</CardTitle>
            <CardDescription className="text-destructive/80">{error}</CardDescription>
          </CardHeader>
        </Card>
      )}

      {!loading && hasFlows && (
        <div className="grid items-stretch gap-3 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
          {flows.map((flow) => (
            <Card
              key={flow.id}
              className="min-w-[20rem] w-full flex h-full flex-col justify-between border border-border"
            >
              <CardHeader className="flex flex-col gap-3 p-2">
                <div className="flex flex-row items-start justify-between gap-2">
                  <CardTitle className="text-lg font-semibold flex-1">
                    {flow.name || 'Untitled Flow'}
                  </CardTitle>

                  {/* VERSION AND OPTIONS MENU */}
                  <div className="flex items-start gap-2">
                    <span className="text-xs px-2 py-1 rounded-xl border border-border text-muted-foreground">
                      {flow.version
                        ? flow.version.startsWith('v')
                          ? flow.version
                          : `v${flow.version}`
                        : 'v1.0.0'}
                    </span>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label="More options"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent/50"
                        >
                          <IconDotsVertical className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>

                      <DropdownMenuContent
                        align="end"
                        className="rounded-md bg-neutral-900 border border-neutral-800 text-center"
                      >
                        <DropdownMenuItem
                          onClick={() => navigate(`/flows/${flow.id}/edit`)}
                          className="rounded-sm text-white hover:bg-neutral-800 focus:bg-neutral-800 border-0 hover:border-0"
                        >
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            // TODO: Add delete functionality
                            console.log('Delete flow:', flow.id);
                          }}
                          className="rounded-sm text-white hover:bg-neutral-800 focus:bg-neutral-800 border-0 hover:border-0"
                        >
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                <CardDescription className="line-clamp-3 leading-5 break-words w-full">
                  {flow.description || 'No description available'}
                </CardDescription>
              </CardHeader>

              <CardFooter className="flex items-center justify-between border-t border-border p-2 min-w-0">
                <span className="text-xs text-muted-foreground truncate">
                  Start node:{' '}
                  <span className="text-white">
                    {flow.start_node || flow.startNode || 'Not set'}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground truncate">
                  {flow.nodes?.length || 0} steps • Updated{' '}
                  {flow.updated_at || flow.updatedAt
                    ? new Date(flow.updated_at || flow.updatedAt).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'N/A'}
                </span>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

export default Flows;
