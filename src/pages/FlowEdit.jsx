import { useCallback } from 'react';

import { FlowsBuilderView } from '@/components/flow-builder/comp/FlowsBuilderView';
import { useFlowBuilderHeaderActions, useFlowEditPage } from '@/components/flow-builder/hooks';

export default function FlowEdit() {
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
    isBuilderChatSidebarOpen,
    clearAgentSelection,
    handleSubmit,
    handleFlowExecute,
    handleSelectedVersionChange,
    pageMode,
    setPageMode,
    builderSidebarTab,
    setBuilderSidebarTab,
  } = useFlowEditPage();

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
      isCreatePage={false}
      generatedFlowExecuteAgent={null}
      builderSidebarTab={builderSidebarTab}
      onBuilderSidebarTabChange={setBuilderSidebarTab}
      hasActivatedExecuteTab={false}
      onCloseSidebar={clearAgentSelection}
      selectedNode={selectedNode}
      flowContext={flowContext}
      onGeneratedFlowExecute={undefined}
      pageMode={pageMode}
      onPageModeChange={setPageMode}
    />
  );
}
