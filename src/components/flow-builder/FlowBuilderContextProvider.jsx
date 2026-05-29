/**
 * FlowBuilderContextProvider
 *
 * Wrap every flow page root (<FlowEdit />, <FlowCreate />) with this provider
 * to supply callback-heavy state that cannot live in Redux (functions are not
 * serializable).  Every component inside can call useFlowBuilderContext()
 * instead of receiving these as drilled props.
 *
 * Serializable UI state (selectedNode, pageMode, builderSidebarTab, …)
 * lives in flowBuilderSlice — use useAppSelector for those.
 */
import { useMemo } from 'react';
import { FlowBuilderContext } from './FlowBuilderContext';

/**
 * @param {object}   flowContext              - { flow, currentExecutingNode, onUpdateNode, selectedNode, isFlowHydrationLoading }
 * @param {function} onGeneratedFlowExecute   - fires when user triggers execution of an AI-generated flow
 * @param {function} onCloseSidebar           - closes the right chat panel
 * @param {function} onSubmit                 - FlowBuilder save/submit callback
 * @param {function} onExecute                - FlowBuilder execute callback
 * @param {function} onSelectedVersionChange  - user picked a different version
 * @param {function} onHeaderConfigChange     - FlowBuilder publishes its header config
 * @param {function} onFlowContextChange      - FlowBuilder reports flow/executing-node updates
 * @param {function} onOpenAIChat             - Opens the AI chat sidebar (create page only)
 * @param {object}   generatedFlowExecuteAgent - Agent used to execute an AI-generated flow (create page only)
 * @param {boolean}  hasActivatedExecuteTab    - Whether the execute tab has been activated (create page only)
 */
export function FlowBuilderContextProvider({
  flowContext,
  onGeneratedFlowExecute,
  onCloseSidebar,
  onSubmit,
  onExecute,
  onSelectedVersionChange,
  onHeaderConfigChange,
  onFlowContextChange,
  onOpenAIChat,
  generatedFlowExecuteAgent = null,
  hasActivatedExecuteTab = false,
  children,
}) {
  const value = useMemo(
    () => ({
      flowContext,
      onGeneratedFlowExecute,
      onCloseSidebar,
      onSubmit,
      onExecute,
      onSelectedVersionChange,
      onHeaderConfigChange,
      onFlowContextChange,
      onOpenAIChat,
      generatedFlowExecuteAgent,
      hasActivatedExecuteTab,
    }),
    [
      flowContext,
      onGeneratedFlowExecute,
      onCloseSidebar,
      onSubmit,
      onExecute,
      onSelectedVersionChange,
      onHeaderConfigChange,
      onFlowContextChange,
      onOpenAIChat,
      generatedFlowExecuteAgent,
      hasActivatedExecuteTab,
    ]
  );

  return <FlowBuilderContext.Provider value={value}>{children}</FlowBuilderContext.Provider>;
}
