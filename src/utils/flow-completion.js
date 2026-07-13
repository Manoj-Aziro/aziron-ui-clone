export const FLOW_COMPLETION_MESSAGES = {
  completed: 'Flow execution completed',
  failed: 'Flow failed',
  cancelled: 'Flow execution cancelled',
  withoutNotifications: 'Flow execution completed without notifications',
  withErrors: 'Flow execution completed with errors',
};

const normalizeFlowStatus = (value) =>
  String(value || '')
    .trim()
    .toLowerCase();

export const resolveFlowCompletionContent = ({
  flowStatus,
  hasReceivedData = true,
  errorMessage = '',
} = {}) => {
  const status = normalizeFlowStatus(flowStatus);

  if (status === 'failed') {
    return {
      content: FLOW_COMPLETION_MESSAGES.failed,
      flowStatus: 'failed',
    };
  }

  if (status === 'error') {
    return {
      content: FLOW_COMPLETION_MESSAGES.withErrors,
      flowStatus: 'error',
    };
  }

  if (status === 'cancelled') {
    return {
      content: FLOW_COMPLETION_MESSAGES.cancelled,
      flowStatus: 'cancelled',
    };
  }

  if (status === 'completed') {
    return {
      content: FLOW_COMPLETION_MESSAGES.completed,
      flowStatus: 'completed',
    };
  }

  if (!hasReceivedData) {
    return {
      content: FLOW_COMPLETION_MESSAGES.withoutNotifications,
      flowStatus: 'completed',
    };
  }

  return {
    content: FLOW_COMPLETION_MESSAGES.completed,
    flowStatus: 'completed',
  };
};

export const buildFlowCompletionResponse = ({
  flowStatus,
  hasReceivedData = true,
  errorMessage = '',
  data = null,
} = {}) => {
  const { content, flowStatus: resolvedStatus } = resolveFlowCompletionContent({
    flowStatus,
    hasReceivedData,
    errorMessage,
  });

  return {
    content,
    model: 'flow',
    metadata: {
      flowStatus: resolvedStatus,
      ...(errorMessage ? { flowError: errorMessage } : {}),
    },
    ...(data ? { data } : {}),
  };
};

const stripStatusPrefix = (value) =>
  String(value || '')
    .replace(/^(?:[✅❌]|⚠️)\s*/u, '')
    .trim();

export const extractFlowEventState = (parsed = {}, flowEventType = '') => {
  const next = {};
  const status = normalizeFlowStatus(parsed?.status?.flow_status);

  if (status) {
    next.flowStatus = status;
  }

  if (flowEventType === 'flow_failed' || flowEventType === 'flow_error' || status === 'failed') {
    next.flowStatus = 'failed';
    const errorMessage =
      parsed?.event?.error ||
      parsed?.event?.message ||
      parsed?.event?.node_error ||
      parsed?.message?.content;
    if (errorMessage) {
      next.errorMessage = String(errorMessage);
    }
  }

  if (flowEventType === 'node_failed' || flowEventType === 'node_error') {
    const nodeError = parsed?.event?.node_error || parsed?.event?.error;
    if (nodeError) {
      next.errorMessage = String(nodeError);
    }
  }

  return next;
};

export const parseFlowStatusMessage = (message, content) => {
  if (message?.model !== 'flow') {
    return null;
  }

  const metadataStatus = normalizeFlowStatus(message?.metadata?.flowStatus);
  const stripped = stripStatusPrefix(content);
  const lower = stripped.toLowerCase();

  if (metadataStatus === 'failed') {
    return {
      status: 'failed',
      text: FLOW_COMPLETION_MESSAGES.failed,
    };
  }

  if (metadataStatus === 'cancelled') {
    return {
      status: 'cancelled',
      text: stripped || FLOW_COMPLETION_MESSAGES.cancelled,
    };
  }

  if (metadataStatus === 'error') {
    return {
      status: 'error',
      text: stripped || FLOW_COMPLETION_MESSAGES.withErrors,
    };
  }

  if (metadataStatus === 'completed') {
    return {
      status: 'completed',
      text: stripped || FLOW_COMPLETION_MESSAGES.completed,
    };
  }

  if (lower.includes('failed') && !lower.includes('without')) {
    return { status: 'failed', text: FLOW_COMPLETION_MESSAGES.failed };
  }

  if (lower.includes('cancelled')) {
    return { status: 'cancelled', text: stripped };
  }

  if (lower.includes('with errors') || lower.includes('without notifications')) {
    return {
      status: lower.includes('with errors') ? 'error' : 'completed',
      text: stripped,
    };
  }

  if (
    lower === FLOW_COMPLETION_MESSAGES.completed.toLowerCase() ||
    lower.includes('execution completed')
  ) {
    return { status: 'completed', text: stripped };
  }

  return null;
};
