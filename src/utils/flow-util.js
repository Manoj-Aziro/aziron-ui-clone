import { joinBackendUrl } from '@/lib/backendUrl';

const FLOW_GENERATION_ENDPOINT = '/api/v1/flows/generate-flow-dynamic';

const FLOW_GENERATION_ERROR_MESSAGES = {
  PROMPT_INJECTION_DETECTED: 'Your prompt was flagged as unsafe. Please rephrase it and try again.',
  FLOW_CREATION_ESCALATED:
    'Flow creation could not be completed after multiple internal attempts. Please retry.',
  FLOW_GENERATION_FAILED:
    'The workflow draft could not be generated successfully. Please retry or adjust the prompt.',
};

const isActiveFlowNodeEvent = (eventType) =>
  ['node_started', 'input_required', 'execution_resumed'].includes(String(eventType || '').trim());

export const resolveFlowEventType = (payload) =>
  payload?.event?.event_type || payload?.event?.type || payload?.event_type || payload?.type || '';

/**
 * Determines whether an execution conversation message should be rendered as a user prompt.
 * Supports both snake_case and camelCase payload shapes used across stream and REST responses.
 *
 * @param {Record<string, any> | null | undefined} entry - Execution conversation entry/message.
 * @returns {boolean} True when the message represents a user prompt.
 */
export const isExecutionConversationUserPrompt = (entry) => {
  const metadata = entry?.metadata && typeof entry.metadata === 'object' ? entry.metadata : {};
  const eventType = String(entry?.event_type || entry?.eventType || '')
    .trim()
    .toLowerCase();
  const metadataRole = String(metadata.role || '')
    .trim()
    .toLowerCase();
  const messageType = String(metadata.message_type || metadata.messageType || '')
    .trim()
    .toLowerCase();

  return (
    eventType === 'user_prompt' ||
    metadataRole === 'user' ||
    messageType === 'user_prompt' ||
    metadata.is_user_prompt === true
  );
};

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

export const buildFlowExecuteStreamUrl = (flowId, flowVersion) => {
  const versionValue =
    flowVersion === null || flowVersion === undefined ? '' : String(flowVersion).trim();
  const query = versionValue ? `?version=${encodeURIComponent(versionValue)}` : '';
  return joinBackendUrl(`/api/v1/flows/${flowId}/execute/stream${query}`);
};

export const buildGenerateFlowDynamicUrl = () => joinBackendUrl(FLOW_GENERATION_ENDPOINT);

export const resolveFlowEventType = (event = {}) => {
  const payload = event?.event && typeof event.event === 'object' ? event.event : {};
  return String(payload.event_type || payload.type || event.event_type || event.type || '').trim();
};

export const buildAwaitingApprovalState = ({
  parsedEvent,
  executionId,
  fallbackNodeId = '',
  inputRequest = null,
}) => ({
  executionId,
  nodeId: parsedEvent?.node_id || fallbackNodeId,
  nodeType: parsedEvent?.node_type || '',
  nodeName: parsedEvent?.node_name || '',
  inputRequest: inputRequest
    ? {
        prompt: inputRequest.prompt,
        input_type: inputRequest.input_type,
        custom_fields: inputRequest.custom_fields,
        default_value: inputRequest.default_value,
        options: inputRequest.options,
      }
    : null,
  capturedAt: Date.now(),
});

export const getFlowGenerationErrorDetails = (event) => {
  const errorCode = event?.event?.error?.code || event?.message?.metadata?.error_code || null;
  const eventType = event?.event?.type || event?.event_type || event?.type || '';
  const failedStatus = event?.status?.flow_status === 'failed';

  if (eventType !== 'error' && !failedStatus && !errorCode) {
    return null;
  }

  return {
    code: errorCode,
    retryable: event?.event?.error?.retryable === true,
    message:
      FLOW_GENERATION_ERROR_MESSAGES[errorCode] ||
      event?.message?.content ||
      event?.event?.error?.message ||
      'Flow generation failed. Please try again.',
  };
};
