const SENSITIVE_KEY_PATTERN =
  /(password|token|secret|api[_-]?key|auth|credential|ssh_config|private[_-]?key)/i;

const FLOW_LIFECYCLE_EVENTS = new Set([
  'subscription_started',
  'flow_started',
  'flow_completed',
  'flow_failed',
  'flow_error',
]);

const NODE_LIFECYCLE_EVENTS = new Set([
  'node_started',
  'node_completed',
  'node_failed',
  'node_error',
  'node_skipped',
]);

const TOOL_EVENTS = new Set(['tool_call_start', 'tool_call_result']);
const APPROVAL_EVENTS = new Set(['approval_requested', 'input_required']);
const AGENT_EVENTS = new Set(['agent_input', 'agent_thinking']);

const titleCase = (value) =>
  String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());

const getEventPayload = (event) =>
  event?.event && typeof event.event === 'object' ? event.event : {};

export const resolveFlowStreamEventType = (event = {}) => {
  const payload = getEventPayload(event);
  return String(payload.event_type || payload.type || event.event_type || event.type || '').trim();
};

const resolveNodeType = (event = {}) => {
  const payload = getEventPayload(event);
  return String(payload.node_type || event.node_type || '').trim();
};

const resolveNodeName = (event = {}) => {
  const payload = getEventPayload(event);
  return String(payload.node_name || event.node_name || '').trim();
};

const resolveNodeId = (event = {}) => {
  const payload = getEventPayload(event);
  return String(payload.node_id || event.node_id || '').trim();
};

const getPriority = (event = {}) => {
  const payload = getEventPayload(event);
  return String(payload.priority || event.priority || 'low').trim();
};

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

const findMessageContent = (value) => {
  if (!value || typeof value !== 'object') return '';

  if (typeof value.message === 'string' && value.message.trim()) {
    return value.message.trim();
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const message = findMessageContent(item);
      if (message) return message;
    }
    return '';
  }

  for (const childValue of Object.values(value)) {
    const message = findMessageContent(childValue);
    if (message) return message;
  }

  return '';
};

const redactValue = (value, key = '') => {
  if (SENSITIVE_KEY_PATTERN.test(key)) {
    return '[redacted]';
  }

  if (Array.isArray(value)) {
    return value.slice(0, 8).map((item) => redactValue(item));
  }

  if (isObject(value)) {
    return Object.entries(value).reduce((acc, [childKey, childValue]) => {
      acc[childKey] = redactValue(childValue, childKey);
      return acc;
    }, {});
  }

  return value;
};

const stringifyContent = (value) => {
  if (value == null) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) return trimmed;

    try {
      const parsed = JSON.parse(trimmed);
      return `\`\`\`json\n${JSON.stringify(redactValue(parsed), null, 2)}\n\`\`\``;
    } catch {
      return trimmed;
    }
  }

  const message = findMessageContent(value);
  if (message) return message;

  try {
    return `\`\`\`json\n${JSON.stringify(redactValue(value), null, 2)}\n\`\`\``;
  } catch {
    return String(value);
  }
};

const getToolName = (value) => {
  if (!value || typeof value !== 'object') return '';
  return String(
    value.name || value.tool_name || value.toolName || value.arguments?.tool_name || ''
  ).trim();
};

const resolveToolName = (event = {}) => {
  const payload = getEventPayload(event);
  return (
    getToolName(payload.tool_call) ||
    getToolName(payload.node_output) ||
    getToolName(payload.node_input) ||
    getToolName(payload) ||
    'tool'
  );
};

const resolveStatus = (eventType, event = {}) => {
  const flowStatus = String(event?.status?.flow_status || '').toLowerCase();
  if (eventType.includes('failed') || eventType.includes('error') || flowStatus === 'failed') {
    return 'failed';
  }
  if (eventType.includes('completed') || flowStatus === 'completed') {
    return 'completed';
  }
  if (
    eventType === 'input_required' ||
    eventType === 'approval_requested' ||
    flowStatus === 'pending'
  ) {
    return 'pending';
  }
  if (eventType.includes('started') || eventType.includes('start') || flowStatus === 'running') {
    return 'running';
  }
  return 'info';
};

const isVisibleNotification = (event = {}) =>
  event?.type === 'notification' &&
  (event?.message?.show_in_conversation === true || event?.event?.show_in_conversation === true);

const getGroup = (eventType, event) => {
  if (isVisibleNotification(event)) return 'notification';
  if (FLOW_LIFECYCLE_EVENTS.has(eventType)) return 'flow';
  if (NODE_LIFECYCLE_EVENTS.has(eventType)) return 'node';
  if (TOOL_EVENTS.has(eventType)) return 'tool';
  if (APPROVAL_EVENTS.has(eventType)) return 'approval';
  if (AGENT_EVENTS.has(eventType) || /_(analyzing|calculated|status_update)$/.test(eventType)) {
    return 'agent';
  }
  if (
    /^(jira|rca|traffic|scale|build)_/.test(eventType) ||
    eventType === 'console_log_saved' ||
    eventType === 'investigation_complete'
  ) {
    return 'domain';
  }
  return 'other';
};

const hasPayloadProperty = (payload, key) => Object.prototype.hasOwnProperty.call(payload, key);

const resolvePayloadNodeOutput = (payload) => {
  if (hasPayloadProperty(payload, 'node_output')) {
    return { found: true, value: payload.node_output };
  }
  if (hasPayloadProperty(payload, 'output')) {
    return { found: true, value: payload.output };
  }
  return { found: false, value: undefined };
};

const resolveNodeErrorOutput = (payload) => {
  const errorValue = payload.node_error || payload.error || payload.message;
  if (errorValue === undefined) {
    return undefined;
  }

  return {
    error: errorValue,
    ...(payload.result !== undefined ? { result: payload.result } : {}),
  };
};

const resolveFlowErrorOutput = (payload, event) => ({
  error: payload.message || payload.error || event?.message?.content || 'Flow execution failed',
});

const resolveExecutionPayloads = ({ eventType, event }) => {
  const payload = getEventPayload(event);
  const executionPayloads = {};
  const nodeOutput = resolvePayloadNodeOutput(payload);

  if (hasPayloadProperty(payload, 'node_input')) {
    executionPayloads.nodeInput = payload.node_input;
  }
  if (nodeOutput.found) {
    executionPayloads.nodeOutput = nodeOutput.value;
  }

  if (eventType === 'node_failed' || eventType === 'node_error') {
    if (executionPayloads.nodeOutput === undefined) {
      const errorOutput = resolveNodeErrorOutput(payload);
      if (errorOutput !== undefined) {
        executionPayloads.nodeOutput = errorOutput;
      }
    }
  }

  if (eventType === 'flow_failed' || eventType === 'flow_error') {
    if (executionPayloads.nodeOutput === undefined) {
      executionPayloads.nodeOutput = resolveFlowErrorOutput(payload, event);
    }
  }

  return executionPayloads;
};

const resolveTitle = ({ eventType, event, nodeName, nodeId, nodeType }) => {
  const nodeLabel = nodeName || nodeId || 'node';
  const nodeTypeLabel = nodeType ? ` (${titleCase(nodeType)})` : '';
  const payload = getEventPayload(event);

  if (eventType === 'subscription_started') return 'Subscribed to flow updates';
  if (eventType === 'flow_started') return 'Flow started';
  if (eventType === 'flow_completed') return 'Flow completed';
  if (eventType === 'flow_failed') return 'Flow failed';
  if (eventType === 'flow_error') return 'Flow error';
  if (eventType === 'node_started') return `Started: ${nodeLabel}${nodeTypeLabel}`;
  if (eventType === 'node_completed') return `Completed: ${nodeLabel}${nodeTypeLabel}`;
  if (eventType === 'node_failed' || eventType === 'node_error') {
    return `Failed: ${nodeLabel}${nodeTypeLabel}`;
  }
  if (eventType === 'agent_input') return `Agent input: ${nodeLabel}${nodeTypeLabel}`;
  if (eventType === 'agent_thinking') return `Thinking: ${nodeLabel}${nodeTypeLabel}`;
  if (eventType === 'tool_call_start') return `Running tool: ${resolveToolName(event)}`;
  if (eventType === 'tool_call_result') return `Tool result: ${resolveToolName(event)}`;
  if (eventType === 'approval_requested' || eventType === 'input_required') {
    return `Awaiting input: ${nodeLabel}${nodeTypeLabel}`;
  }

  return payload.message || titleCase(eventType);
};

const resolveContent = ({ eventType, event }) => {
  const payload = getEventPayload(event);
  const message = event?.message;
  if (message?.show_in_conversation && typeof message?.content === 'string') {
    return message.content.trim();
  }

  if (eventType === 'tool_call_start') {
    return stringifyContent(payload.tool_call || payload.node_input || payload.arguments);
  }
  if (eventType === 'tool_call_result') {
    return stringifyContent(payload.result || payload.node_output || payload.tool_response);
  }
  if (eventType === 'node_completed') {
    return stringifyContent(payload.node_output || payload.output);
  }
  if (eventType === 'node_failed' || eventType === 'node_error') {
    return stringifyContent(
      payload.node_output ||
        payload.output ||
        payload.node_error ||
        payload.error ||
        payload.message
    );
  }
  if (eventType === 'flow_failed' || eventType === 'flow_error') {
    return stringifyContent(payload.message || payload.error || event?.message?.content);
  }
  if (eventType === 'node_started') {
    return stringifyContent(payload.node_input);
  }
  if (eventType === 'input_required' || eventType === 'approval_requested') {
    return stringifyContent(payload.input_request || message?.content || payload.node_input);
  }
  if (payload.message) {
    return stringifyContent(payload.message);
  }

  return '';
};

const shouldKeepEmptyEvent = (eventType, priority) =>
  FLOW_LIFECYCLE_EVENTS.has(eventType) ||
  NODE_LIFECYCLE_EVENTS.has(eventType) ||
  APPROVAL_EVENTS.has(eventType) ||
  priority === 'high' ||
  priority === 'medium';

export const normalizeFlowStreamDisplayEvent = (event = {}) => {
  if (!event || typeof event !== 'object') return null;

  const eventType = resolveFlowStreamEventType(event);
  if (!eventType || eventType === 'stream_complete' || eventType === 'create_conversation') {
    return null;
  }

  // Flow-level terminal events are reflected in the header + completion message, not as steps.
  if (eventType === 'flow_failed' || eventType === 'flow_error') {
    return null;
  }

  const nodeId = resolveNodeId(event);
  const nodeName = resolveNodeName(event);
  const nodeType = resolveNodeType(event);
  const priority = getPriority(event);
  const content = resolveContent({ eventType, event });
  const notification = isVisibleNotification(event);
  const executionPayloads = resolveExecutionPayloads({ eventType, event });

  if (!content && !shouldKeepEmptyEvent(eventType, priority) && !executionPayloads.nodeInput) {
    return null;
  }

  const timestamp = event.timestamp || new Date().toISOString();
  const id = String(
    event.event_id ||
      event.id ||
      `${event.execution_id || 'flow'}-${eventType}-${nodeId || timestamp}`
  );

  return {
    id,
    group: getGroup(eventType, event),
    eventType,
    title: resolveTitle({ eventType, event, nodeName, nodeId, nodeType }),
    content,
    status: resolveStatus(eventType, event),
    isNotification: notification,
    nodeId,
    nodeName,
    nodeType,
    priority,
    timestamp,
    progress: event.status?.progress || null,
    ...executionPayloads,
    raw: {
      type: event.type || '',
      flowId: event.flow_id || null,
      executionId: event.execution_id || null,
    },
  };
};
