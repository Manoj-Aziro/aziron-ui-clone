const TERMINAL_FLOW_STATUSES = new Set(['completed', 'failed', 'cancelled', 'canceled']);
const ACTIVE_FLOW_STATUSES = new Set(['running', 'pending', 'active']);

export const normalizeDashboardFlowStatus = (status) => {
  const normalized = String(status || '')
    .trim()
    .toLowerCase();
  if (normalized === 'active') {
    return 'running';
  }
  return normalized;
};

export const isTerminalDashboardFlowStatus = (status) => {
  return TERMINAL_FLOW_STATUSES.has(normalizeDashboardFlowStatus(status));
};

export const isActiveDashboardFlowStatus = (status) => {
  return ACTIVE_FLOW_STATUSES.has(normalizeDashboardFlowStatus(status));
};

const parseExecutionIdFromText = (value) => {
  const text = String(value || '');
  const match = text.match(/Execution ID:\s*([0-9a-f-]{8,})/i);
  return match?.[1] ? String(match[1]).trim() : null;
};

const parseFlowStatusFromText = (value) => {
  const text = String(value || '');
  const match = text.match(/Status:\s*([a-z_]+)/i);
  return match?.[1] ? normalizeDashboardFlowStatus(match[1]) : null;
};

export const parseFlowStatusFromToolResult = parseFlowStatusFromText;

export const isNonStoppableExecutionError = (error) => {
  const httpStatus = error?.response?.status;
  const message = String(
    error?.response?.data?.message ||
      error?.response?.data?.error ||
      error?.message ||
      ''
  )
    .trim()
    .toLowerCase();

  if (!message && ![400, 409, 422].includes(httpStatus)) {
    return false;
  }

  return (
    [400, 409, 422].includes(httpStatus) &&
    (message.includes('not running') ||
      message.includes('already') ||
      message.includes('completed') ||
      message.includes('failed') ||
      message.includes('cancelled') ||
      message.includes('canceled') ||
      message.includes('terminal') ||
      message.includes('cannot stop') ||
      message.includes('no longer'))
  );
};

export const resolveDashboardFlowExecutionFromChunk = (chunk) => {
  const flowEvent = chunk?.flowEvent && typeof chunk.flowEvent === 'object' ? chunk.flowEvent : {};
  const rawMetadata =
    chunk?.raw?.metadata && typeof chunk.raw.metadata === 'object' ? chunk.raw.metadata : {};
  const nestedFlowEvent =
    rawMetadata?.flow_event && typeof rawMetadata.flow_event === 'object'
      ? rawMetadata.flow_event
      : {};

  const executionId =
    String(
      flowEvent.execution_id ||
        nestedFlowEvent.execution_id ||
        rawMetadata.execution_id ||
        chunk?.raw?.execution_id ||
        ''
    ).trim() || null;

  const eventType = String(
    flowEvent?.event?.event_type ||
      flowEvent?.event?.type ||
      rawMetadata?.event_type ||
      chunk?.eventType ||
      ''
  )
    .trim()
    .toLowerCase();

  let flowStatus = normalizeDashboardFlowStatus(
    flowEvent?.status?.flow_status ||
      nestedFlowEvent?.status?.flow_status ||
      rawMetadata?.flow_status ||
      rawMetadata?.execution_status ||
      ''
  );

  if (eventType.includes('failed') || eventType === 'flow_failed' || eventType === 'flow_error') {
    flowStatus = 'failed';
  } else if (eventType.includes('completed') || eventType === 'flow_completed') {
    flowStatus = 'completed';
  } else if (eventType.includes('cancelled') || eventType === 'flow_cancelled') {
    flowStatus = 'cancelled';
  } else if (!flowStatus && executionId) {
    flowStatus = 'running';
  }

  return { executionId, flowStatus };
};

export const findFlowProgressExecution = (conversation) => {
  const messages = Array.isArray(conversation?.messages) ? conversation.messages : [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.model !== 'flow-progress') {
      continue;
    }

    const executionId = String(message?.metadata?.executionId || '').trim();
    if (!executionId) {
      continue;
    }

    return {
      executionId,
      flowStatus: normalizeDashboardFlowStatus(message?.metadata?.flowStatus),
      messageId: message.id,
    };
  }

  return null;
};

const findExecutionIdFromToolEvents = (conversation) => {
  const messages = Array.isArray(conversation?.messages) ? conversation.messages : [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== 'stream-event') {
      continue;
    }

    const eventType = String(message?.metadata?.eventType || '').trim();
    if (eventType !== 'tool_execution_start' && eventType !== 'tool_execution_complete') {
      continue;
    }

    const metadataAction = String(message?.metadata?.action || '').trim();
    const content = String(message?.content || '');
    const metadataResult = String(message?.metadata?.result || '');

    if (metadataAction !== 'call_flow' && !content.includes('call_flow') && !metadataResult) {
      continue;
    }

    const executionId =
      parseExecutionIdFromText(metadataResult) || parseExecutionIdFromText(content);
    if (executionId) {
      const flowStatus =
        parseFlowStatusFromText(metadataResult) ||
        parseFlowStatusFromText(content) ||
        (eventType === 'tool_execution_complete' ? null : 'running');
      if (flowStatus && !isActiveDashboardFlowStatus(flowStatus)) {
        return null;
      }

      return {
        executionId,
        flowStatus: flowStatus || 'running',
        messageId: message.id,
      };
    }
  }

  return null;
};

export const getActiveDashboardFlowExecution = (conversation) => {
  const tracked = conversation?.activeFlowExecution;
  const trackedExecutionId = String(tracked?.executionId || '').trim();
  if (trackedExecutionId && isActiveDashboardFlowStatus(tracked?.flowStatus)) {
    return {
      executionId: trackedExecutionId,
      flowStatus: normalizeDashboardFlowStatus(tracked.flowStatus),
      messageId: tracked.messageId || null,
    };
  }

  const fromProgress = findFlowProgressExecution(conversation);
  if (fromProgress && isActiveDashboardFlowStatus(fromProgress.flowStatus)) {
    return fromProgress;
  }

  return null;
};

export const resolveDashboardFlowStopTarget = (conversation, isSubmitting = false) => {
  const canStop = Boolean(isSubmitting) || conversation?.status === 'loading';
  if (!conversation || !canStop) {
    return null;
  }

  const tracked = conversation?.stoppableFlowExecution;
  const trackedExecutionId = String(tracked?.executionId || '').trim();
  if (trackedExecutionId) {
    const flowStatus = normalizeDashboardFlowStatus(tracked.flowStatus) || 'running';
    if (isActiveDashboardFlowStatus(flowStatus)) {
      return {
        executionId: trackedExecutionId,
        flowStatus,
        messageId: tracked.messageId || null,
      };
    }
  }

  const fromProgress = findFlowProgressExecution(conversation);
  if (fromProgress && isActiveDashboardFlowStatus(fromProgress.flowStatus)) {
    return fromProgress;
  }

  const fromToolEvents = findExecutionIdFromToolEvents(conversation);
  if (fromToolEvents && isActiveDashboardFlowStatus(fromToolEvents.flowStatus)) {
    return fromToolEvents;
  }

  return null;
};

export const getStoppableDashboardFlowExecution = (conversation, isSubmitting = false) =>
  resolveDashboardFlowStopTarget(conversation, isSubmitting);

export const conversationHasFlowProgress = (conversation) =>
  Boolean(findFlowProgressExecution(conversation)?.executionId);
