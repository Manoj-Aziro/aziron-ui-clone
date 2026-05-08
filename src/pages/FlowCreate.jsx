import { useCallback } from 'react';

import { FlowsBuilderView } from '@/components/flow-builder/comp/FlowsBuilderView';
import { useFlowBuilderHeaderActions, useFlowCreatePage } from '@/components/flow-builder/hooks';

export default function FlowCreate() {
  const {
    flowBuilderKey,
    flowId,
    initialFlowData,
    selectedAgent,
    selectedNode,
    setSelectedNode,
    flowContext,
    setFlowContext,
    flowHeaderConfig,
    setFlowHeaderConfig,
    builderSidebarTab,
    setBuilderSidebarTab,
    hasActivatedExecuteTab,
    isBuilderChatSidebarOpen,
    generatedFlowExecuteAgent,
    clearAgentSelection,
    handleSubmit,
    handleFlowExecute,
    handleSelectedVersionChange,
    handleGeneratedFlowExecute,
    pageMode,
    setPageMode,
  } = useFlowCreatePage();

  const handleToggleBuilderSidebar = useCallback(() => {
    if (isBuilderChatSidebarOpen) {
      setSelectedNode(null);
      clearAgentSelection();
      return;
    }

    setSelectedNode(null);
    flowHeaderConfig?.onExecuteFlow?.();
  }, [clearAgentSelection, flowHeaderConfig, isBuilderChatSidebarOpen, setSelectedNode]);

  useFlowBuilderHeaderActions({
    isBuilderView: true,
    flowHeaderConfig,
    isBuilderChatSidebarOpen,
    onToggleBuilderSidebar: handleToggleBuilderSidebar,
    pageMode,
    onSetPageMode: setPageMode,
  });

  return (
    <FlowsBuilderView
      flowBuilderKey={flowBuilderKey}
      flowId={flowId}
      initialFlowData={initialFlowData}
      onSubmit={handleSubmit}
      onExecute={handleFlowExecute}
      onSelectedVersionChange={handleSelectedVersionChange}
      onHeaderConfigChange={setFlowHeaderConfig}
      onSelectedNodeChange={setSelectedNode}
      onFlowContextChange={setFlowContext}
      isBuilderChatSidebarOpen={isBuilderChatSidebarOpen}
      selectedAgent={selectedAgent}
      isCreatePage
      generatedFlowExecuteAgent={generatedFlowExecuteAgent}
      builderSidebarTab={builderSidebarTab}
      onBuilderSidebarTabChange={setBuilderSidebarTab}
      hasActivatedExecuteTab={hasActivatedExecuteTab}
      onCloseSidebar={clearAgentSelection}
      selectedNode={selectedNode}
      flowContext={flowContext}
      onGeneratedFlowExecute={handleGeneratedFlowExecute}
      pageMode={pageMode}
      onPageModeChange={setPageMode}
    />
  );
}
