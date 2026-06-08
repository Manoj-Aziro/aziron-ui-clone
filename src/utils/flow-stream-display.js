const FLOW_EVENT_LABELS = {
  flow_completed: 'Completed',
  input_required: 'Input required',
  node_completed: 'Completed',
  node_failed: 'Failed',
  node_progress: 'Progress',
  node_started: 'Started',
};

const humanizeToken = (value = '') =>
  String(value)
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());

const resolveFlowEventType = (payload) =>
  payload?.event?.event_type || payload?.event?.type || payload?.event_type || payload?.type || '';

const resolveFlowEventStatus = (payload, eventType) => {
  if (payload?.status?.flow_status) {
    return payload.status.flow_status;
  }
  if (eventType === 'flow_completed' || eventType === 'node_completed') {
    return 'completed';
  }
  if (eventType === 'node_failed') {
    return 'failed';
  }
  return payload?.event?.status || payload?.status || '';
};

const buildFlowEventTitle = ({ event, eventType }) => {
  const label = FLOW_EVENT_LABELS[eventType] || humanizeToken(eventType || 'Flow event');
  const nodeName = event?.node_name || event?.node_id || '';
  const nodeType = event?.node_type ? humanizeToken(event.node_type) : '';

  if (!nodeName) {
    return label;
  }

  return nodeType ? `${label}: ${nodeName} (${nodeType})` : `${label}: ${nodeName}`;
};

export const normalizeFlowStreamDisplayEvent = (payload) => {
  const event = payload?.event;
  const eventType = resolveFlowEventType(payload);

  if (!eventType) {
    return null;
  }

  return {
    id: payload?.event_id || `${eventType}-${payload?.timestamp || Date.now()}`,
    eventType,
    title: buildFlowEventTitle({ event, eventType }),
    nodeId: event?.node_id || null,
    nodeName: event?.node_name || null,
    nodeType: event?.node_type || null,
    status: resolveFlowEventStatus(payload, eventType),
    timestamp: payload?.timestamp || null,
    raw: payload,
  };
};
