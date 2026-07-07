import { Link } from 'react-router-dom';
import { GitCommitHorizontal, Play, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export default function PulseRunsHeader({ latestRun, loading, onRefresh, onStartRun, refreshing }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 max-sm:flex-col">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Runs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Live Pulse test runs across linked repositories. Selection, runtime, and verdicts come
          from persisted run data.
        </p>
      </div>
      <div className="flex items-center gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
        <Button
          variant="outline"
          className="max-sm:w-full"
          onClick={onRefresh}
          disabled={refreshing}
        >
          <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          {loading ? 'Loading' : 'Refresh'}
        </Button>
        <Button className="max-sm:col-span-2 max-sm:row-start-1 max-sm:w-full" onClick={onStartRun}>
          <Play className="h-4 w-4" />
          Start run
        </Button>
        {latestRun ? (
          <Button asChild variant="outline" className="max-sm:w-full">
            <Link to={`/pulse/runs/${latestRun.liveId}`}>
              <GitCommitHorizontal className="h-4 w-4" />
              Latest run
            </Link>
          </Button>
        ) : (
          <Button
            disabled
            className="cursor-not-allowed opacity-45 max-sm:w-full"
            title="No persisted Pulse test run is available yet."
          >
            <GitCommitHorizontal className="h-4 w-4" />
            Latest run
          </Button>
        )}
      </div>
    </div>
  );
}
