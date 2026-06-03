import { createContext, useContext } from 'react';

export const FlowExecutionDockContext = createContext(null);

export function useFlowExecutionDock() {
  const ctx = useContext(FlowExecutionDockContext);
  if (!ctx) throw new Error('useFlowExecutionDock must be used within FlowExecutionDock');
  return ctx;
}
