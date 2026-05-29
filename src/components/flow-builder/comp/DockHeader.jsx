import { useMemo } from 'react';
import { Loader2, ChevronDown, ChevronRight, TerminalSquare, RefreshCw } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFlowExecutionDock } from './FlowExecutionDockContext';
import { useAppSelector } from '@/hooks/useRedux';
import { selectActiveFlowId } from '@/redux/slices/flowBuilderSlice';

const computeDuration = (events) => {
  if (!Array.isArray(events) || events.length < 2) return null;
  const timestamps = events
    .map((e) => new Date(e.timestamp).getTime())
    .filter((t) => !Number.isNaN(t));
  if (timestamps.length < 2) return null;
  const totalSeconds = Math.floor((Math.max(...timestamps) - Math.min(...timestamps)) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
};

const StatusBadge = ({ flowStatus, duration }) => {
  if (!flowStatus || flowStatus === 'idle') return null;
  const s = String(flowStatus).toLowerCase();

  if (s === 'running' || s === 'in_progress' || s === 'processing') {
    return (
      <span className="inline-flex h-5 items-center gap-1 rounded-full border border-yellow-200 bg-yellow-50 px-1.5 text-[10px] font-medium leading-none text-yellow-700 dark:border-yellow-700/50 dark:bg-yellow-900/20 dark:text-yellow-300">
        <Loader2 className="h-2.5 w-2.5 animate-spin" />
        Running
      </span>
    );
  }

  if (s === 'completed' || s === 'success' || s === 'succeeded') {
    return (
      <span className="inline-flex h-5 items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 text-[10px] font-medium leading-none text-emerald-700 dark:border-emerald-700/50 dark:bg-emerald-900/20 dark:text-emerald-300">
        Done{duration ? ` · ${duration}` : ''}
      </span>
    );
  }

  if (s === 'failed' || s === 'error') {
    return (
      <span className="inline-flex h-5 items-center rounded-full border border-red-200 bg-red-50 px-1.5 text-[10px] font-medium leading-none text-red-700 dark:border-red-700/50 dark:bg-red-900/20 dark:text-red-300">
        Failed{duration ? ` · ${duration}` : ''}
      </span>
    );
  }

  return null;
};

export function DockHeader() {
  const {
    open,
    onOpenChange,
    activeView,
    onViewChange,
    fetchExecutionHistory,
    isExecutionHistoryLoading,
  } = useFlowExecutionDock();

  const flowId = useAppSelector(selectActiveFlowId);
  const flowExecution = useAppSelector((state) =>
    flowId ? state.flowChat?.chats?.[String(flowId)]?.flowExecution || null : null
  );

  const flowStatus = flowExecution?.flowStatus ?? null;
  const duration = useMemo(() => computeDuration(flowExecution?.events), [flowExecution?.events]);

  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center h-8 px-2 border-b border-border/50 bg-card shrink-0 gap-2">
      {/* Left: chevron toggle + terminal icon */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          aria-label={open ? 'Collapse panel' : 'Expand panel'}
          onClick={() => typeof onOpenChange === 'function' && onOpenChange(!open)}
          className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors"
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>
        <TerminalSquare className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
      </div>

      {/* Center: tabs */}
      <div className="min-w-0 flex items-center justify-start">
        <Tabs
          value={activeView}
          onValueChange={(nextView) => {
            if (nextView !== activeView && typeof onViewChange === 'function') {
              onViewChange(nextView);
            }
            if (!open && typeof onOpenChange === 'function') {
              onOpenChange(true);
            }
          }}
          className="min-w-0"
        >
          <TabsList variant="line" className="h-7 border-b-0 gap-0">
            <TabsTrigger
              value="logs"
              className="h-7 rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-medium leading-none text-muted-foreground/85 hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              Logs
            </TabsTrigger>
            <TabsTrigger
              value="history"
              className="h-7 rounded-none border-b-2 border-transparent px-2.5 text-[11px] font-medium leading-none text-muted-foreground/85 hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              History
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Right: refresh (history tab only) + status badge */}
      <div className="flex items-center gap-2 shrink-0 justify-self-end">
        <StatusBadge flowStatus={flowStatus} duration={duration} />

        {activeView === 'history' && (
          <button
            type="button"
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
            onClick={fetchExecutionHistory}
            disabled={isExecutionHistoryLoading}
            aria-label="Refresh history"
            title="Refresh history"
          >
            <RefreshCw
              className={`h-3.5 w-3.5${
                isExecutionHistoryLoading ? ' animate-spin motion-reduce:animate-none' : ''
              }`}
            />
          </button>
        )}
      </div>
    </div>
  );
}
