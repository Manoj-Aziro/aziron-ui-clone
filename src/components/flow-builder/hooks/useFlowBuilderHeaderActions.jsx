import { useEffect } from 'react';
import { useHeaderActions } from '@/components/app-layout';
import {
  FlowBuilderBreadcrumbNode,
  FlowBuilderHeaderActions,
} from '@/components/flow-builder/comp/FlowBuilderHeaderActions';

export function useFlowBuilderHeaderActions({
  isBuilderView,
  flowHeaderConfig,
  isBuilderChatSidebarOpen,
  onToggleBuilderSidebar,
  pageMode = 'view',
  onSetPageMode,
}) {
  const { setHeaderRightContent, setBreadcrumbOverride } = useHeaderActions();

  useEffect(() => {
    if (!isBuilderView || !flowHeaderConfig) {
      setHeaderRightContent(null);
      setBreadcrumbOverride(null);
      return;
    }

    setHeaderRightContent(
      <FlowBuilderHeaderActions
        flowHeaderConfig={flowHeaderConfig}
        isBuilderChatSidebarOpen={isBuilderChatSidebarOpen}
        onToggleBuilderSidebar={onToggleBuilderSidebar}
        pageMode={pageMode}
        onSetPageMode={onSetPageMode}
      />
    );

    setBreadcrumbOverride({
      node: <FlowBuilderBreadcrumbNode flowHeaderConfig={flowHeaderConfig} />,
    });

    return () => {
      setHeaderRightContent(null);
      setBreadcrumbOverride(null);
    };
  }, [
    flowHeaderConfig,
    isBuilderChatSidebarOpen,
    isBuilderView,
    onToggleBuilderSidebar,
    setBreadcrumbOverride,
    setHeaderRightContent,
    pageMode,
    onSetPageMode,
  ]);

  return {};
}
