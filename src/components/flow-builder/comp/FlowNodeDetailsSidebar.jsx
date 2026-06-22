import { memo } from 'react';
import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';
import { NodeConfigPanel } from './NodeConfigPanel';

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
