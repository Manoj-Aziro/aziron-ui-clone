/**
 * Pure normalization and transformation functions for FlowBuilder data.
 * Extracted from FlowBuilder.jsx to keep the component focused on rendering.
 */

import { isExecutionConversationUserPrompt } from '@/utils/flow-util';

export const unwrapFlowPayload = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return payload;
  }

  if (payload.data && typeof payload.data === 'object') {
    return payload.data;
  }

  return payload;
};

export const normalizeFlowsListResponse = (payload) => {
  const data = payload?.data ?? payload;

  if (!data || typeof data !== 'object') {
    return {
      items: [],
      metadata: null,
    };
  }

  const items = Array.isArray(data)
    ? data
    : Array.isArray(data.items)
      ? data.items
      : Array.isArray(data.data)
        ? data.data
        : Array.isArray(data.data?.items)
          ? data.data.items
          : [];

  const metadata = data.metadata && typeof data.metadata === 'object' ? data.metadata : null;

  return {
    items,
    metadata,
  };
};

export const normalizeFlowVersionOptions = (payload) => {
  const formatVersionTimestamp = (timestampValue) => {
    if (!timestampValue) {
      return '';
    }

    const timestamp = new Date(timestampValue);
    if (Number.isNaN(timestamp.getTime())) {
      return '';
    }

    const day = `${timestamp.getUTCDate()}`.padStart(2, '0');
    const month = `${timestamp.getUTCMonth() + 1}`.padStart(2, '0');
    const year = `${timestamp.getUTCFullYear()}`.slice(-2);
    const hours = `${timestamp.getUTCHours()}`.padStart(2, '0');
    const minutes = `${timestamp.getUTCMinutes()}`.padStart(2, '0');

    return `${day}-${month}-${year} ${hours}:${minutes}`;
  };

  const responsePayload = payload?.data ?? payload;
  const rawVersions = Array.isArray(responsePayload)
    ? responsePayload
    : Array.isArray(responsePayload?.versions)
      ? responsePayload.versions
      : Array.isArray(responsePayload?.items)
        ? responsePayload.items
        : [];

  const seen = new Set();
  const normalized = rawVersions
    .map((entry) => {
      if (entry === null || entry === undefined) {
        return null;
      }

      const rawValue =
        typeof entry === 'object'
          ? (entry.version ??
            entry.version_number ??
            entry.versionNumber ??
            entry.id ??
            entry.latest_version)
          : entry;

      if (rawValue === null || rawValue === undefined || rawValue === '') {
        return null;
      }

      const value = String(rawValue);
      if (seen.has(value)) {
        return null;
      }
      seen.add(value);

      const numericValue = Number(value);
      const labelPrefix = Number.isFinite(numericValue) ? `v${numericValue}` : `v${value}`;
      const createdAt =
        typeof entry === 'object'
          ? (entry.created_at ?? entry.createdAt ?? entry.timestamp ?? null)
          : null;
      const formattedCreatedAt = formatVersionTimestamp(createdAt);

      const versionId = typeof entry === 'object' ? (entry.id ?? entry.uuid ?? value) : value;

      return {
        id: versionId,
        value,
        label: typeof entry === 'object' && entry.label ? entry.label : labelPrefix,
        shortLabel: labelPrefix,
        createdAtLabel: formattedCreatedAt,
        createdAt,
      };
    })
    .filter(Boolean);

  return normalized.sort((left, right) => {
    const leftNumber = Number(left.value);
    const rightNumber = Number(right.value);
    if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
      return rightNumber - leftNumber;
    }
    return String(right.value).localeCompare(String(left.value));
  });
};

export const normalizeFlowExecutionHistory = (payload) => {
  const responsePayload = payload?.data ?? payload;
  const rawExecutions = Array.isArray(responsePayload)
    ? responsePayload
    : Array.isArray(responsePayload?.executions)
      ? responsePayload.executions
      : Array.isArray(responsePayload?.items)
        ? responsePayload.items
        : [];

  return rawExecutions
    .map((executionEntry, index) => {
      if (executionEntry === null || executionEntry === undefined) {
        return null;
      }

      if (typeof executionEntry !== 'object') {
        const value = String(executionEntry);
        return {
          id: value,
          label: `Execution ${index + 1}`,
          status: '',
          createdAt: null,
          _sortIndex: index,
        };
      }

      const rawId =
        executionEntry.id ??
        executionEntry.execution_id ??
        executionEntry.executionId ??
        executionEntry.run_id ??
        executionEntry.runId;

      if (!rawId) {
        return null;
      }

      const status =
        executionEntry.status ??
        executionEntry.flow_status ??
        executionEntry.flowStatus ??
        executionEntry.state ??
        '';
      const createdAt =
        executionEntry.started_at ??
        executionEntry.startedAt ??
        executionEntry.created_at ??
        executionEntry.createdAt ??
        executionEntry.completed_at ??
        executionEntry.completedAt ??
        executionEntry.timestamp ??
        null;
      const label =
        executionEntry.title ??
        executionEntry.name ??
        executionEntry.label ??
        executionEntry.description ??
        '';

      const duration =
        executionEntry.duration ?? executionEntry.durationMs ?? executionEntry.duration_ms ?? null;

      const startedAt = executionEntry.started_at ?? executionEntry.startedAt ?? null;

      return {
        id: String(rawId),
        label: label ? String(label) : '',
        status: status ? String(status) : '',
        createdAt,
        startedAt: startedAt ? String(startedAt) : null,
        duration: duration !== null ? Number(duration) : null,
        _sortIndex: index,
      };
    })
    .filter(Boolean)
    .sort((left, right) => {
      const leftTime = new Date(left.createdAt ?? 0).getTime();
      const rightTime = new Date(right.createdAt ?? 0).getTime();
      const leftHasValidTime = Number.isFinite(leftTime) && leftTime > 0;
      const rightHasValidTime = Number.isFinite(rightTime) && rightTime > 0;

      if (leftHasValidTime && rightHasValidTime && leftTime !== rightTime) {
        return rightTime - leftTime;
      }

      if (leftHasValidTime !== rightHasValidTime) {
        return leftHasValidTime ? -1 : 1;
      }

      return (left._sortIndex ?? 0) - (right._sortIndex ?? 0);
    })
    .map(({ _sortIndex, ...execution }) => execution);
};

export const normalizeExecutionConversationPayload = (payload) => {
  const responsePayload = payload?.data ?? payload;
  const rawMessages = Array.isArray(responsePayload?.messages)
    ? responsePayload.messages
    : Array.isArray(responsePayload?.items)
      ? responsePayload.items
      : Array.isArray(responsePayload)
        ? responsePayload
        : [];

  const normalizedMessages = rawMessages
    .map((entry, index) => {
      if (!entry || typeof entry !== 'object') {
        return null;
      }

      const messageId = entry.id || `execution-message-${index + 1}`;
      const createdAt = entry.created_at ?? entry.createdAt ?? entry.timestamp ?? null;

      return {
        id: String(messageId),
        executionId: entry.execution_id ?? entry.executionId ?? responsePayload?.execution_id ?? '',
        flowId: entry.flow_id ?? entry.flowId ?? '',
        nodeId: entry.node_id ?? entry.nodeId ?? '',
        nodeName: entry.node_name ?? entry.nodeName ?? '',
        eventType: entry.event_type ?? entry.eventType ?? '',
        message: typeof entry.message === 'string' ? entry.message : '',
        priority: entry.priority ?? 'low',
        metadata: entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : {},
        // Persisted node output for node_completed events. The backend
        // attaches this from workflow_executions.results.node_outputs so the
        // chat replay can rebuild the rich result card just like the live
        // SSE stream does.
        nodeOutput:
          entry.node_output && typeof entry.node_output === 'object'
            ? entry.node_output
            : entry.nodeOutput && typeof entry.nodeOutput === 'object'
              ? entry.nodeOutput
              : null,
        nodeType: entry.node_type ?? entry.nodeType ?? entry.metadata?.node_type ?? '',
        createdAt,
      };
    })
    .filter(Boolean)
    .sort((left, right) => {
      const leftTime = new Date(left.createdAt ?? 0).getTime();
      const rightTime = new Date(right.createdAt ?? 0).getTime();
      return leftTime - rightTime;
    });

  const executionId =
    responsePayload?.execution_id ??
    responsePayload?.executionId ??
    normalizedMessages[0]?.executionId ??
    '';

  return {
    count: responsePayload?.count ?? normalizedMessages.length,
    executionId: executionId ? String(executionId) : '',
    messages: normalizedMessages,
  };
};

export const normalizeFlowStatusFromExecution = (statusValue) => {
  const normalizedStatus = String(statusValue || '')
    .trim()
    .toLowerCase();

  if (!normalizedStatus) {
    return 'idle';
  }

  if (
    normalizedStatus.includes('fail') ||
    normalizedStatus.includes('error') ||
    normalizedStatus.includes('exception')
  ) {
    return 'failed';
  }

  if (normalizedStatus.includes('cancel')) {
    return 'cancelled';
  }

  if (
    normalizedStatus.includes('running') ||
    normalizedStatus.includes('progress') ||
    normalizedStatus.includes('pending') ||
    normalizedStatus.includes('queue')
  ) {
    return 'running';
  }

  if (
    normalizedStatus.includes('complete') ||
    normalizedStatus.includes('success') ||
    normalizedStatus.includes('succeeded') ||
    normalizedStatus.includes('done')
  ) {
    return 'completed';
  }

  return 'idle';
};

/**
 * Derives the TopBar badge status string from a flow execution status + isExecuting flag.
 * Returns one of: 'idle' | 'running' | 'success' | 'error'
 */
export const resolveFlowBadgeStatus = (flowExecutionStatus, isExecuting) => {
  const s = normalizeFlowStatusFromExecution(flowExecutionStatus);
  if (s === 'completed') return 'success';
  if (s === 'failed' || s === 'cancelled') return 'error';
  if (isExecuting) return 'running';
  return 'idle';
};

export const getFlowEdgeStatus = (targetNodeStatus) => {
  switch (String(targetNodeStatus || '').trim()) {
    case 'Executing':
      return 'executing';
    case 'Completed':
      return 'completed';
    case 'Failed':
      return 'failed';
    default:
      return 'idle';
  }
};

const isTransitionIntoNodeEvent = (eventType) =>
  ['node_started', 'input_required', 'execution_resumed'].includes(String(eventType || '').trim());

const isTerminalNodeEvent = (eventType) =>
  ['node_completed', 'node_failed', 'node_error'].includes(String(eventType || '').trim());

const buildEdgeKey = (sourceNodeId, targetNodeId) =>
  `${String(sourceNodeId || '').trim()}::${String(targetNodeId || '').trim()}`;

const resolveFallbackSourceNodeId = ({ events, eventIndex, edgeKeys, targetNodeId }) => {
  for (let index = eventIndex - 1; index >= 0; index -= 1) {
    const candidateNodeId = String(events[index]?.nodeId || '').trim();
    if (!candidateNodeId || candidateNodeId === targetNodeId) {
      continue;
    }

    if (edgeKeys.has(buildEdgeKey(candidateNodeId, targetNodeId))) {
      return candidateNodeId;
    }
  }

  return '';
};

export const buildFlowEdgeStatusMap = ({ edges, events }) => {
  const safeEdges = Array.isArray(edges) ? edges : [];
  const safeEvents = Array.isArray(events) ? events : [];

  if (!safeEdges.length || !safeEvents.length) {
    return {};
  }

  const edgeKeys = new Set(
    safeEdges
      .map((edge) => buildEdgeKey(edge?.source, edge?.target))
      .filter((edgeKey) => edgeKey !== '::')
  );
  const edgeStatuses = {};
  const activeInboundEdgeByTarget = new Map();

  safeEvents.forEach((event, eventIndex) => {
    const targetNodeId = String(event?.nodeId || '').trim();
    if (!targetNodeId) {
      return;
    }

    const eventType = String(event?.eventType || '').trim();
    const activeEdgeKey = activeInboundEdgeByTarget.get(targetNodeId) || '';
    let sourceNodeId = String(event?.prevNodeId || '').trim();

    if (!sourceNodeId || !edgeKeys.has(buildEdgeKey(sourceNodeId, targetNodeId))) {
      sourceNodeId = resolveFallbackSourceNodeId({
        events: safeEvents,
        eventIndex,
        edgeKeys,
        targetNodeId,
      });
    }

    if (!sourceNodeId && !activeEdgeKey) {
      return;
    }

    const edgeKey = sourceNodeId ? buildEdgeKey(sourceNodeId, targetNodeId) : activeEdgeKey;
    if (!edgeKey || !edgeKeys.has(edgeKey)) {
      return;
    }

    if (isTransitionIntoNodeEvent(eventType)) {
      edgeStatuses[edgeKey] = 'executing';
      activeInboundEdgeByTarget.set(targetNodeId, edgeKey);
      return;
    }

    if (isTerminalNodeEvent(eventType)) {
      edgeStatuses[activeEdgeKey || edgeKey] =
        eventType === 'node_failed' || eventType === 'node_error' ? 'failed' : 'completed';
    }
  });

  return edgeStatuses;
};

const normalizeCanvasNodeStatus = (statusValue, { isCurrentNodeActive = false } = {}) => {
  const normalizedStatus = String(statusValue || '')
    .trim()
    .toLowerCase();

  if (isCurrentNodeActive) {
    return 'Executing';
  }

  if (
    normalizedStatus.includes('fail') ||
    normalizedStatus.includes('error') ||
    normalizedStatus.includes('exception') ||
    normalizedStatus.includes('cancel')
  ) {
    return 'Failed';
  }

  if (
    normalizedStatus.includes('running') ||
    normalizedStatus.includes('progress') ||
    normalizedStatus.includes('processing')
  ) {
    return 'Executing';
  }

  if (
    normalizedStatus.includes('complete') ||
    normalizedStatus.includes('success') ||
    normalizedStatus.includes('succeeded') ||
    normalizedStatus.includes('done')
  ) {
    return 'Completed';
  }

  return 'Idle';
};

const getExecutionEventTypeFromNodeStatus = (nodeStatus) => {
  switch (nodeStatus) {
    case 'Failed':
      return 'node_failed';
    case 'Executing':
      return 'node_started';
    case 'Completed':
      return 'node_completed';
    default:
      return 'node_pending';
  }
};

const resolveLatestTimestamp = (currentValue, nextValue) => {
  const currentTime = new Date(currentValue ?? 0).getTime();
  const nextTime = new Date(nextValue ?? 0).getTime();

  if (!Number.isFinite(nextTime) || nextTime <= 0) {
    return currentValue;
  }

  if (!Number.isFinite(currentTime) || currentTime <= 0) {
    return nextValue;
  }

  return nextTime > currentTime ? nextValue : currentValue;
};

const getExecutionNodeMetaById = (nodes) =>
  new Map(
    (Array.isArray(nodes) ? nodes : [])
      .filter((node) => node?.id)
      .map((node) => [
        String(node.id),
        {
          nodeName: String(node.data?.label || node.id),
          nodeType: String(node.data?.nodeType || ''),
        },
      ])
  );

const getRawExecutionNodeStatuses = (responsePayload) => {
  if (responsePayload.node_statuses && typeof responsePayload.node_statuses === 'object') {
    return responsePayload.node_statuses;
  }
  if (responsePayload.nodeStatuses && typeof responsePayload.nodeStatuses === 'object') {
    return responsePayload.nodeStatuses;
  }
  return {};
};

const normalizeExecutionNodeStatuses = (rawNodeStatuses, isActiveExecution, currentNode) =>
  Object.entries(rawNodeStatuses).reduce((accumulator, [nodeId, statusValue]) => {
    const normalizedNodeId = String(nodeId || '').trim();
    if (!normalizedNodeId) {
      return accumulator;
    }

    accumulator[normalizedNodeId] = normalizeCanvasNodeStatus(statusValue, {
      isCurrentNodeActive: isActiveExecution && normalizedNodeId === currentNode,
    });
    return accumulator;
  }, {});

const getSortedExecutedNodes = (responsePayload) => {
  const rawExecutedNodes = Array.isArray(responsePayload.executed_nodes)
    ? responsePayload.executed_nodes
    : Array.isArray(responsePayload.executedNodes)
      ? responsePayload.executedNodes
      : [];

  return [...rawExecutedNodes].sort((left, right) => {
    const leftTime = new Date(left?.completed_at ?? left?.started_at ?? 0).getTime();
    const rightTime = new Date(right?.completed_at ?? right?.started_at ?? 0).getTime();
    return leftTime - rightTime;
  });
};

const getExecutedNodeId = (entry) =>
  String(
    entry?.node_id ?? entry?.nodeId ?? entry?.input?.node_id ?? entry?.input?.nodeId ?? ''
  ).trim();

const buildExecutedNodeEvent = ({
  entry,
  index,
  nodeId,
  meta,
  nodeStatus,
  executionId,
  flowStatus,
  timestamp,
}) => {
  const eventType = getExecutionEventTypeFromNodeStatus(nodeStatus);
  const eventId = `${executionId || 'execution'}-${nodeId}-${index + 1}`;
  const nodeType = String(
    entry?.input?.node_type ??
      entry?.input?.nodeType ??
      entry?.node_type ??
      entry?.nodeType ??
      meta?.nodeType ??
      ''
  );
  const baseEvent = {
    eventId,
    executionId: executionId ? String(executionId) : null,
    eventType,
    nodeId,
    nodeName: meta?.nodeName || String(entry?.node_name ?? entry?.nodeName ?? nodeId),
    nodeType,
    priority: 'low',
    flowStatus,
    timestamp,
    ...(Object.prototype.hasOwnProperty.call(entry, 'input') ? { nodeInput: entry.input } : {}),
    ...(Object.prototype.hasOwnProperty.call(entry, 'output') ? { nodeOutput: entry.output } : {}),
  };

  return {
    detail: baseEvent,
    event: {
      id: eventId,
      executionId: baseEvent.executionId,
      eventType: baseEvent.eventType,
      nodeId: baseEvent.nodeId,
      nodeName: baseEvent.nodeName,
      nodeType: baseEvent.nodeType,
      priority: baseEvent.priority,
      flowStatus: baseEvent.flowStatus,
      timestamp: baseEvent.timestamp,
      nodeStatus,
      ...(baseEvent.nodeInput !== undefined ? { nodeInput: baseEvent.nodeInput } : {}),
      ...(baseEvent.nodeOutput !== undefined ? { nodeOutput: baseEvent.nodeOutput } : {}),
    },
  };
};

const createIdleFlowSnapshot = (nowIso) => ({
  executionId: null,
  flowStatus: 'idle',
  currentNode: '',
  progress: null,
  nodeStatuses: {},
  nodeDetails: {},
  events: [],
  updatedAt: nowIso,
  lastEventType: null,
});

const normalizeApprovalInputRequest = (rawInputRequest) => {
  if (!rawInputRequest || typeof rawInputRequest !== 'object') {
    return null;
  }

  return {
    prompt: rawInputRequest.prompt ?? '',
    input_type: rawInputRequest.input_type ?? rawInputRequest.inputType ?? 'text',
    custom_fields: rawInputRequest.custom_fields ?? rawInputRequest.customFields ?? null,
    default_value: rawInputRequest.default_value ?? rawInputRequest.defaultValue ?? null,
    options: Array.isArray(rawInputRequest.options) ? rawInputRequest.options : [],
  };
};

const buildAwaitingApprovalSnapshot = ({
  isActiveExecution,
  currentNode,
  currentNodeType,
  currentNodeName,
  executionId,
  rawInputRequest,
}) => {
  if (!isActiveExecution || !currentNode || currentNodeType !== 'human_approval') {
    return null;
  }

  return {
    executionId: executionId ? String(executionId) : '',
    nodeId: currentNode,
    nodeType: currentNodeType,
    nodeName: currentNodeName,
    inputRequest: normalizeApprovalInputRequest(rawInputRequest),
    capturedAt: Date.now(),
  };
};

const getExecutionProgress = (responsePayload) =>
  responsePayload.progress && typeof responsePayload.progress === 'object'
    ? responsePayload.progress
    : null;

const getInitialExecutionTimestamp = (responsePayload, nowIso) =>
  responsePayload.completed_at ??
  responsePayload.completedAt ??
  responsePayload.started_at ??
  responsePayload.startedAt ??
  nowIso;

const getExecutedNodeTimestamp = (entry, nowIso) =>
  entry?.completed_at ?? entry?.completedAt ?? entry?.started_at ?? entry?.startedAt ?? nowIso;

const addExecutedNodeToSnapshot = ({
  entry,
  index,
  nodeMetaById,
  rawNodeStatuses,
  isActiveExecution,
  currentNode,
  executionId,
  flowStatus,
  nodeStatuses,
  nodeDetails,
  events,
  latestTimestamp,
  nowIso,
}) => {
  const nodeId = getExecutedNodeId(entry);

  if (!nodeId) {
    return latestTimestamp;
  }

  const meta = nodeMetaById.get(nodeId);
  const timestamp = getExecutedNodeTimestamp(entry, nowIso);
  const nodeStatus = normalizeCanvasNodeStatus(entry?.status ?? rawNodeStatuses[nodeId], {
    isCurrentNodeActive: isActiveExecution && nodeId === currentNode,
  });
  const executedNodeEvent = buildExecutedNodeEvent({
    entry,
    index,
    nodeId,
    meta,
    nodeStatus,
    executionId,
    flowStatus,
    timestamp,
  });

  nodeStatuses[nodeId] = nodeStatus;
  nodeDetails[nodeId] = executedNodeEvent.detail;
  events.push(executedNodeEvent.event);

  return resolveLatestTimestamp(latestTimestamp, timestamp);
};

const collectExecutedNodeSnapshot = ({
  sortedExecutedNodes,
  nodeMetaById,
  rawNodeStatuses,
  isActiveExecution,
  currentNode,
  executionId,
  flowStatus,
  nodeStatuses,
  initialTimestamp,
  nowIso,
}) => {
  const nodeDetails = {};
  const events = [];
  let latestTimestamp = initialTimestamp;

  sortedExecutedNodes.forEach((entry, index) => {
    latestTimestamp = addExecutedNodeToSnapshot({
      entry,
      index,
      nodeMetaById,
      rawNodeStatuses,
      isActiveExecution,
      currentNode,
      executionId,
      flowStatus,
      nodeStatuses,
      nodeDetails,
      events,
      latestTimestamp,
      nowIso,
    });
  });

  return {
    nodeDetails,
    events,
    latestTimestamp,
  };
};

const getCurrentNodeContext = ({ currentNode, nodeDetails, nodeMetaById }) => {
  const currentNodeMeta = nodeMetaById.get(currentNode) || null;
  const currentNodeDetails = currentNode ? nodeDetails[currentNode] || null : null;
  const currentNodeType = String(
    currentNodeDetails?.nodeType ?? currentNodeMeta?.nodeType ?? ''
  ).trim();
  const currentNodeName = String(
    currentNodeDetails?.nodeName ?? currentNodeMeta?.nodeName ?? currentNode ?? ''
  ).trim();

  return {
    currentNodeDetails,
    currentNodeName,
    currentNodeType,
  };
};

const getCurrentInputRequest = (responsePayload, currentNodeDetails) =>
  responsePayload.input_request ??
  responsePayload.inputRequest ??
  responsePayload.current_input_request ??
  responsePayload.currentInputRequest ??
  currentNodeDetails?.nodeInput?.input_request ??
  currentNodeDetails?.nodeInput?.inputRequest ??
  null;

export const normalizeExecutionDetailToFlowSnapshot = (payload, { nodes = [] } = {}) => {
  const responsePayload = payload?.data ?? payload;
  const nowIso = new Date().toISOString();

  if (!responsePayload || typeof responsePayload !== 'object') {
    return createIdleFlowSnapshot(nowIso);
  }

  const executionId =
    responsePayload.execution_id ?? responsePayload.executionId ?? responsePayload.id ?? null;
  const flowStatus = normalizeFlowStatusFromExecution(responsePayload.status);
  const currentNode = String(
    responsePayload.current_node ?? responsePayload.currentNode ?? ''
  ).trim();
  const isActiveExecution = flowStatus === 'running';
  const progress = getExecutionProgress(responsePayload);

  const nodeMetaById = getExecutionNodeMetaById(nodes);
  const rawNodeStatuses = getRawExecutionNodeStatuses(responsePayload);
  const nodeStatuses = normalizeExecutionNodeStatuses(
    rawNodeStatuses,
    isActiveExecution,
    currentNode
  );
  const sortedExecutedNodes = getSortedExecutedNodes(responsePayload);
  const { nodeDetails, events, latestTimestamp } = collectExecutedNodeSnapshot({
    sortedExecutedNodes,
    nodeMetaById,
    rawNodeStatuses,
    isActiveExecution,
    currentNode,
    executionId,
    flowStatus,
    nodeStatuses,
    initialTimestamp: getInitialExecutionTimestamp(responsePayload, nowIso),
    nowIso,
  });

  if (isActiveExecution && currentNode) {
    nodeStatuses[currentNode] = 'Executing';
  }

  const { currentNodeDetails, currentNodeName, currentNodeType } = getCurrentNodeContext({
    currentNode,
    nodeDetails,
    nodeMetaById,
  });
  const rawInputRequest = getCurrentInputRequest(responsePayload, currentNodeDetails);
  const awaitingApproval = buildAwaitingApprovalSnapshot({
    isActiveExecution,
    currentNode,
    currentNodeType,
    currentNodeName,
    executionId,
    rawInputRequest,
  });

  return {
    executionId: executionId ? String(executionId) : null,
    flowStatus,
    currentNode,
    progress,
    nodeStatuses,
    nodeDetails,
    events: events.slice(-150),
    updatedAt: latestTimestamp || nowIso,
    lastEventType: events.at(-1)?.eventType || null,
    awaitingApproval,
  };
};

export const inferNodeStatusFromConversationEvent = (eventType, flowStatus) => {
  const normalizedEventType = String(eventType || '')
    .trim()
    .toLowerCase();
  const isFailureEvent =
    normalizedEventType.includes('fail') ||
    normalizedEventType.includes('error') ||
    normalizedEventType.includes('exception');
  const isInProgressEvent =
    normalizedEventType.includes('start') ||
    normalizedEventType.includes('running') ||
    normalizedEventType.includes('process') ||
    normalizedEventType.includes('creating') ||
    normalizedEventType.includes('pending') ||
    normalizedEventType.includes('monitor');

  if (isFailureEvent) {
    return 'Failed';
  }

  if (flowStatus === 'running' && isInProgressEvent) {
    return 'Executing';
  }

  if (flowStatus === 'failed' || flowStatus === 'cancelled') {
    return 'Failed';
  }

  return 'Completed';
};

// Mirror flowChatThunk.js: a node_output is "rich" if it carries any of
// these fields, in which case the live SSE path renders a FlowNodeResultCard.
// Replay must emit the same flow-node-result message when the persisted
// output qualifies.
const hasRichNodeOutput = (output) =>
  !!output &&
  typeof output === 'object' &&
  (output.inference_metrics ||
    output.metrics ||
    output.artifact_path ||
    output.artifact_url ||
    output.training_metrics ||
    output.result ||
    output.adaptive_card ||
    output.media_type ||
    (Array.isArray(output.panels) && output.panels.length));

// code_block nodes wrap the JS return value under .output; unwrap so the
// renderer reads artifact_path/metrics from the top level.
const unwrapEffectiveOutput = (output) =>
  output?.output && typeof output.output === 'object' ? output.output : output;

export const buildChatMessagesFromExecutionConversation = (messages) =>
  (Array.isArray(messages) ? messages : []).flatMap((entry, index) => {
    const isUserPrompt = isExecutionConversationUserPrompt(entry);

    if (import.meta.NODE_ENV === 'development') {
      console.debug('[Flow Conversation]', {
        id: entry?.id,
        eventType: entry?.eventType || entry?.event_type,
        detectedAs: isUserPrompt ? 'user' : 'agent',
        hasNodeOutput: !!entry?.nodeOutput,
      });
    }

    const baseMessage = {
      id: entry.id || `execution-chat-${index + 1}`,
      sender: isUserPrompt ? 'user' : 'agent',
      role: isUserPrompt ? 'user' : 'assistant',
      data: entry.message?.trim() ? entry.message : `Event: ${entry.eventType || 'update'}`,
      model: 'flow-history',
      error: false,
      metadata: {
        ...entry.metadata,
        eventType: entry.eventType || undefined,
        nodeId: entry.nodeId || undefined,
        nodeName: entry.nodeName || undefined,
        priority: entry.priority || undefined,
        timestamp: entry.createdAt || undefined,
        executionId: entry.executionId || undefined,
        flowId: entry.flowId || undefined,
      },
    };

    // Replay rich result cards for node_completed events whose stored
    // node_output carries renderable artifacts/metrics.
    const effectiveOutput = unwrapEffectiveOutput(entry.nodeOutput);
    if (
      !isUserPrompt &&
      entry.eventType === 'node_completed' &&
      hasRichNodeOutput(effectiveOutput)
    ) {
      const resultMessage = {
        id: `${baseMessage.id}-result`,
        sender: 'agent',
        role: 'assistant',
        data: `Node **${entry.nodeName || entry.nodeId}** completed`,
        model: 'flow-node-result',
        error: false,
        metadata: {
          eventType: 'node_completed',
          nodeId: entry.nodeId || '',
          nodeName: entry.nodeName || '',
          nodeType: entry.nodeType || entry.metadata?.node_type || '',
          nodeOutput: effectiveOutput,
          executionId: entry.executionId || null,
          timestamp: entry.createdAt || undefined,
        },
      };
      return [baseMessage, resultMessage];
    }

    return [baseMessage];
  });

export const buildFlowEventsFromExecutionConversation = (messages, { executionId, flowStatus }) =>
  (Array.isArray(messages) ? messages : []).map((entry, index) => ({
    id: entry.id || `execution-event-${index + 1}`,
    eventType: entry.eventType || 'node_completed',
    nodeId: entry.nodeId || '',
    nodeName: entry.nodeName || '',
    priority: entry.priority || 'low',
    timestamp: entry.createdAt || new Date().toISOString(),
    flowStatus,
    executionId,
    nodeStatus: inferNodeStatusFromConversationEvent(entry.eventType, flowStatus),
    nodeOutput: {
      message: entry.message || '',
      event_type: entry.eventType || '',
    },
  }));

export const backfillCompletedAncestorEvents = ({
  events,
  edges,
  nodes,
  executionId,
  flowStatus,
}) => {
  const safeEvents = Array.isArray(events) ? events : [];
  const safeEdges = Array.isArray(edges) ? edges : [];
  const safeNodes = Array.isArray(nodes) ? nodes.filter((node) => node && node.id) : [];

  if (!safeEvents.length || !safeEdges.length) {
    return safeEvents;
  }

  const reverseAdjacency = new Map();
  safeEdges.forEach((edge) => {
    if (!edge?.source || !edge?.target) {
      return;
    }
    if (!reverseAdjacency.has(edge.target)) {
      reverseAdjacency.set(edge.target, []);
    }
    reverseAdjacency.get(edge.target).push(edge.source);
  });

  const nodeById = new Map(
    safeNodes.map((node) => [
      node.id,
      {
        nodeName: node.data?.label || node.id,
      },
    ])
  );

  const completedSeeds = new Set();
  const failedNodes = new Set();
  const explicitStatuses = new Map();

  safeEvents.forEach((event) => {
    const nodeId = event?.nodeId;
    if (!nodeId) {
      return;
    }

    const status = String(event?.nodeStatus || '')
      .trim()
      .toLowerCase();
    if (status) {
      explicitStatuses.set(nodeId, status);
    }

    if (status === 'failed') {
      failedNodes.add(nodeId);
      return;
    }

    if (status === 'completed') {
      completedSeeds.add(nodeId);
    }
  });

  if (!completedSeeds.size) {
    return safeEvents;
  }

  const ancestorCompletedNodes = new Set();
  const visited = new Set();
  const queue = [...completedSeeds];

  while (queue.length > 0) {
    const currentNodeId = queue.shift();
    const parents = reverseAdjacency.get(currentNodeId) || [];

    parents.forEach((parentNodeId) => {
      if (!parentNodeId || failedNodes.has(parentNodeId)) {
        return;
      }

      if (!visited.has(parentNodeId)) {
        visited.add(parentNodeId);
        queue.push(parentNodeId);
      }

      if (!explicitStatuses.has(parentNodeId)) {
        ancestorCompletedNodes.add(parentNodeId);
      }
    });
  }

  if (!ancestorCompletedNodes.size) {
    return safeEvents;
  }

  const latestTimestamp =
    safeEvents
      .map((event) => event?.timestamp)
      .filter(Boolean)
      .sort((a, b) => String(a).localeCompare(String(b)))
      .at(-1) || new Date().toISOString();
  const baseTimestamp = new Date(latestTimestamp).getTime();
  const safeBaseTimestamp = Number.isFinite(baseTimestamp) ? baseTimestamp : Date.now();

  const syntheticEvents = [...ancestorCompletedNodes].map((nodeId, index) => {
    const timestamp = new Date(safeBaseTimestamp + index + 1).toISOString();
    const nodeMeta = nodeById.get(nodeId);

    return {
      id: `synthetic-completed-${executionId || 'history'}-${nodeId}`,
      eventType: 'node_completed',
      nodeId,
      nodeName: nodeMeta?.nodeName || nodeId,
      priority: 'low',
      timestamp,
      flowStatus,
      executionId,
      nodeStatus: 'Completed',
      nodeOutput: {
        synthetic: true,
        reason: 'ancestor_backfill_from_completed_downstream',
      },
    };
  });

  return [...safeEvents, ...syntheticEvents];
};

export const markAllNodesCompletedForExecution = ({ events, nodes, executionId, flowStatus }) => {
  const safeEvents = Array.isArray(events) ? events : [];
  const safeNodes = Array.isArray(nodes) ? nodes.filter((node) => node && node.id) : [];

  if (!safeNodes.length) {
    return safeEvents;
  }

  const latestTimestamp =
    safeEvents
      .map((event) => event?.timestamp)
      .filter(Boolean)
      .sort((a, b) => String(a).localeCompare(String(b)))
      .at(-1) || new Date().toISOString();
  const baseTimestamp = new Date(latestTimestamp).getTime();
  const safeBaseTimestamp = Number.isFinite(baseTimestamp) ? baseTimestamp : Date.now();

  const completionEvents = safeNodes.map((node, index) => ({
    id: `synthetic-all-completed-${executionId || 'history'}-${node.id}`,
    eventType: 'node_completed',
    nodeId: node.id,
    nodeName: node.data?.label || node.id,
    priority: 'low',
    timestamp: new Date(safeBaseTimestamp + index + 1).toISOString(),
    flowStatus,
    executionId,
    nodeStatus: 'Completed',
    nodeOutput: {
      synthetic: true,
      reason: 'flow_completed_force_all_nodes_completed',
    },
  }));

  return [...safeEvents, ...completionEvents];
};
