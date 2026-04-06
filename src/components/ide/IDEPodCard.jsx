import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { deleteIDEPod } from '@/redux/slices/pulseIDESlice';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Code2, Cpu, MemoryStick, GitBranch, Clock, Trash2, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';

const STATUS_CONFIG = {
  running: { label: 'Running', variant: 'success', dot: 'bg-green-500' },
  pending: { label: 'Starting', variant: 'warning', dot: 'bg-yellow-500 animate-pulse' },
  failed: { label: 'Failed', variant: 'destructive', dot: 'bg-red-500' },
  expired: { label: 'Expired', variant: 'secondary', dot: 'bg-gray-400' },
  terminated: { label: 'Stopped', variant: 'secondary', dot: 'bg-gray-400' },
};

function useTTLCountdown(expiresAt) {
  const [label, setLabel] = useState('');

  useEffect(() => {
    if (!expiresAt) return;

    const update = () => {
      const diff = new Date(expiresAt) - Date.now();
      if (diff <= 0) { setLabel('Expired'); return; }
      const h = Math.floor(diff / 3_600_000);
      const m = Math.floor((diff % 3_600_000) / 60_000);
      setLabel(h > 0 ? `${h}h ${m}m` : `${m}m`);
    };

    update();
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, [expiresAt]);

  return label;
}

export function IDEPodCard({ pod }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const ttl = useTTLCountdown(pod.expires_at);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const statusCfg = STATUS_CONFIG[pod.status] || { label: pod.status, variant: 'secondary', dot: 'bg-gray-400' };
  const repoUrl = pod.metadata?.repo_url || pod.repo_url;
  const repoName = repoUrl ? repoUrl.split('/').pop().replace(/\.git$/, '') : null;
  const isActive = ['running', 'pending'].includes(pod.status);

  const handleDelete = async () => {
    try {
      await dispatch(deleteIDEPod(pod.pulse_id)).unwrap();
      toast.success('Workspace deleted');
    } catch {
      toast.error('Failed to delete workspace');
    }
  };

  return (
    <Card className="flex flex-col hover:shadow-md transition-shadow">
      <CardContent className="flex-1 pt-5 space-y-3">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Code2 className="h-4 w-4 text-primary shrink-0" />
            <span className="font-mono text-sm font-medium truncate">
              {pod.pulse_id?.slice(-8) ?? '—'}
            </span>
          </div>
          <Badge variant={statusCfg.variant} className="flex items-center gap-1.5 shrink-0">
            <span className={`h-1.5 w-1.5 rounded-full ${statusCfg.dot}`} />
            {statusCfg.label}
          </Badge>
        </div>

        {/* Resource row */}
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Cpu className="h-3 w-3" />
            {pod.cpu_limit} CPU
          </span>
          <span className="flex items-center gap-1">
            <MemoryStick className="h-3 w-3" />
            {Math.round(pod.memory_limit_mb / 1024)} GB
          </span>
          {ttl && (
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {ttl}
            </span>
          )}
        </div>

        {/* Repo */}
        {repoName && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <GitBranch className="h-3 w-3 shrink-0" />
            <span className="truncate">{repoName}</span>
          </div>
        )}
      </CardContent>

      <CardFooter className="gap-2 pt-0 pb-4 px-4">
        <Button
          size="sm"
          className="flex-1"
          disabled={!isActive}
          onClick={() => navigate(`/workspace/${pod.pulse_id}`)}
        >
          <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
          {pod.status === 'pending' ? 'Starting…' : 'Open'}
        </Button>

        <Button size="sm" variant="outline" className="px-2.5" onClick={() => setConfirmOpen(true)}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>

        <ConfirmDialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onConfirm={handleDelete}
          title="Delete workspace?"
          description="The pod will be terminated. Your workspace files (PVC) are retained until the namespace is cleaned up."
          confirmText="Delete"
          variant="destructive"
        />
      </CardFooter>
    </Card>
  );
}

IDEPodCard.propTypes = {
  pod: PropTypes.shape({
    pulse_id: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    cpu_limit: PropTypes.number,
    memory_limit_mb: PropTypes.number,
    expires_at: PropTypes.string,
    metadata: PropTypes.object,
    repo_url: PropTypes.string,
  }).isRequired,
};

export default IDEPodCard;
