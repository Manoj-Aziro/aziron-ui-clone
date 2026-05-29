import { memo, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Loader2,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  TerminalSquare,
  Square,
} from 'lucide-react';
import emptyHistoryDark from '@/assets/svg/emptyHistoryDark.svg';
import emptyHistoryLight from '@/assets/svg/emptyHistoryLight.svg';

import { Accordion, AccordionContent, AccordionItem } from '@/components/ui/accordion';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
  formatDurationLabel,
  formatLogTime,
  getExecutionDurationMs,
  getLogDotClass,
} from '../utils';
import { normalizeFlowStatusFromExecution } from '../normalizers';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PanelEmptyState } from './PanelEmptyState';
import { StopExecutionDialog } from './StopExecutionDialog';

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

  // Show cancelled executions as a red "Stopped" state
  if (normalized.includes('cancel')) {
    return 'Stopped';
  }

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

const getFlowLogEventKey = (logEvent) => {
  if (!logEvent || typeof logEvent !== 'object') {
    return '';
  }

  if (logEvent.id !== undefined && logEvent.id !== null && String(logEvent.id).trim()) {
    return `id:${String(logEvent.id).trim()}`;
  }

  return [
    logEvent.timestamp || '',
    logEvent.eventType || '',
    logEvent.nodeId || '',
    logEvent.nodeName || '',
    logEvent.message || '',
    logEvent.nodeOutput?.message || '',
  ].join('|');
};

let sessionFlowEvents = [];

const appendSessionFlowEvents = (incomingFlowEvents) => {
  if (!Array.isArray(incomingFlowEvents) || incomingFlowEvents.length === 0) {
    return sessionFlowEvents;
  }

  const nextSessionFlowEvents = [...sessionFlowEvents];
  const existingKeys = new Set(nextSessionFlowEvents.map(getFlowLogEventKey));

  incomingFlowEvents.forEach((event) => {
    const eventKey = getFlowLogEventKey(event);
    if (!eventKey || existingKeys.has(eventKey)) {
      return;
    }

    existingKeys.add(eventKey);
    nextSessionFlowEvents.push(event);
  });

  sessionFlowEvents = nextSessionFlowEvents;
  return sessionFlowEvents;
};

/** Status badge shown next to "Logs" in the header */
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
        Done · {duration ? ` ${duration}` : ''}
      </span>
    );
  }

  if (s === 'failed' || s === 'error') {
    return (
      <span className="inline-flex h-5 items-center rounded-full border border-red-200 bg-red-50 px-1.5 text-[10px] font-medium leading-none text-red-700 dark:border-red-700/50 dark:bg-red-900/20 dark:text-red-300">
        Failed · {duration ? ` ${duration}` : ''}
      </span>
    );
  }

  if (flowStatus === 'conversionLoading') {
    return (
      <span className="inline-flex h-5 items-center gap-1 rounded-full border border-yellow-200 bg-yellow-50 px-1.5 text-[10px] font-medium leading-none text-yellow-700 dark:border-yellow-700/50 dark:bg-yellow-900/20 dark:text-yellow-300">
        <Loader2 className="h-2.5 w-2.5 animate-spin" />
        Loading...
      </span>
    );
  }

  return null;
};

export const FlowExecutionDock = memo(function FlowExecutionDock({
  executions,
  flowEvents,
  flowExecutionId,
  flowStatus,
  selectedExecutionId,
  isLoading,
  isConversationLoading,
  error,
  onRefresh,
  onSelectExecution,
  onSwitchToChat,
  onStopExecution,
  stoppingExecutionId,
  open,
  onOpenChange,
  onViewChange,
  view,
}) {
  const accumulatedFlowEvents = appendSessionFlowEvents(flowEvents);
  const hasExecutions = Array.isArray(executions) && executions.length > 0;
  const hasLogs = accumulatedFlowEvents.length > 0;

  const activeView = view === 'history' ? 'history' : 'logs';
  const historyScrollRef = useRef(null);
  const logsScrollRef = useRef(null);

  const [stopDialogExecutionId, setStopDialogExecutionId] = useState(null);

  /** Returns seconds elapsed between first and last event timestamps */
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

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }

    if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    }

    return `${seconds}s`;
  };

  const shortExecutionId = useMemo(() => {
    if (!flowExecutionId) return null;
    return String(flowExecutionId).replace(/-/g, '').slice(0, 8);
  }, [flowExecutionId]);

  const duration = useMemo(() => computeDuration(flowEvents), [flowEvents]);

  const filnalizeStatus = isConversationLoading ? 'conversionLoading' : flowStatus;
  useEffect(() => {
    if (!hasLogs || !logsScrollRef.current) return;
    logsScrollRef.current.scrollTop = logsScrollRef.current.scrollHeight;
  }, [accumulatedFlowEvents.length, hasLogs]);

  return (
    <section className="border-t border-border/50 bg-background flex flex-col">
      {' '}
      {/* ── Panel header ── */}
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

        {/* Center: shadcn tabs with line variant for visual cohesion */}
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

        {/* Right: status badge + conditional refresh */}
        <div className="flex items-center gap-2 shrink-0 justify-self-end">
          <StatusBadge flowStatus={filnalizeStatus} duration={duration} />
          {activeView === 'history' && (
            <button
              type="button"
              className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
              onClick={onRefresh}
              disabled={isLoading}
              aria-label="Refresh history"
              title="Refresh history"
            >
              <RefreshCw
                className={cn(
                  'h-3.5 w-3.5',
                  isLoading && 'animate-spin motion-reduce:animate-none'
                )}
              />
            </button>
          )}
        </div>
      </div>
      <Accordion
        type="single"
        collapsible
        value={open ? 'execution-history' : ''}
        onValueChange={(nextValue) => {
          if (typeof onOpenChange === 'function') {
            onOpenChange(nextValue === 'execution-history');
          }
        }}
        className="flow-builder__execution-history-accordion h-full flex flex-col"
      >
        <AccordionItem
          value="execution-history"
          className="flow-builder__execution-history-item flex flex-col flex-1 h-2"
        >
          {/* <div className="flow-builder__execution-history-header">
            <AccordionTrigger className="cursor-pointer px-2 py-0 hover:no-underline bg-card flow-builder__execution-history-trigger h-6">
              <div className="flex items-center gap-4 text-xs">
                <span className="hover:no-underline">
                  {activeView === 'logs' ? 'Logs' : 'History'}
                </span>
              </div>
            </AccordionTrigger>

            {activeView === 'history' ? (
              <button
                type="button"
                className="flow-builder__execution-history-action"
                onClick={onRefresh}
                disabled={isLoading}
                aria-label="Refresh execution history"
                title="Refresh execution history"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin')} />
                <span>Refresh</span>
              </button>
            ) : null}
          </div> */}

          <AccordionContent className="flow-builder__execution-history-content">
            {activeView === 'history' ? (
              <div className="mt-1 h-[30vh] overflow-y-auto">
                <div ref={historyScrollRef} className="overflow-y-auto space-y-2">
                  {error && <p className="flow-builder__execution-history-error">{error}</p>}

                  {isLoading && (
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

                  {!isLoading && !hasExecutions && !error && (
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

                  {hasExecutions && !isLoading && (
                    <div className="flow-builder__execution-history-table-wrap">
                      <Table className="table-fixed text-xs [&_th]:h-9 [&_th]:px-3 [&_th]:py-2 [&_th]:text-[11px] [&_th]:font-medium [&_td]:px-3 [&_td]:py-2 [&_td]:text-[11px] [&_th:last-child]:!text-left [&_td:last-child]:!text-left">
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[100px] sm:w-[100px]">
                              Date &amp; Time
                            </TableHead>
                            <TableHead className="hidden sm:table-cell w-[200px] text-left">
                              Execution ID
                            </TableHead>
                            <TableHead className="w-[78px] sm:w-[96px] text-right">
                              Duration
                            </TableHead>
                            <TableHead className="w-[100px] text-center">Status</TableHead>
                            <TableHead className="w-[48px] text-center" />
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {executions.map((execution, index) => {
                            const isSelected = selectedExecutionId === execution.id;
                            const fallbackId = `execution-${index + 1}`;
                            const idLabel = execution.id || fallbackId;
                            const statusLabel = formatExecutionStatus(execution.status);
                            const createdAtLabel = formatExecutionTimestamp(execution.createdAt);
                            const durationLabel = formatDurationLabel(
                              getExecutionDurationMs(execution)
                            );
                            const isRunningExecution =
                              normalizeFlowStatusFromExecution(execution.status) === 'running';
                            const isStoppingThis = stoppingExecutionId === execution.id;
                            return (
                              <TableRow
                                key={execution.id || fallbackId}
                                className={cn(
                                  'flow-builder__execution-history-row',
                                  isSelected && 'flow-builder__execution-history-row--active',
                                  isConversationLoading &&
                                    'flow-builder__execution-history-row--loading'
                                )}
                                onClick={() => {
                                  if (!isConversationLoading) {
                                    onSelectExecution(execution);
                                    if (typeof onSwitchToChat === 'function') onSwitchToChat();
                                  }
                                }}
                              >
                                <TableCell className="truncate" title={createdAtLabel}>
                                  {createdAtLabel}
                                  <span className="mt-0.5 block sm:hidden font-mono text-[10px] text-muted-foreground">
                                    {idLabel}
                                  </span>
                                </TableCell>
                                <TableCell
                                  className="hidden sm:table-cell font-mono text-xs sm:text-sm text-left"
                                  title={idLabel}
                                >
                                  {idLabel}
                                </TableCell>
                                <TableCell className="font-mono text-xs tabular-nums text-muted-foreground text-right">
                                  {durationLabel}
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
                                    <button
                                      type="button"
                                      className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-destructive transition-colors disabled:opacity-40 mx-auto"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setStopDialogExecutionId(execution.id);
                                      }}
                                      disabled={isStoppingThis}
                                      aria-label="Stop execution"
                                      title="Stop execution"
                                    >
                                      {isStoppingThis ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Square className="h-3 w-3" />
                                      )}
                                    </button>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}

                  {/* {isConversationLoading && (
                    <p className="flow-builder__execution-history-loading">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading execution details...
                    </p>
                  )} */}
                </div>
              </div>
            ) : (
              <div className="mt-1 h-[30vh] overflow-y-auto">
                <div ref={logsScrollRef} className="overflow-y-auto px-1 text-xs space-y-1">
                  {!isLoading && !hasLogs && !error && (
                    <PanelEmptyState
                      icon={
                        <TerminalSquare
                          className="h-8 w-8 text-muted-foreground"
                          aria-hidden="true"
                        />
                      }
                      title="No logs yet"
                      description="Run this flow once to see execution events here."
                    />
                  )}

                  {hasLogs && (
                    <div className="flow-builder__execution-history-table-wrap">
                      <Table className="table-fixed text-xs [&_th]:h-9 [&_th]:px-3 [&_th]:py-2 [&_th]:text-[11px] [&_th]:font-medium [&_td]:px-3 [&_td]:py-2 [&_td]:text-[11px] [&_th:last-child]:!text-left [&_td:last-child]:!text-left">
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-8 text-center" />
                            <TableHead className="hidden sm:table-cell w-[124px] text-center">
                              Execution ID
                            </TableHead>
                            <TableHead className="w-[104px] sm:w-[132px] text-right">
                              Time
                            </TableHead>
                            <TableHead className="text-left">Event</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {flowEvents.map((logEvent, index) => {
                            const timeLabel = formatLogTime(logEvent.timestamp);
                            const nodeLabel = logEvent.nodeName || logEvent.nodeId || 'flow';
                            const messageText =
                              logEvent.message ||
                              (logEvent.nodeOutput && logEvent.nodeOutput.message) ||
                              '';
                            const dotClass = getLogDotClass(logEvent.eventType);
                            const isFailureEvent = dotClass === 'bg-red-500';

                            return (
                              <TableRow
                                key={logEvent.id || `flow-log-${index}`}
                                className="hover:bg-muted/40 transition-colors"
                              >
                                <TableCell className="w-8">
                                  <span
                                    className={cn('h-2 w-2 rounded-full block mx-auto', dotClass)}
                                    aria-hidden="true"
                                  />
                                </TableCell>
                                <TableCell className="hidden sm:table-cell w-[124px] font-mono text-xs text-muted-foreground truncate">
                                  {shortExecutionId || '—'}
                                </TableCell>
                                <TableCell className="w-[104px] sm:w-[132px] font-mono text-xs tabular-nums text-muted-foreground text-right">
                                  {timeLabel}
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    'font-mono text-xs max-w-0 truncate',
                                    isFailureEvent
                                      ? 'text-red-500 dark:text-red-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  )}
                                  title={
                                    messageText ? `[${nodeLabel}] ${messageText}` : `[${nodeLabel}]`
                                  }
                                >
                                  <span className="sm:hidden mr-1 text-[10px] text-muted-foreground">
                                    {shortExecutionId || '—'}
                                  </span>
                                  [{nodeLabel}]{messageText ? ` ${messageText}` : ''}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
      <StopExecutionDialog
        open={Boolean(stopDialogExecutionId)}
        onClose={() => setStopDialogExecutionId(null)}
        onConfirm={async () => {
          if (stopDialogExecutionId && typeof onStopExecution === 'function') {
            await onStopExecution(stopDialogExecutionId);
          }
          setStopDialogExecutionId(null);
        }}
        loading={stoppingExecutionId === stopDialogExecutionId && Boolean(stoppingExecutionId)}
      />
    </section>
  );
});

FlowExecutionDock.propTypes = {
  executions: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      label: PropTypes.string,
      status: PropTypes.string,
      createdAt: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      startedAt: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      completedAt: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      duration: PropTypes.oneOfType([PropTypes.number, PropTypes.oneOf([null])]),
    })
  ),
  flowEvents: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      eventType: PropTypes.string,
      nodeId: PropTypes.string,
      nodeName: PropTypes.string,
      timestamp: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      message: PropTypes.string,
    })
  ),
  flowExecutionId: PropTypes.string,
  flowStatus: PropTypes.string,
  selectedExecutionId: PropTypes.string,
  isLoading: PropTypes.bool,
  isConversationLoading: PropTypes.bool,
  error: PropTypes.string,
  onRefresh: PropTypes.func,
  onSelectExecution: PropTypes.func.isRequired,
  onStopExecution: PropTypes.func,
  stoppingExecutionId: PropTypes.string,
  onSwitchToChat: PropTypes.func,
  onViewChange: PropTypes.func,
  view: PropTypes.oneOf(['logs', 'history']),
  open: PropTypes.bool,
  onOpenChange: PropTypes.func,
};

FlowExecutionDock.defaultProps = {
  executions: [],
  flowEvents: [],
  flowExecutionId: null,
  flowStatus: null,
  selectedExecutionId: null,
  isLoading: false,
  isConversationLoading: false,
  error: null,
  onRefresh: undefined,
  onStopExecution: undefined,
  stoppingExecutionId: null,
  onSwitchToChat: undefined,
  onViewChange: undefined,
  view: 'logs',
  open: false,
  onOpenChange: undefined,
};
