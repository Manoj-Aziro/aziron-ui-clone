import { createContext, useContext } from 'react';

export const AgentSidebarContext = createContext(null);

export function useAgentSidebar() {
  const context = useContext(AgentSidebarContext);

  if (context === null) {
    if (import.meta.env?.DEV) {
      console.warn('useAgentSidebar called without AppLayout provider context.');
    }

    return {
      selectedAgent: null,
      isAgentSidebarOpen: false,
      selectAgent: () => {},
      clearAgentSelection: () => {},
      openCreateAgentDialog: () => {},
      rightSidebarContainerRef: { current: null },
      leftSidebarOpen: true,
      setLeftSidebarOpen: () => {},
    };
  }

  return context;
}
