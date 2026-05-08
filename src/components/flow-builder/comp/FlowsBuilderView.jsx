import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import FlowBuilder from '@/components/flow-builder/comp/FlowBuilder';
import { Card } from '@/components/ui/card';
import { ResizableLayout } from '@/layouts/resize-layout';
import PanelDockSelector from './PanelDockSelector';

export function FlowsBuilderView({
  flowBuilderKey,
  flowId,
  initialFlowData,
  onSubmit,
  onExecute,
  onSelectedVersionChange,
  onHeaderConfigChange,
  onSelectedNodeChange,
  onFlowContextChange,
  isBuilderChatSidebarOpen,
  selectedAgent,
  isCreatePage,
  generatedFlowExecuteAgent,
  builderSidebarTab,
  onBuilderSidebarTabChange,
  hasActivatedExecuteTab,
  onCloseSidebar,
  selectedNode,
  flowContext,
  onGeneratedFlowExecute,
  pageMode = 'view',
  onPageModeChange,
}) {
  return (
    <ResizableLayout>
      <ResizableLayout.LeftPanel>
        <section className="h-full">
          <Card className="h-full overflow-hidden border border-border rounded-none bg-card shadow-[0_22px_54px_-34px_rgba(15,23,42,0.35)] hover:bg-card hover:shadow-[0_22px_54px_-34px_rgba(15,23,42,0.35)]">
            <FlowBuilder
              key={flowBuilderKey}
              flowId={flowId}
              initialFlowData={initialFlowData}
              onSubmit={onSubmit}
              onExecute={onExecute}
              onSelectedVersionChange={onSelectedVersionChange}
              onHeaderConfigChange={onHeaderConfigChange}
              setSelectedNode={onSelectedNodeChange}
              onFlowContextChange={onFlowContextChange}
              pageMode={pageMode}
              onPageModeChange={onPageModeChange}
            />
          </Card>
        </section>
      </ResizableLayout.LeftPanel>

      {isBuilderChatSidebarOpen && (
        <ResizableLayout.RightPanel
          isSelectedAgent={Boolean(selectedAgent)}
          className="flex h-full flex-col"
        >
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
            onSelectedNodeChange={onSelectedNodeChange}
          />
          <PanelDockSelector />
        </ResizableLayout.RightPanel>
      )}
    </ResizableLayout>
  );
}
