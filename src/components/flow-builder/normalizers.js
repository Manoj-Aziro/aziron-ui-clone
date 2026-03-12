/**
 * Pure normalization and transformation functions for FlowBuilder data.
 * Extracted from FlowBuilder.jsx to keep the component focused on rendering.
 */

export const normalizeFlowVersionOptions = (payload) => {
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

      return {
        value,
        label: typeof entry === 'object' && entry.label ? entry.label : labelPrefix,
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
        executionEntry.created_at ??
        executionEntry.createdAt ??
        executionEntry.started_at ??
        executionEntry.startedAt ??
        executionEntry.timestamp ??
        null;
      const label =
        executionEntry.title ??
        executionEntry.name ??
        executionEntry.label ??
        executionEntry.description ??
        '';

      return {
        id: String(rawId),
        label: label ? String(label) : '',
        status: status ? String(status) : '',
        createdAt,
      };
    })
    .filter(Boolean);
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

export const buildChatMessagesFromExecutionConversation = (messages) =>
  (Array.isArray(messages) ? messages : []).map((entry, index) => ({
    id: entry.id || `execution-chat-${index + 1}`,
    sender: 'agent',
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
  }));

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

export const backfillCompletedAncestorEvents = ({ events, edges, nodes, executionId, flowStatus }) => {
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
      .sort()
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
      .sort()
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
