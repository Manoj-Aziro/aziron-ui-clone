import { useEffect, useMemo, useReducer, useRef } from 'react';
import { TerminalSquare } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { formatLogTime, getLogDotClass } from '../utils';
import { PanelEmptyState } from './PanelEmptyState';
import { useAppSelector } from '@/hooks/useRedux';
import { useFlowBuilderContext } from '../useFlowBuilderContext';

const getFlowLogEventKey = (logEvent) => {
  if (!logEvent || typeof logEvent !== 'object') return '';
  if (logEvent.id !== undefined && logEvent.id !== null && String(logEvent.id).trim()) {
    return `id:${String(logEvent.executionId || '')}:${String(logEvent.id).trim()}`;
  }
  return [
    logEvent.executionId || '',
    logEvent.timestamp || '',
    logEvent.eventType || '',
    logEvent.nodeId || '',
    logEvent.nodeName || '',
    logEvent.message || '',
    logEvent.nodeOutput?.message || '',
  ].join('|');
};

const mergeUniqueFlowEvents = (existingFlowEvents, incomingFlowEvents) => {
  if (!Array.isArray(incomingFlowEvents) || incomingFlowEvents.length === 0) {
    return existingFlowEvents;
  }
  const existingKeys = new Set(existingFlowEvents.map(getFlowLogEventKey));
  let didAppend = false;
  const nextFlowEvents = [...existingFlowEvents];
  incomingFlowEvents.forEach((event) => {
    const eventKey = getFlowLogEventKey(event);
    if (!eventKey || existingKeys.has(eventKey)) return;
    existingKeys.add(eventKey);
    nextFlowEvents.push(event);
    didAppend = true;
  });
  return didAppend ? nextFlowEvents : existingFlowEvents;
};

const initialAccumulatedFlowEventsState = {
  flowKey: null,
  events: [],
};

const accumulatedFlowEventsReducer = (state, action) => {
  if (action?.type !== 'sync') return state;

  const nextFlowKey =
    action.flowId === null || action.flowId === undefined ? null : String(action.flowId);
  const baseEvents = state.flowKey === nextFlowKey ? state.events : [];
  const nextEvents = mergeUniqueFlowEvents(baseEvents, action.flowEvents);

  if (state.flowKey === nextFlowKey && state.events === nextEvents) {
    return state;
  }

  return {
    flowKey: nextFlowKey,
    events: nextEvents,
  };
};
// ─────────────────────────────────────────────────────────────────────────────

export function ExecutionLogsPanel() {
  // Derive flowId from FlowBuilderContext (synchronous, set at render time by
  // FlowModeProvider) rather than from selectActiveFlowId (written via a
  // useEffect in useFlowReduxSync). On fast navigation the Redux value can
  // still refer to the previous flow, causing the accumulator to merge logs
  // from the wrong flow before the effect fires.
  const flowBuilderCtx = useFlowBuilderContext();
  const flowId = flowBuilderCtx?.flowId || null;

  const flowExecution = useAppSelector((state) =>
    flowId ? state.flowChat?.chats?.[String(flowId)]?.flowExecution || null : null
  );

  const flowEvents = flowExecution?.events;
  const flowExecutionId = flowExecution?.executionId || null;

  const logsScrollRef = useRef(null);
  const [accumulatedFlowEventsState, dispatchAccumulatedFlowEvents] = useReducer(
    accumulatedFlowEventsReducer,
    initialAccumulatedFlowEventsState
  );

  useEffect(() => {
    dispatchAccumulatedFlowEvents({
      type: 'sync',
      flowId,
      flowEvents: Array.isArray(flowEvents) ? flowEvents : [],
    });
  }, [flowEvents, flowId]);

  const accumulatedFlowEvents = accumulatedFlowEventsState.events;

  const hasLogs = accumulatedFlowEvents.length > 0;

  const shortExecutionId = useMemo(() => {
    if (!flowExecutionId) return null;
    return String(flowExecutionId).replaceAll('-', '').slice(0, 8);
  }, [flowExecutionId]);

  const formatShortId = (id) => {
    if (!id) return null;
    return String(id).replaceAll('-', '').slice(0, 8);
  };

  useEffect(() => {
    if (!hasLogs || !logsScrollRef.current) return;
    logsScrollRef.current.scrollTop = logsScrollRef.current.scrollHeight;
  }, [accumulatedFlowEvents.length, hasLogs]);

  return (
    <div className="mt-1 h-[30vh] overflow-y-auto">
      <div ref={logsScrollRef} className="overflow-y-auto px-1 text-xs space-y-1">
        {!hasLogs && (
          <PanelEmptyState
            icon={<TerminalSquare className="h-8 w-8 text-muted-foreground" aria-hidden="true" />}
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
                  <TableHead className="w-[104px] sm:w-[132px] text-right">Time</TableHead>
                  <TableHead className="text-left">Event</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accumulatedFlowEvents.map((logEvent, index) => {
                  const timeLabel = formatLogTime(logEvent.timestamp);
                  const nodeLabel = logEvent.nodeName || logEvent.nodeId || 'flow';
                  const messageText =
                    logEvent.message || (logEvent.nodeOutput && logEvent.nodeOutput.message) || '';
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
                        {formatShortId(logEvent.executionId) || shortExecutionId || '—'}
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
                        title={messageText ? `[${nodeLabel}] ${messageText}` : `[${nodeLabel}]`}
                      >
                        <span className="sm:hidden mr-1 text-[10px] text-muted-foreground">
                          {formatShortId(logEvent.executionId) || shortExecutionId || '—'}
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
  );
}
