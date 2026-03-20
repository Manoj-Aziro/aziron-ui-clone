import { memo, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  if (!value) {
    return 'Unknown time';
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return String(value);
  }

  return parsedDate.toLocaleString();
};

const formatExecutionStatus = (status) => {
  if (!status) {
    return 'Unknown';
  }

  return String(status)
    .replace(/[_-]/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const getExecutionStatusClassName = (status) => {
  const normalizedStatus = String(status || '')
    .trim()
    .toLowerCase();

  if (['completed', 'success', 'succeeded'].includes(normalizedStatus)) {
    return 'flow-builder__execution-status-chip--completed';
  }

  if (['failed', 'error', 'cancelled'].includes(normalizedStatus)) {
    return 'flow-builder__execution-status-chip--failed';
  }

  if (['running', 'in progress', 'processing'].includes(normalizedStatus)) {
    return 'flow-builder__execution-status-chip--running';
  }

  return 'flow-builder__execution-status-chip--idle';
};

export const FlowExecutionDock = memo(function FlowExecutionDock({
  executions,
  flowEvents,
  selectedExecutionId,
  isLoading,
  isConversationLoading,
  error,
  onSelectExecution,
}) {
  const hasExecutions = Array.isArray(executions) && executions.length > 0;
  const hasLogs = Array.isArray(flowEvents) && flowEvents.length > 0;

  const [activeTab, setActiveTab] = useState('');
  const [openItem, setOpenItem] = useState('');
  const historyScrollRef = useRef(null);
  const logsScrollRef = useRef(null);

  useEffect(() => {
    if (!hasExecutions && !hasLogs) {
      return;
    }

    const container = activeTab === 'logs' ? logsScrollRef.current : historyScrollRef.current;
    if (!container) {
      return;
    }

    container.scrollTop = container.scrollHeight;
  }, [activeTab, executions, flowEvents, hasExecutions, hasLogs]);

  return (
    <section className="flow-builder__execution-history-dock">
      <Tabs
        value={activeTab}
        onValueChange={(nextValue) => {
          setActiveTab(nextValue);
          if (!openItem) {
            setOpenItem('execution-history');
          }
        }}
        className="h-full"
      >
        <Accordion
          type="single"
          collapsible
          value={openItem}
          onValueChange={(nextValue) => {
            setOpenItem(nextValue);

            if (nextValue === 'execution-history') {
              setActiveTab('history');
            } else {
              setActiveTab('');
            }
          }}
          className="flow-builder__execution-history-accordion h-full flex flex-col"
        >
          <AccordionItem
            value="execution-history"
            className="flow-builder__execution-history-item flex flex-col flex-1"
          >
            <div className="flow-builder__execution-history-header flex items-center justify-between">
              <TabsList className="w-[190px]">
                <TabsTrigger
                  value="history"
                  className="flex-1 text-[11px] text-foreground data-[state=active]:bg-primary"
                >
                  History
                </TabsTrigger>
                <TabsTrigger
                  value="logs"
                  className="flex-1 text-[11px] text-foreground data-[state=active]:bg-primary"
                >
                  Logs
                </TabsTrigger>
              </TabsList>

              <AccordionTrigger className="flow-builder__execution-history-trigger hover:no-underline shrink-0 px-2 py-2">
                <span className="sr-only">Toggle execution panel</span>
              </AccordionTrigger>
            </div>

            <AccordionContent className="flow-builder__execution-history-content">
              <TabsContent
                value="history"
                className="mt-1 min-h-[40vh] max-h-[40vh] overflow-y-auto"
              >
                <div ref={historyScrollRef} className="overflow-y-auto pr-1 space-y-2">
                  {error ? <p className="flow-builder__execution-history-error">{error}</p> : null}

                  {isLoading ? (
                    <p className="flow-builder__execution-history-loading">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading executions...
                    </p>
                  ) : null}

                  {!isLoading && !hasExecutions && !error ? (
                    <p className="flow-builder__execution-history-empty">
                      No executions found for this flow.
                    </p>
                  ) : null}

                  {hasExecutions ? (
                    <div className="flow-builder__execution-history-table-wrap">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date & Time</TableHead>
                            <TableHead className="text-left">Execution ID</TableHead>
                            <th className="text-left pl-6">Status</th>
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
                                  if (isConversationLoading) {
                                    return;
                                  }
                                  onSelectExecution(execution);
                                }}
                              >
                                <TableCell>{createdAtLabel}</TableCell>
                                <TableCell className="font-mono text-xs sm:text-sm">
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
                  ) : null}

                  {isConversationLoading ? (
                    <p className="flow-builder__execution-history-loading">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading execution details...
                    </p>
                  ) : null}
                </div>
              </TabsContent>

              <TabsContent value="logs" className="mt-1 min-h-[40vh] max-h-[40vh] overflow-y-auto">
                <div ref={logsScrollRef} className="overflow-y-auto pr-1 text-xs space-y-1">
                  {isLoading ? (
                    <p className="flow-builder__execution-history-loading">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading executions...
                    </p>
                  ) : null}

                  {!isLoading && !hasExecutions && !error ? (
                    <p className="flow-builder__execution-history-empty">No logs yet.</p>
                  ) : null}

                  {hasLogs
                    ? flowEvents.map((logEvent, index) => {
                        const createdAtLabel = formatExecutionTimestamp(logEvent.timestamp);
                        const eventTypeLabel = logEvent.eventType || 'event';
                        const nodeLabel = logEvent.nodeName || logEvent.nodeId || 'flow';
                        const priorityLabel = (logEvent.priority || 'info').toLowerCase();
                        const messageText =
                          logEvent.message ||
                          (logEvent.nodeOutput && logEvent.nodeOutput.message) ||
                          '';

                        return (
                          <p
                            key={logEvent.id || `flow-log-${index}`}
                            className="font-mono text-[11px] text-muted-foreground"
                          >
                            [{createdAtLabel}] ({priorityLabel}) {eventTypeLabel} @ {nodeLabel}
                            {messageText ? ` - ${messageText}` : ''}
                          </p>
                        );
                      })
                    : hasExecutions
                      ? executions.map((execution, index) => {
                          const fallbackExecutionId = `execution-${index + 1}`;
                          const executionIdLabel = execution.id || fallbackExecutionId;
                          const statusLabel = formatExecutionStatus(execution.status);
                          const createdAtLabel = formatExecutionTimestamp(execution.createdAt);

                          return (
                            <p
                              key={execution.id || fallbackExecutionId}
                              className="font-mono text-[11px] text-muted-foreground"
                            >
                              [{createdAtLabel}] execution {executionIdLabel} - {statusLabel}
                            </p>
                          );
                        })
                      : null}
                </div>
              </TabsContent>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Tabs>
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
  onSelectExecution: PropTypes.func.isRequired,
};

FlowExecutionDock.defaultProps = {
  executions: [],
  flowEvents: [],
  selectedExecutionId: null,
  isLoading: false,
  isConversationLoading: false,
  error: null,
};
