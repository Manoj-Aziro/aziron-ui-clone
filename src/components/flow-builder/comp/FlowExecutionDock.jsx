import { memo, useMemo, useRef } from 'react';
import PropTypes from 'prop-types';
import { Accordion, AccordionContent, AccordionItem } from '@/components/ui/accordion';
import { FlowExecutionDockContext } from './FlowExecutionDockContext';
import { DockHeader } from './DockHeader';
import { ExecutionHistoryPanel } from './ExecutionHistoryPanel';
import { ExecutionLogsPanel } from './ExecutionLogsPanel';
import { useAppSelector } from '@/hooks/useRedux';
import { useFlowBuilderContext } from '../useFlowBuilderContext';
import { useFlowExecutionHistory } from '../hooks/useFlowExecutionHistory';

export const FlowExecutionDock = memo(function FlowExecutionDock({
  nodes,
  open,
  onOpenChange,
  onViewChange,
  view,
  onExecutionVariablesLoaded,
}) {
  const activeView = view === 'history' ? 'history' : 'logs';

  // Lift execution history hook here so DockHeader can access fetchExecutionHistory
  // for the refresh button without further prop drilling.
  // Read flowId from FlowBuilderContext (synchronous render-time value) rather
  // than selectActiveFlowId (written by a useEffect) to avoid one-render stale
  // data on fast flow navigation.
  const flowBuilderCtx = useFlowBuilderContext();
  const flowId = flowBuilderCtx?.flowId || null;
  const flowExecution = useAppSelector((state) =>
    flowId ? state.flowChat?.chats?.[String(flowId)]?.flowExecution || null : null
  );

  // Latch: once the dock has been opened for the current flowId we keep
  // enabled=true so that closing/re-opening the dock never re-triggers the
  // initial fetch or clears the already-loaded history.
  const hasBeenOpenedRef = useRef(false);
  if (open) hasBeenOpenedRef.current = true;
  // Reset the latch when the flow changes so a fresh fetch fires on next open.
  const prevFlowIdRef = useRef(flowId);
  if (prevFlowIdRef.current !== flowId) {
    prevFlowIdRef.current = flowId;
    hasBeenOpenedRef.current = false;
  }
  const fetchEnabled = hasBeenOpenedRef.current;

  const historyHook = useFlowExecutionHistory({
    flowId,
    nodes,
    flowExecution,
    enabled: fetchEnabled,
    onExecutionVariablesLoaded,
  });

  const contextValue = useMemo(
    () => ({
      open,
      onOpenChange,
      onViewChange,
      activeView,
      // history hook surface — DockHeader uses fetchExecutionHistory + isExecutionHistoryLoading
      // flowExecution is exposed so DockHeader can read status/events without a
      // separate (potentially stale) Redux selector.
      flowExecution,
      ...historyHook,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, onOpenChange, onViewChange, activeView, historyHook]
  );

  return (
    <FlowExecutionDockContext.Provider value={contextValue}>
      <section className="border-t border-border/50 bg-background flex flex-col">
        <DockHeader />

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
            <AccordionContent className="flow-builder__execution-history-content">
              {activeView === 'history' ? <ExecutionHistoryPanel /> : <ExecutionLogsPanel />}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </section>
    </FlowExecutionDockContext.Provider>
  );
});

FlowExecutionDock.propTypes = {
  nodes: PropTypes.array,
  view: PropTypes.oneOf(['logs', 'history']),
  open: PropTypes.bool,
  onOpenChange: PropTypes.func,
  onViewChange: PropTypes.func,
  onExecutionVariablesLoaded: PropTypes.func,
};

FlowExecutionDock.defaultProps = {
  nodes: [],
  view: 'logs',
  open: false,
  onOpenChange: undefined,
  onViewChange: undefined,
  onExecutionVariablesLoaded: undefined,
};
