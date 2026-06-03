import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Check, Copy, Loader2, OctagonX } from 'lucide-react';
import emptyHistoryDark from '@/assets/svg/emptyHistoryDark.svg';
import emptyHistoryLight from '@/assets/svg/emptyHistoryLight.svg';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { formatDurationLabel, getExecutionDurationMs } from '../utils';
import { normalizeFlowStatusFromExecution } from '../normalizers';
import { PanelEmptyState } from './PanelEmptyState';
import { StopExecutionDialog } from './StopExecutionDialog';
import { useAppDispatch } from '@/hooks/useRedux';
import { setBuilderSidebarTab } from '@/redux/slices/flowBuilderSlice';
import { useFlowExecutionDock } from './FlowExecutionDockContext';

const formatExecutionTimestamp = (value) => {
  if (!value) return 'Unknown time';
  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) return String(value);
  return parsedDate.toLocaleString();
};

const formatExecutionStatus = (status) => {
  if (!status) return 'Unknown';
  const raw = String(status).trim();
  const normalized = raw.toLowerCase();
  if (normalized.includes('cancel')) return 'Stopped';
  return raw.replace(/[_-]/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
};

const getExecutionStatusClassName = (status) => {
  const normalizedStatus = String(status || '')
    .trim()
    .toLowerCase();
  if (['completed', 'success', 'succeeded'].includes(normalizedStatus))
    return 'flow-builder__execution-status-chip--completed';
  if (['failed', 'error', 'cancelled'].includes(normalizedStatus))
    return 'flow-builder__execution-status-chip--failed';
  if (['running', 'in progress', 'processing'].includes(normalizedStatus))
    return 'flow-builder__execution-status-chip--running';
  return 'flow-builder__execution-status-chip--idle';
};

function formatLiveElapsed(ms) {
  if (!Number.isFinite(ms) || ms < 0) return null;
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  if (m > 0) return `${m}m ${totalSec % 60}s`;
  return `${totalSec}s`;
}

function LiveDuration({ startedAt }) {
  const startMs = useMemo(() => {
    if (!startedAt) return null;
    const t = new Date(startedAt).getTime();
    return Number.isFinite(t) ? t : null;
  }, [startedAt]);

  const [elapsed, setElapsed] = useState(() => (startMs ? Date.now() - startMs : null));

  useEffect(() => {
    if (startMs === null) return;
    setElapsed(Date.now() - startMs);
    const id = setInterval(() => setElapsed(Date.now() - startMs), 1000);
    return () => clearInterval(id);
  }, [startMs]);

  return <span>{elapsed !== null ? (formatLiveElapsed(elapsed) ?? 'Starting…') : 'Starting…'}</span>;
}

export function ExecutionHistoryPanel() {
  const dispatch = useAppDispatch();

  const {
    executionHistory,
    isExecutionHistoryLoading,
    executionHistoryError,
    selectedExecutionId,
    isExecutionConversationLoading,
    handleExecutionSelect,
    stoppingExecutionId,
    handleStopExecution,
    hasMoreExecutions,
    isLoadingMoreExecutions,
    loadMoreExecutions,
  } = useFlowExecutionDock();

  const [stopDialogExecutionId, setStopDialogExecutionId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const copyTimeoutRef = useRef(null);

  const handleCopyId = useCallback((e, id) => {
    e.stopPropagation();
    if (!navigator?.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(id)
      .then(() => {
        setCopiedId(id);
        clearTimeout(copyTimeoutRef.current);
        copyTimeoutRef.current = setTimeout(() => setCopiedId(null), 1500);
      })
      .catch(() => {
        // clipboard write failed (non-secure origin or denied permission) — silently ignore
      });
  }, []);

  useEffect(() => () => clearTimeout(copyTimeoutRef.current), []);
  const hasExecutions = Array.isArray(executionHistory) && executionHistory.length > 0;

  const scrollContainerRef = useRef(null);

  useEffect(() => {
    if (!scrollContainerRef.current) return;

    const handleScroll = (e) => {
      const element = e.target;
      const isNearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 100;
      if (isNearBottom && hasMoreExecutions && !isLoadingMoreExecutions) {
        loadMoreExecutions();
      }
    };

    const container = scrollContainerRef.current;
    container.addEventListener('scroll', handleScroll);
    return () => container.removeEventListener('scroll', handleScroll);
  }, [hasMoreExecutions, isLoadingMoreExecutions, loadMoreExecutions]);

  return (
    <div ref={scrollContainerRef} className="mt-1 h-[30vh] overflow-y-auto">
      <div className="overflow-y-auto space-y-2">
        {executionHistoryError && (
          <p className="flow-builder__execution-history-error">{executionHistoryError}</p>
        )}

        {isExecutionHistoryLoading && (
          <p
            className="flow-builder__execution-history-loading flow-builder__execution-history-loading--panel"
            role="status"
          >
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            <span className="text-muted-foreground">Loading execution history...</span>
            <span className="flow-builder__execution-history-loading-body">
              Please wait while we fetch the latest runs for this flow.
            </span>
          </p>
        )}

        {!isExecutionHistoryLoading && !hasExecutions && !executionHistoryError && (
          <PanelEmptyState
            icon={
              <>
                <img
                  src={emptyHistoryLight}
                  alt=""
                  aria-hidden="true"
                  className="h-8 w-8 dark:hidden opacity-50"
                />
                <img
                  src={emptyHistoryDark}
                  alt=""
                  aria-hidden="true"
                  className="h-8 w-8 hidden dark:block opacity-50"
                />
              </>
            }
            title="No execution history yet"
            description="Run this flow once to see records here."
          />
        )}

        {hasExecutions && !isExecutionHistoryLoading && (
          <div className="flow-builder__execution-history-table-wrap overflow-x-auto">
            <TooltipProvider delayDuration={300}>
              <Table className="min-w-full text-xs [&_th]:h-9 [&_th]:px-3 [&_th]:py-2 [&_th]:text-[11px] [&_th]:font-medium [&_td]:px-3 [&_td]:py-2 [&_td]:text-[11px] [&_th:last-child]:!text-left [&_td:last-child]:!text-left">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[100px] whitespace-nowrap">Date &amp; Time</TableHead>
                    <TableHead className="table-cell w-[200px] text-left whitespace-nowrap">
                      Execution ID
                    </TableHead>
                    <TableHead className="w-[78px] sm:w-[96px] text-right">Duration</TableHead>
                    <TableHead className="w-[100px] text-center">Status</TableHead>
                    <TableHead className="w-[48px] text-center" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {executionHistory.map((execution, index) => {
                    const isSelected = selectedExecutionId === execution.id;
                    const fallbackId = `execution-${index + 1}`;
                    const idLabel = execution.id || fallbackId;
                    const statusLabel = formatExecutionStatus(execution.status);
                    const createdAtLabel = formatExecutionTimestamp(execution.createdAt);
                    const isRunningExecution =
                      normalizeFlowStatusFromExecution(execution.status) === 'running';
                    const isStoppingThis = stoppingExecutionId === execution.id;

                    return (
                      <TableRow
                        key={execution.id || fallbackId}
                        className={cn(
                          'flow-builder__execution-history-row',
                          isSelected && 'flow-builder__execution-history-row--active',
                          isExecutionConversationLoading &&
                            'flow-builder__execution-history-row--loading'
                        )}
                        onClick={() => {
                          if (!isExecutionConversationLoading) {
                            handleExecutionSelect(execution);
                            dispatch(setBuilderSidebarTab('chat'));
                          }
                        }}
                      >
                        <TableCell className="whitespace-nowrap" title={createdAtLabel}>
                          {createdAtLabel}
                        </TableCell>
                        <TableCell
                          className="table-cell font-mono text-xs sm:text-sm text-left whitespace-nowrap"
                          title={idLabel}
                        >
                          {idLabel}
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                className="ml-4 inline-flex align-middle text-muted-foreground hover:text-foreground transition-colors"
                                onClick={(e) => handleCopyId(e, idLabel)}
                                aria-label="Copy execution ID"
                              >
                                {copiedId === idLabel ? (
                                  <Check className="h-3 w-3 text-green-500" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>
                              {copiedId === idLabel ? 'Copied!' : 'Copy execution ID'}
                            </TooltipContent>
                          </Tooltip>
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums text-muted-foreground text-right">
                          {isRunningExecution ? (
                            <LiveDuration
                              startedAt={
                                execution.startedAt ??
                                execution.started_at ??
                                execution.createdAt
                              }
                            />
                          ) : (
                            formatDurationLabel(getExecutionDurationMs(execution))
                          )}
                        </TableCell>
                        <TableCell className="truncate">
                          <span
                            className={cn(
                              'flow-builder__execution-status-chip',
                              getExecutionStatusClassName(execution.status)
                            )}
                          >
                            {statusLabel}
                          </span>
                        </TableCell>
                        <TableCell className="text-center">
                          {isRunningExecution && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-destructive transition-colors disabled:opacity-40 mx-auto"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setStopDialogExecutionId(execution.id);
                                  }}
                                  disabled={isStoppingThis}
                                  aria-label="Stop execution"
                                >
                                  {isStoppingThis ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <OctagonX className="h-4 w-4" />
                                  )}
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>Stop execution</TooltipContent>
                            </Tooltip>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TooltipProvider>
          </div>
        )}
      </div>

      {isLoadingMoreExecutions && (
        <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>Loading more executions...</span>
        </div>
      )}

      <StopExecutionDialog
        open={Boolean(stopDialogExecutionId)}
        onClose={() => setStopDialogExecutionId(null)}
        onConfirm={async () => {
          if (stopDialogExecutionId) {
            await handleStopExecution(stopDialogExecutionId);
          }
          setStopDialogExecutionId(null);
        }}
        loading={stoppingExecutionId === stopDialogExecutionId && Boolean(stoppingExecutionId)}
      />
    </div>
  );
}
