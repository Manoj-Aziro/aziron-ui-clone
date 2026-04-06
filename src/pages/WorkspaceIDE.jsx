import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchIDEPod, fetchPodActivities } from '@/redux/slices/pulseIDESlice';
import { PulseIDE } from '@/components/pulse/PulseIDE';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ChevronRight,
  ChevronLeft,
  Code2,
  Cpu,
  MemoryStick,
  Clock,
  GitBranch,
  Activity,
  ArrowLeft,
} from 'lucide-react';

const STATUS_CONFIG = {
  running: { label: 'Running', variant: 'success' },
  pending: { label: 'Starting', variant: 'warning' },
  failed: { label: 'Failed', variant: 'destructive' },
  expired: { label: 'Expired', variant: 'secondary' },
  terminated: { label: 'Stopped', variant: 'secondary' },
};

function TTLCountdown({ expiresAt }) {
  const [label, setLabel] = useState('');

  useEffect(() => {
    if (!expiresAt) return;
    const update = () => {
      const diff = new Date(expiresAt) - Date.now();
      if (diff <= 0) { setLabel('Expired'); return; }
      const h = Math.floor(diff / 3_600_000);
      const m = Math.floor((diff % 3_600_000) / 60_000);
      setLabel(h > 0 ? `Expires in ${h}h ${m}m` : `Expires in ${m}m`);
    };
    update();
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, [expiresAt]);

  if (!label) return null;
  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Clock className="h-3 w-3" />
      {label}
    </div>
  );
}

export default function WorkspaceIDE() {
  const { pulseId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { activePod, activePodLoading, activePodError, activities, activitiesLoading } =
    useSelector((s) => s.pulseIDE);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [fusionxConnected, setFusionxConnected] = useState(false);
  const [activeFile, setActiveFile] = useState(null);
  const pollRef = useRef(null);

  // Load pod on mount
  useEffect(() => {
    dispatch(fetchIDEPod(pulseId));
    dispatch(fetchPodActivities(pulseId));
  }, [dispatch, pulseId]);

  // Redirect if pod not found or forbidden
  useEffect(() => {
    if (activePodError) navigate('/workspace');
  }, [activePodError, navigate]);

  // Poll every 10 s while pod is pending
  useEffect(() => {
    if (activePod?.status === 'pending') {
      pollRef.current = setInterval(() => dispatch(fetchIDEPod(pulseId)), 10_000);
    } else {
      clearInterval(pollRef.current);
    }
    return () => clearInterval(pollRef.current);
  }, [activePod?.status, dispatch, pulseId]);

  // Listen for FUSIONX_CONNECTED postMessage from the iframe
  useEffect(() => {
    const handler = (e) => {
      if (e.data?.type === 'FUSIONX_CONNECTED') setFusionxConnected(true);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const pod = activePod;
  const statusCfg = STATUS_CONFIG[pod?.status] || { label: pod?.status, variant: 'secondary' };
  const repoUrl = pod?.metadata?.repo_url || pod?.repo_url;
  const repoName = repoUrl ? repoUrl.split('/').pop().replace(/\.git$/, '') : null;

  if (activePodLoading && !pod) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Skeleton className="h-32 w-32" />
      </div>
    );
  }

  return (
    <div
      className="flex"
      style={{ height: 'calc(100vh - var(--header-height, 56px))', overflow: 'hidden' }}
    >
      {/* IDE iframe — fills remaining space */}
      <div className="flex-1 min-w-0">
        {pod ? (
          <PulseIDE
            pulseId={pulseId}
            proxyMode
            onFileOpened={setActiveFile}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Code2 className="h-8 w-8" />
          </div>
        )}
      </div>

      {/* Sidebar toggle */}
      <button
        onClick={() => setSidebarOpen((o) => !o)}
        className="flex items-center justify-center w-5 bg-muted hover:bg-muted/80 border-l z-10 shrink-0"
        aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
      >
        {sidebarOpen ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
      </button>

      {/* Sidebar */}
      {sidebarOpen && (
        <aside className="w-64 border-l bg-background flex flex-col overflow-y-auto shrink-0">
          {/* Back link */}
          <div className="px-4 pt-4 pb-2">
            <button
              onClick={() => navigate('/workspace')}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3 w-3" /> All workspaces
            </button>
          </div>

          <div className="px-4 pb-4 space-y-4 flex-1">
            {/* Pod info */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-primary" />
                <span className="font-mono text-sm font-medium truncate">
                  {pulseId?.slice(-8)}
                </span>
              </div>

              <Badge variant={statusCfg.variant} className="w-fit">
                {statusCfg.label}
              </Badge>

              {pod && (
                <div className="space-y-1.5 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Cpu className="h-3 w-3" /> {pod.cpu_limit} CPU
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MemoryStick className="h-3 w-3" /> {Math.round(pod.memory_limit_mb / 1024)} GB RAM
                  </div>
                  <TTLCountdown expiresAt={pod.expires_at} />
                  {repoName && (
                    <div className="flex items-center gap-1.5">
                      <GitBranch className="h-3 w-3" />
                      <span className="truncate">{repoName}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* FusionX status */}
            <div className="rounded-md border p-3 text-xs space-y-1">
              <div className="flex items-center gap-2 font-medium">
                <span
                  className={`h-2 w-2 rounded-full ${fusionxConnected ? 'bg-green-500' : 'bg-gray-300 animate-pulse'}`}
                />
                FusionX
              </div>
              <p className="text-muted-foreground">
                {fusionxConnected ? 'Connected to Aziron' : 'Waiting for connection…'}
              </p>
            </div>

            {/* Active file */}
            {activeFile && (
              <div className="text-xs text-muted-foreground">
                <span className="font-medium">Active file:</span>
                <p className="truncate mt-0.5">{activeFile}</p>
              </div>
            )}

            {/* Activity log */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <Activity className="h-3 w-3" /> Activity
              </div>
              {activitiesLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : activities.length === 0 ? (
                <p className="text-xs text-muted-foreground">No activity yet</p>
              ) : (
                <ul className="space-y-1.5">
                  {activities.slice(0, 10).map((a) => (
                    <li key={a.id} className="text-xs text-muted-foreground">
                      <span className="capitalize font-medium">{a.activity_type}</span>
                      {a.description && ` — ${a.description}`}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Footer actions */}
          <div className="border-t px-4 py-3">
            <Button
              size="sm"
              variant="outline"
              className="w-full text-xs"
              onClick={() => navigate('/workspace')}
            >
              Manage workspaces
            </Button>
          </div>
        </aside>
      )}
    </div>
  );
}
