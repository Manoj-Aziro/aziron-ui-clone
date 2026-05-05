import { useEffect, useState } from 'react';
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
}) {
  const { setHeaderRightContent, setBreadcrumbOverride } = useHeaderActions();
  const [versionMenuOpen, setVersionMenuOpen] = useState(false);
  const [executeMenuOpen, setExecuteMenuOpen] = useState(false);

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
        versionMenuOpen={versionMenuOpen}
        setVersionMenuOpen={setVersionMenuOpen}
        executeMenuOpen={executeMenuOpen}
        setExecuteMenuOpen={setExecuteMenuOpen}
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
    executeMenuOpen,
    flowHeaderConfig,
    isBuilderChatSidebarOpen,
    isBuilderView,
    onToggleBuilderSidebar,
    setBreadcrumbOverride,
    setHeaderRightContent,
    versionMenuOpen,
  ]);

  return {
    versionMenuOpen,
    setVersionMenuOpen,
    executeMenuOpen,
    setExecuteMenuOpen,
  };
}
