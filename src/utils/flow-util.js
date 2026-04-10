const isActiveFlowNodeEvent = (eventType) =>
  ['node_started', 'input_required', 'execution_resumed'].includes(String(eventType || '').trim());

export const resolveCurrentFlowNode = ({ status, eventType, nodeId, existingCurrentNode }) => {
  const currentNodeFromStatus = status?.current_node || status?.currentNode || '';
  if (currentNodeFromStatus) {
    return currentNodeFromStatus;
  }

  if (nodeId && isActiveFlowNodeEvent(eventType)) {
    return nodeId;
  }

  return existingCurrentNode || '';
};

export const mapFlowNodeStatusFromEventType = (eventType, existingStatus) => {
  switch (eventType) {
    case 'node_started':
      return 'Executing';
    case 'node_completed':
      return 'Completed';
    case 'node_failed':
    case 'node_error':
      return 'Failed';
    default:
      return existingStatus || 'Idle';
  }
};
