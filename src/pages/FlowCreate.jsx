import { useCallback } from 'react';

import { FlowsBuilderView } from '@/components/flow-builder/comp/FlowsBuilderView';
import { FlowBuilderContextProvider } from '@/components/flow-builder/FlowBuilderContextProvider';
import { useFlowBuilderHeaderActions, useFlowCreatePage } from '@/components/flow-builder/hooks';

export default function FlowCreate() {
  const {
    flowBuilderKey,
    flowId,
    initialFlowData,
    isBuilderChatSidebarOpen,
    flowContext,
    setFlowContext,
    flowHeaderConfig,
    setFlowHeaderConfig,
    hasActivatedExecuteTab,
    generatedFlowExecuteAgent,
    clearAgentSelection,
    handleSubmit,
    handleFlowExecute,
    handleSelectedVersionChange,
    handleGeneratedFlowExecute,
    openAIChat,
  } = useFlowCreatePage();

  const handleToggleBuilderSidebar = useCallback(() => {
    if (isBuilderChatSidebarOpen) {
      clearAgentSelection();
      return;
    }

    flowHeaderConfig?.onExecuteFlow?.();
  }, [clearAgentSelection, flowHeaderConfig, isBuilderChatSidebarOpen]);

  useFlowBuilderHeaderActions({
    isBuilderView: true,
    flowHeaderConfig,
    isBuilderChatSidebarOpen,
    onToggleBuilderSidebar: handleToggleBuilderSidebar,
  });

  return (
    <FlowBuilderContextProvider
      flowContext={flowContext}
      onFlowContextChange={setFlowContext}
      onSubmit={handleSubmit}
      onExecute={handleFlowExecute}
      onSelectedVersionChange={handleSelectedVersionChange}
      onHeaderConfigChange={setFlowHeaderConfig}
      onCloseSidebar={clearAgentSelection}
      onGeneratedFlowExecute={handleGeneratedFlowExecute}
      onOpenAIChat={openAIChat}
      generatedFlowExecuteAgent={generatedFlowExecuteAgent}
      hasActivatedExecuteTab={hasActivatedExecuteTab}
    >
      <FlowsBuilderView
        flowBuilderKey={flowBuilderKey}
        flowId={flowId}
        initialFlowData={initialFlowData}
        isCreatePage
      />
    </FlowBuilderContextProvider>
  );
}
