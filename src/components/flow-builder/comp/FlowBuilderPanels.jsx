import { memo } from 'react';
import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';
import { NodeConfigPanel } from './NodeConfigPanel';

const shouldRenderInput = (input = {}) =>
  (input.value !== null && input.value !== undefined && input.value !== '') ||
  input.source === 'node' ||
  input.required;

const formatNodeValue = (value) =>
  value !== null && value !== undefined ? JSON.stringify(value) : 'null';

export const FlowExecutionSidebar = memo(function FlowExecutionSidebar({
  isOpen,
  sidebarRef,
  executedNodes,
  currentExecutingNode,
  isDebugMode,
}) {
  if (!isOpen) {
    return null;
  }

  const showCurrentExecutingNode =
    currentExecutingNode &&
    (!executedNodes.length ||
      executedNodes[executedNodes.length - 1].id !== currentExecutingNode.id);

  return (
    <aside
      className="flow-builder__sidebar"
      style={{
        left: 0,
        borderRight: '1px solid var(--flow-border-color)',
        overflowY: 'auto',
        maxHeight: '100vh',
      }}
      ref={sidebarRef}
    >
      <div className="space-y-4 p-4">
        <div className="space-y-1">
          <p className="flow-builder__sidebar-label">
            {isDebugMode ? 'Debug Trace' : 'Execution Trace'}
          </p>
          <h2 className="flow-builder__sidebar-title">Run activity</h2>
        </div>

        {executedNodes.map((node, idx) => (
          <div key={node.id} className="flow-builder__sidebar-response">
            <label className="flow-builder__sidebar-label">
              {isDebugMode ? `Debugged Node ${idx + 1}` : `Executed Node ${idx + 1}`}
            </label>
            <p className="mt-2 text-base font-semibold text-foreground">
              {node.data?.label || 'Untitled'}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{node.data?.description || ''}</p>
            <p className="mt-2 text-xs font-medium text-muted-foreground">
              Status: {node.data?.status || 'Completed'}
            </p>

            {node.data?.inputs && Object.keys(node.data.inputs).length > 0 && (
              <div className="mt-3 rounded-xl border border-border/70 bg-muted/35 p-3 text-xs">
                <p className="font-medium mb-1">Inputs:</p>
                {Object.entries(node.data.inputs)
                  .filter(([, input]) => shouldRenderInput(input))
                  .map(([key, input]) => (
                    <div key={key} className="ml-2 mb-1">
                      <span className="text-muted-foreground">{key}:</span>{' '}
                      <span className="font-mono">{formatNodeValue(input.value)}</span>
                      {input.source === 'node' && input.sourceNode && (
                        <span className="text-muted-foreground text-[10px] ml-1">
                          (from {input.sourceNode})
                        </span>
                      )}
                    </div>
                  ))}
              </div>
            )}

            {node.data?.config?.formula && (
              <div className="mt-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs">
                <p className="font-medium mb-1">Formula:</p>
                <p className="font-mono text-[10px] break-all">{node.data.config.formula}</p>
              </div>
            )}

            {node.data?.outputs && Object.keys(node.data.outputs).length > 0 && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
                <p className="font-medium mb-1">Outputs:</p>
                {Object.entries(node.data.outputs).map(([key, output]) => (
                  <div key={key} className="ml-2 mb-1">
                    <span className="text-muted-foreground">{key}:</span>{' '}
                    <span className="font-mono font-semibold text-emerald-700">
                      {formatNodeValue(output.value)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {showCurrentExecutingNode && (
          <div className="flow-builder__sidebar-response">
            <label className="flow-builder__sidebar-label">
              {isDebugMode ? 'Debugging Node' : 'Currently Executing'}
            </label>
            <p className="mt-2 text-base font-semibold text-foreground">
              {currentExecutingNode.data?.label || 'Untitled'}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {currentExecutingNode.data?.description || ''}
            </p>
            <p className="mt-2 text-xs font-medium text-muted-foreground">
              Status: {currentExecutingNode.data?.status || 'Executing'}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
});

FlowExecutionSidebar.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  sidebarRef: PropTypes.shape({ current: PropTypes.any }),
  executedNodes: PropTypes.array.isRequired,
  currentExecutingNode: PropTypes.object,
  isDebugMode: PropTypes.bool.isRequired,
};

FlowExecutionSidebar.defaultProps = {
  sidebarRef: undefined,
  currentExecutingNode: null,
};

export const FlowNodeDetailsSidebar = memo(function FlowNodeDetailsSidebar({
  selectedNode,
  currentExecutingNode,
  onUpdateNode,
  onClose,
}) {
  if (!selectedNode && !currentExecutingNode) {
    return null;
  }
  return (
    <aside
      className={cn(
        'flow-builder__sidebar relative',
        !selectedNode && 'flow-builder__sidebar--collapsed'
      )}
      style={{ right: 0, overflow: 'hidden', maxHeight: '100%' }}
    >
      {selectedNode ? (
        <>
          <NodeConfigPanel node={selectedNode} onUpdateNode={onUpdateNode} onClose={onClose} />
        </>
      ) : (
        <div className="p-4">
          <p className="flow-builder__sidebar-label">Execution in progress</p>
          <h2 className="flow-builder__sidebar-title">Node execution details</h2>
        </div>
      )}
    </aside>
  );
});

FlowNodeDetailsSidebar.propTypes = {
  selectedNode: PropTypes.object,
  currentExecutingNode: PropTypes.object,
  onUpdateNode: PropTypes.func.isRequired,
  onClose: PropTypes.func,
};

FlowNodeDetailsSidebar.defaultProps = {
  selectedNode: null,
  currentExecutingNode: null,
  onClose: null,
};
