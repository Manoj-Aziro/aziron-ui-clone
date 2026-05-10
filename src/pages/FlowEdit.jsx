import { useCallback } from 'react';

import { FlowsBuilderView } from '@/components/flow-builder/comp/FlowsBuilderView';
import { FlowBuilderContextProvider } from '@/components/flow-builder/FlowBuilderContextProvider';
import { useFlowBuilderHeaderActions, useFlowEditPage } from '@/components/flow-builder/hooks';

export default function FlowEdit() {
  const {
    flowBuilderKey,
    flowId,
    initialFlowData,
    selectedAgent,
    flowContext,
    setFlowContext,
    flowHeaderConfig,
    setFlowHeaderConfig,
    isBuilderChatSidebarOpen,
    clearAgentSelection,
    handleSubmit,
    handleFlowExecute,
    handleSelectedVersionChange,
    onBuilderSidebarTabChange,
  } = useFlowEditPage();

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
      onGeneratedFlowExecute={undefined}
    >
      <FlowsBuilderView
        flowBuilderKey={flowBuilderKey}
        flowId={flowId}
        initialFlowData={initialFlowData}
        isBuilderChatSidebarOpen={isBuilderChatSidebarOpen}
        selectedAgent={selectedAgent}
        isCreatePage={false}
        generatedFlowExecuteAgent={null}
        hasActivatedExecuteTab={false}
        onBuilderSidebarTabChange={onBuilderSidebarTabChange}
      />
    </FlowBuilderContextProvider>
  );
}
