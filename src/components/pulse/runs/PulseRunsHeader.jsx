import { Link } from 'react-router-dom';
import { CircleHelp, GitCommitHorizontal, Play, RadioTower, RefreshCw, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export default function PulseRunsHeader({
  latestRun,
  loading,
  onQueryChange,
  onRefresh,
  onStartRun,
  query,
  refreshing,
}) {
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-3 border-b bg-card px-3 py-2 sm:px-4">
      <div className="flex min-w-[9rem] items-center gap-2">
        <RadioTower className="h-4 w-4 text-muted-foreground" />
        <div className="leading-tight">
          <h1 className="text-base font-bold tracking-tight">Runs</h1>
          <p className="text-[11px] text-muted-foreground">Pulse · test runs</p>
        </div>
      </div>

      <div className="relative order-last w-full sm:order-none sm:max-w-md sm:flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Search runs"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search run #, PR, commit, test..."
          className="h-9 bg-background pl-9 pr-9"
        />
        <kbd className="absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground md:block">
          /
        </kbd>
      </div>

      <div className="ml-auto hidden items-center gap-2 text-[11px] text-muted-foreground lg:flex">
        <span className="h-2 w-2 rounded-full bg-emerald-600" />
        Live data
      </div>

      <Button variant="ghost" size="icon" className="hidden sm:inline-flex" aria-label="Runs help">
        <CircleHelp className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="sm" onClick={onRefresh} disabled={refreshing}>
        <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
        <span className="hidden md:inline">{loading ? 'Loading' : 'Refresh'}</span>
      </Button>
      {latestRun ? (
        <Button asChild variant="ghost" size="sm" className="hidden xl:inline-flex">
          <Link to={`/pulse/runs/${latestRun.liveId}`}>
            <GitCommitHorizontal className="h-4 w-4" />
            Latest
          </Link>
        </Button>
      ) : null}
      <Button size="sm" onClick={onStartRun}>
        <Play className="h-4 w-4" />
        Start run
      </Button>
    </header>
  );
}
