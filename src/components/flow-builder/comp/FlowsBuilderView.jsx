import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import FlowBuilder from '@/components/flow-builder/comp/FlowBuilder';
import { Card } from '@/components/ui/card';
import { ResizableLayout } from '@/layouts/resize-layout';
import { useAppSelector } from '@/hooks/useRedux';
import { selectSelectedNode, selectBuilderSidebarTab, selectPanelDock } from '@/redux/slices/flowBuilderSlice';
import { useFlowBuilderContext } from '../useFlowBuilderContext';
import PanelDockSelector from './PanelDockSelector';
import StickToBottom from '@/components/stick-to-bottom';

/**
 * FlowsBuilderView — smart layout.
 *
 * Serializable state (selectedNode, builderSidebarTab) comes from Redux.
 * Callback-heavy state (flowContext, onSubmit…) comes from FlowBuilderContext.
 * The parent only passes truly page-unique props.
 */
export function FlowsBuilderView({
  flowBuilderKey,
  flowId,
  initialFlowData,
  isBuilderChatSidebarOpen,
  selectedAgent,
  isCreatePage,
  generatedFlowExecuteAgent,
  hasActivatedExecuteTab,
  onBuilderSidebarTabChange,
}) {
  const selectedNode = useAppSelector(selectSelectedNode);
  const builderSidebarTab = useAppSelector(selectBuilderSidebarTab);
  const panelDock = useAppSelector(selectPanelDock);

  const ctx = useFlowBuilderContext();
  const flowContext = ctx?.flowContext ?? null;
  const onCloseSidebar = ctx?.onCloseSidebar;
  const onGeneratedFlowExecute = ctx?.onGeneratedFlowExecute;
  const onOpenAIChat = ctx?.onOpenAIChat;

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
              onOpenAIChat={onOpenAIChat}
              onSubmit={ctx?.onSubmit}
              onExecute={ctx?.onExecute}
              onSelectedVersionChange={ctx?.onSelectedVersionChange}
              onHeaderConfigChange={ctx?.onHeaderConfigChange}
              onFlowContextChange={ctx?.onFlowContextChange}
            />
          </Card>
        </section>
      </ResizableLayout.LeftPanel>

      {isBuilderChatSidebarOpen && (
        <ResizableLayout.RightPanel isSelectedAgent={Boolean(selectedAgent)} className="">
          <StickToBottom data-testid="flow-chat-sidebar" className="flex h-[100cqh] flex-col">
            <AgentChatSidebar
              key={`${selectedAgent.id}:${selectedAgent.flowChatMode || 'default'}`}
              agent={selectedAgent}
              executeAgent={isCreatePage ? generatedFlowExecuteAgent : null}
              activeTab={builderSidebarTab}
              onActiveTabChange={onBuilderSidebarTabChange}
              enableExecuteTab={hasActivatedExecuteTab}
              onClose={onCloseSidebar}
              showExpandToggle={false}
              className="flex"
              selectedNode={selectedNode}
              currentExecutingNode={flowContext?.currentExecutingNode}
              handleUpdateNode={flowContext?.onUpdateNode}
              onGeneratedFlowExecute={onGeneratedFlowExecute}
              flowContext={flowContext}
            />
            <PanelDockSelector />
          </StickToBottom>
        </ResizableLayout.RightPanel>
      )}
    </ResizableLayout>
  );
}
