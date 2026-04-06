import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { fetchIDEPods } from '@/redux/slices/pulseIDESlice';
import { IDEPodCard } from '@/components/ide/IDEPodCard';
import { IDEProvisionModal } from '@/components/ide/IDEProvisionModal';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Code2, Plus, RefreshCw } from 'lucide-react';

const MAX_PODS = 3;

export default function Workspace() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pods, listLoading, listError } = useSelector((s) => s.pulseIDE);
  const [provisionOpen, setProvisionOpen] = useState(false);

  useEffect(() => {
    dispatch(fetchIDEPods());
  }, [dispatch]);

  const activePod = pods.find((p) => ['running', 'pending'].includes(p.status));
  const atQuota = pods.filter((p) => !['expired', 'terminated', 'failed'].includes(p.status)).length >= MAX_PODS;

  const handlePrimary = () => {
    if (activePod) {
      navigate(`/workspace/${activePod.pulse_id}`);
    } else {
      setProvisionOpen(true);
    }
  };

  return (
    <div className="space-y-6 px-4 py-6 lg:px-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Code2 className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-semibold">Pulse IDE</h1>
            <p className="text-sm text-muted-foreground">
              VS Code in your browser, pre-loaded with FusionX
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => dispatch(fetchIDEPods())}
            disabled={listLoading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${listLoading ? 'animate-spin' : ''}`} />
          </Button>
          <Button
            size="sm"
            onClick={handlePrimary}
            disabled={!activePod && atQuota}
            title={atQuota && !activePod ? `Maximum ${MAX_PODS} workspaces` : undefined}
          >
            {activePod ? (
              'Resume workspace'
            ) : (
              <>
                <Plus className="mr-1.5 h-4 w-4" />
                New workspace
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Error */}
      {listError && (
        <p className="text-sm text-destructive">{listError}</p>
      )}

      {/* Loading skeletons */}
      {listLoading && pods.length === 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-44 rounded-lg" />
          ))}
        </div>
      )}

      {/* Pod grid */}
      {!listLoading && pods.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pods.map((pod) => (
            <IDEPodCard key={pod.pulse_id} pod={pod} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!listLoading && pods.length === 0 && !listError && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-20 text-center">
          <Code2 className="h-12 w-12 text-muted-foreground mb-4" />
          <h2 className="text-lg font-semibold mb-1">No workspaces yet</h2>
          <p className="text-sm text-muted-foreground mb-6 max-w-xs">
            Provision a VS Code environment with FusionX pre-installed. Optionally clone a git repo on startup.
          </p>
          <Button onClick={() => setProvisionOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Create workspace
          </Button>
        </div>
      )}

      <IDEProvisionModal open={provisionOpen} onOpenChange={setProvisionOpen} />
    </div>
  );
}
