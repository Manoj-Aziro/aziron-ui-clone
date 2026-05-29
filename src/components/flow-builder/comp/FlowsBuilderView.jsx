import { useCallback } from 'react';
import { useDispatch } from 'react-redux';

import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import FlowBuilder from '@/components/flow-builder/comp/FlowBuilder';
import { Card } from '@/components/ui/card';
import { ResizableLayout } from '@/layouts/resize-layout';
import { useAppSelector } from '@/hooks/useRedux';
import {
  selectBuilderSidebarTab,
  selectPanelDock,
  setBuilderSidebarTab,
} from '@/redux/slices/flowBuilderSlice';
import { useFlowBuilderContext } from '../useFlowBuilderContext';
import { useAgentSidebar } from '@/components/app-layout';
import StickToBottom from '@/components/stick-to-bottom';
import { useFlowBuilderHeaderActions } from '@/components/flow-builder/hooks';

/**
 * FlowsBuilderView — zero-prop smart layout.
 *
 * All state and page identity are read from FlowBuilderContext
 * (provided by FlowEditProvider or FlowCreateProvider).
 * No props needed — everything flows through context.
 */
export function FlowsBuilderView() {
  const dispatch = useDispatch();

  const builderSidebarTab = useAppSelector(selectBuilderSidebarTab);
  const panelDock = useAppSelector(selectPanelDock);

  const { selectedAgent, isAgentSidebarOpen } = useAgentSidebar();

  const ctx = useFlowBuilderContext();
  const flowBuilderKey = ctx?.flowBuilderKey;
  const flowId = ctx?.flowId ?? null;
  const initialFlowData = ctx?.initialFlowData ?? null;
  const isCreatePage = ctx?.isCreatePage ?? false;
  const onCloseSidebar = ctx?.onCloseSidebar;
  const flowHeaderConfig = ctx?.flowHeaderConfig ?? null;
  const generatedFlowExecuteAgent = ctx?.generatedFlowExecuteAgent ?? null;
  const hasActivatedExecuteTab = ctx?.hasActivatedExecuteTab ?? false;

  // Compute isBuilderChatSidebarOpen locally — logic differs between create and edit.
  const isBuilderChatSidebarOpen = isCreatePage
    ? Boolean(
        isAgentSidebarOpen &&
          selectedAgent &&
          (selectedAgent.flowChatMode === 'create' ||
            (selectedAgent?.isFlow &&
              selectedAgent?.flowChatMode === 'execute' &&
              flowId &&
              String(selectedAgent.id) === String(flowId)))
      )
    : Boolean(
        flowId &&
          isAgentSidebarOpen &&
          selectedAgent &&
          selectedAgent.isFlow &&
          selectedAgent.flowChatMode !== 'create' &&
          String(selectedAgent.id) === String(flowId)
      );

  const handleToggleBuilderSidebar = useCallback(() => {
    if (isBuilderChatSidebarOpen) {
      onCloseSidebar?.();
      return;
    }
    flowHeaderConfig?.onExecuteFlow?.();
  }, [isBuilderChatSidebarOpen, onCloseSidebar, flowHeaderConfig]);

  useFlowBuilderHeaderActions({
    isBuilderView: true,
    flowHeaderConfig,
    isBuilderChatSidebarOpen,
    onToggleBuilderSidebar: handleToggleBuilderSidebar,
  });

  const handleBuilderSidebarTabChange = (tab) => {
    dispatch(setBuilderSidebarTab(tab));
  };

  return (
    <ResizableLayout panelDock={panelDock}>
      <ResizableLayout.LeftPanel>
        <section className="h-full">
          <Card className="h-full overflow-hidden border border-border rounded-none bg-card shadow-[0_22px_54px_-34px_rgba(15,23,42,0.35)] hover:bg-card hover:shadow-[0_22px_54px_-34px_rgba(15,23,42,0.35)]">
            <FlowBuilder
              key={flowBuilderKey}
              flowId={flowId}
              initialFlowData={initialFlowData}
              isCreatePage={isCreatePage}
            />
          </Card>
        </section>
      </ResizableLayout.LeftPanel>

      {isBuilderChatSidebarOpen && selectedAgent && (
        <ResizableLayout.RightPanel isSelectedAgent className="">
          <StickToBottom data-testid="flow-chat-sidebar" className="flex h-[100%] flex-col">
            <AgentChatSidebar
              key={`${selectedAgent.id}:${selectedAgent.flowChatMode || 'default'}`}
              agent={selectedAgent}
              executeAgent={isCreatePage ? generatedFlowExecuteAgent : null}
              activeTab={builderSidebarTab}
              onActiveTabChange={handleBuilderSidebarTabChange}
              enableExecuteTab={hasActivatedExecuteTab}
              onClose={onCloseSidebar}
              showExpandToggle={false}
              className="flex"
            />
          </StickToBottom>
        </ResizableLayout.RightPanel>
      )}
    </ResizableLayout>
  );
}
