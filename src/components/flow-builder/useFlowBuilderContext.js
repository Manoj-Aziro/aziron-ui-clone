/**
 * useFlowBuilderContext
 *
 * Read the callback context set by the nearest FlowBuilderContextProvider.
 * Returns null when used outside a flow page — guard with `if (!ctx)` where needed.
 *
 * Serializable UI state (selectedNode, pageMode, builderSidebarTab …)
 * lives in flowBuilderSlice — use useAppSelector for those.
 */
import { useContext } from 'react';
import { FlowBuilderContext } from './FlowBuilderContext';

export function useFlowBuilderContext() {
  return useContext(FlowBuilderContext);
}
