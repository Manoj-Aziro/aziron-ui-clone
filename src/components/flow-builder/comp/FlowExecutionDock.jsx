import { memo, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { Loader2, RefreshCw, Logs } from 'lucide-react';
import emptyHistoryDark from '@/assets/svg/emptyHistoryDark.svg';
import emptyHistoryLight from '@/assets/svg/emptyHistoryLight.svg';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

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

export const FlowExecutionDock = memo(function FlowExecutionDock({
  executions,
  flowEvents,
  selectedExecutionId,
  isLoading,
  isConversationLoading,
  error,
  onRefresh,
  onSelectExecution,
  open,
  onOpenChange,
  view,
}) {
  const accumulatedFlowEvents = appendSessionFlowEvents(flowEvents);
  const hasExecutions = Array.isArray(executions) && executions.length > 0;
  const hasLogs = accumulatedFlowEvents.length > 0;

  const activeView = view === 'history' ? 'history' : 'logs';
  const historyScrollRef = useRef(null);
  const logsScrollRef = useRef(null);

  useEffect(() => {
    if (!hasLogs || !logsScrollRef.current) return;
    logsScrollRef.current.scrollTop = logsScrollRef.current.scrollHeight;
  }, [accumulatedFlowEvents.length, hasLogs]);

  return (
    <section>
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
          <div className="flow-builder__execution-history-header">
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
          </div>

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
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="flow-builder__execution-history-loading-title">
                        Loading execution history...
                      </span>
                      <span className="flow-builder__execution-history-loading-body">
                        Please wait while we fetch the latest runs for this flow.
                      </span>
                    </p>
                  )}

                  {!isLoading && !hasExecutions && !error && (
                    <p className="flow-builder__execution-history-empty" role="status">
                      <>
                        <img
                          src={emptyHistoryLight}
                          alt="No execution history"
                          aria-hidden="true"
                          className="flow-builder__execution-history-empty-icon dark:hidden"
                        />
                        <img
                          src={emptyHistoryDark}
                          alt="No execution history"
                          aria-hidden="true"
                          className="flow-builder__execution-history-empty-icon hidden dark:block"
                        />
                      </>
                      <span className="flow-builder__execution-history-empty-title">
                        No execution history yet
                      </span>
                      <span className="flow-builder__execution-history-empty-body">
                        Run this flow once to see execution records and status updates here.
                      </span>
                    </p>
                  )}

                  {hasExecutions && !isLoading && (
                    <div className="flow-builder__execution-history-table-wrap">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date &amp; Time</TableHead>
                            <TableHead className="text-left">Execution ID</TableHead>
                            <TableHead className="text-right">Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {executions.map((execution, index) => {
                            const isSelected = selectedExecutionId === execution.id;
                            const fallbackExecutionId = `execution-${index + 1}`;
                            const executionIdLabel = execution.id || fallbackExecutionId;
                            const statusLabel = formatExecutionStatus(execution.status);
                            const createdAtLabel = formatExecutionTimestamp(execution.createdAt);

                            return (
                              <TableRow
                                key={execution.id || fallbackExecutionId}
                                className={cn(
                                  'flow-builder__execution-history-row',
                                  isSelected && 'flow-builder__execution-history-row--active',
                                  isConversationLoading &&
                                    'flow-builder__execution-history-row--loading'
                                )}
                                onClick={() => {
                                  if (isConversationLoading) return;
                                  onSelectExecution(execution);
                                }}
                              >
                                <TableCell>{createdAtLabel}</TableCell>
                                <TableCell className="font-mono text-xs sm:text-sm text-left">
                                  {executionIdLabel}
                                </TableCell>
                                <TableCell>
                                  <span
                                    className={cn(
                                      'flow-builder__execution-status-chip',
                                      getExecutionStatusClassName(execution.status)
                                    )}
                                  >
                                    {statusLabel}
                                  </span>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}

                  {isConversationLoading && (
                    <p className="flow-builder__execution-history-loading">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading execution details...
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-1 h-[30vh] overflow-y-auto">
                <div ref={logsScrollRef} className="overflow-y-auto px-1 text-xs space-y-1">
                  {!isLoading && !hasLogs && !error && (
                    <p className="flow-builder__execution-history-empty" role="status">
                      <>
                        <Logs className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                      </>
                      <span className="flow-builder__execution-history-empty-title">
                        No logs yet
                      </span>
                      <span className="flow-builder__execution-history-empty-body">
                        Run this flow once to see execution events and messages here.
                      </span>
                    </p>
                  )}

                  {hasLogs
                    ? accumulatedFlowEvents.map((logEvent, index) => {
                        const createdAtLabel = formatExecutionTimestamp(logEvent.timestamp);
                        const eventTypeLabel = logEvent.eventType || 'event';
                        const nodeLabel = logEvent.nodeName || logEvent.nodeId || 'flow';
                        const messageText =
                          logEvent.message ||
                          (logEvent.nodeOutput && logEvent.nodeOutput.message) ||
                          '';
                        const eventKey = getFlowLogEventKey(logEvent) || `flow-log-${index}`;

                        return (
                          <p key={eventKey} className="font-mono text-[11px] text-muted-foreground">
                            [{createdAtLabel}] {eventTypeLabel} @ {nodeLabel}
                            {messageText ? ` - ${messageText}` : ''}
                          </p>
                        );
                      })
                    : null}
                </div>
              </div>
            )}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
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
    })
  ),
  flowEvents: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      eventType: PropTypes.string,
      nodeId: PropTypes.string,
      nodeName: PropTypes.string,
      priority: PropTypes.string,
      timestamp: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      message: PropTypes.string,
    })
  ),
  selectedExecutionId: PropTypes.string,
  isLoading: PropTypes.bool,
  isConversationLoading: PropTypes.bool,
  error: PropTypes.string,
  onRefresh: PropTypes.func,
  onSelectExecution: PropTypes.func.isRequired,
  view: PropTypes.oneOf(['logs', 'history']),
  open: PropTypes.bool,
  onOpenChange: PropTypes.func,
};

FlowExecutionDock.defaultProps = {
  executions: [],
  flowEvents: [],
  selectedExecutionId: null,
  isLoading: false,
  isConversationLoading: false,
  error: null,
  onRefresh: undefined,
  view: 'logs',
  open: false,
  onOpenChange: undefined,
};
