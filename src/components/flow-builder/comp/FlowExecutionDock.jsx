import { memo, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Accordion, AccordionContent, AccordionItem } from '@/components/ui/accordion';
import { FlowExecutionDockContext } from './FlowExecutionDockContext';
import { DockHeader } from './DockHeader';
import { ExecutionHistoryPanel } from './ExecutionHistoryPanel';
import { ExecutionLogsPanel } from './ExecutionLogsPanel';
import { useAppSelector } from '@/hooks/useRedux';
import { selectActiveFlowId } from '@/redux/slices/flowBuilderSlice';
import { useFlowExecutionHistory } from '../hooks/useFlowExecutionHistory';

export const FlowExecutionDock = memo(function FlowExecutionDock({
  nodes,
  open,
  onOpenChange,
  onViewChange,
  view,
}) {
  const activeView = view === 'history' ? 'history' : 'logs';

  // Lift execution history hook here so DockHeader can access fetchExecutionHistory
  // for the refresh button without further prop drilling.
  const flowId = useAppSelector(selectActiveFlowId);
  const flowExecution = useAppSelector((state) =>
    flowId ? state.flowChat?.chats?.[String(flowId)]?.flowExecution || null : null
  );

  const historyHook = useFlowExecutionHistory({ flowId, nodes, flowExecution });

  const contextValue = useMemo(
    () => ({
      open,
      onOpenChange,
      onViewChange,
      activeView,
      // history hook surface — DockHeader uses fetchExecutionHistory + isExecutionHistoryLoading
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
              {activeView === 'history' ? (
                <ExecutionHistoryPanel />
              ) : (
                <ExecutionLogsPanel />
              )}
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
};

FlowExecutionDock.defaultProps = {
  nodes: [],
  view: 'logs',
  open: false,
  onOpenChange: undefined,
  onViewChange: undefined,
};
