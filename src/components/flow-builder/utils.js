import { MarkerType } from '@xyflow/react';
import { NODE_LIBRARY_MAP } from './node-library';
import { IconTool, IconLock, IconDatabase } from '@tabler/icons-react';

import {
  IconBook2,
  IconBrain,
  IconBox,
  IconCpu,
  IconScan,
  IconActivity,
  IconSettings,
  IconSatellite,
  IconAtom,
  IconWebhook,
  IconCode,
  IconBell,
  IconAdjustmentsAlt,
  IconUserCheck,
  IconMessageCircle,
  IconAlertTriangle,
  IconVariable,
  IconChartBar,
  IconArrowsMaximize,
  IconGitBranch,
  IconMicrophone,
  IconFilter,
  IconSend,
  IconHelp,
  IconTerminal,
  IconSearch,
  IconHammer,
  IconDeviceFloppy,
} from '@tabler/icons-react';
import { Position } from '@xyflow/react';
import {
  AUTO_SOURCE_HANDLES,
  AUTO_TARGET_HANDLES,
  BRANCH_SOURCE_HANDLE_MAP,
  BRANCH_SOURCE_HANDLES,
  FORMULA_FALLBACK_VALUE,
  MIN_HORIZONTAL_NODE_GAP,
  SOURCE_HANDLE_LABELS,
  WRAP_AFTER_COLUMNS,
  WRAP_ROW_GAP,
} from './constants';
import { prepareFlowVariablesForBackend } from './cron/cronScheduleUtils';

const NAME_MAPPINGS = [
  { keywords: ['chat', 'voice'], icon: IconMicrophone },
  { keywords: ['clarify', 'clarification'], icon: IconHelp },
  { keywords: ['extract'], icon: IconFilter },
  { keywords: ['send', 'response', 'upload'], icon: IconSend },
  { keywords: ['alert', 'spike'], icon: IconAlertTriangle },
  { keywords: ['investigate', 'rca', 'fetch', 'get'], icon: IconSearch },
  { keywords: ['analyze', 'recommend'], icon: IconChartBar },
  { keywords: ['parse', 'nlp', 'input'], icon: IconBrain },
  { keywords: ['variable', 'set'], icon: IconVariable },
  { keywords: ['normalize', 'capture'], icon: IconAdjustmentsAlt },
  { keywords: ['scale', 'scaling', 'parallel', 'concurrent'], icon: IconArrowsMaximize },
  { keywords: ['fix', 'apply'], icon: IconTool },
  { keywords: ['build'], icon: IconHammer },
  { keywords: ['save', 'workspace', 'store', 'download'], icon: IconDeviceFloppy },
  { keywords: ['console', 'log'], icon: IconTerminal },
  { keywords: ['approve', 'reject'], icon: IconUserCheck },
  { keywords: ['webhook or manual', 'applicable'], icon: IconGitBranch },
  { keywords: ['notify', 'notification'], icon: IconBell },
];

const TYPE_MAPPINGS = [
  { keywords: ['chat_trigger'], icon: IconMessageCircle },
  { keywords: ['webhook'], icon: IconWebhook },
  { keywords: ['agent_call', 'agent'], icon: IconBrain },
  { keywords: ['code_block', 'code'], icon: IconCode },
  { keywords: ['notification'], icon: IconBell },
  { keywords: ['if_else'], icon: IconAdjustmentsAlt },
  { keywords: ['human_approval'], icon: IconUserCheck },
];

export const getRawDynamicIcon = (name, type) => {
  const lowerName = (name || '').toLowerCase();

  if (lowerName) {
    const match = NAME_MAPPINGS.find((mapping) =>
      mapping.keywords.some((keyword) => lowerName.includes(keyword))
    );
    if (match) return match.icon;
  }

  const lowerType = (type || '').toLowerCase();

  if (lowerType) {
    const match = TYPE_MAPPINGS.find((mapping) =>
      mapping.keywords.some((keyword) => lowerType.includes(keyword))
    );
    if (match) return match.icon;
  }

  return null;
};

const getLibraryIcon = (type) =>
  type && NODE_LIBRARY_MAP[type] ? NODE_LIBRARY_MAP[type].icon : null;

const getIdealDynamicIcon = (name, type) => getRawDynamicIcon(name, type) || getLibraryIcon(type);

const addNodeIconToSet = (usedIcons, node) => {
  if (node.data?.icon) {
    usedIcons.add(node.data.icon);
    return;
  }

  const idealIcon = getIdealDynamicIcon(node.data?.label, node.data?.nodeType);
  if (idealIcon) {
    usedIcons.add(idealIcon);
  }
};

const getUsedDynamicIcons = (currentId, allNodes) => {
  const usedIcons = new Set();
  if (!Array.isArray(allNodes)) {
    return usedIcons;
  }

  for (const node of allNodes) {
    if (node.id !== currentId) {
      addNodeIconToSet(usedIcons, node);
    }
  }

  return usedIcons;
};

const getFallbackIconStartIndex = (currentId) => {
  const hash = currentId
    ? String(currentId)
        .split('')
        .reduce((acc, char) => acc + char.charCodeAt(0), 0)
    : 0;

  return Math.abs(hash) % FALLBACK_ICONS.length;
};

const getAvailableFallbackIcon = (usedIcons, startIndex) => {
  for (let i = 0; i < FALLBACK_ICONS.length; i++) {
    const fallback = FALLBACK_ICONS[(startIndex + i) % FALLBACK_ICONS.length];
    if (!usedIcons.has(fallback)) {
      return fallback;
    }
  }

  return null;
};

export const getUniqueDynamicIcon = (currentId, name, type, allNodes) => {
  const idealIcon = getIdealDynamicIcon(name, type);
  const usedIcons = getUsedDynamicIcons(currentId, allNodes);

  if (idealIcon && !usedIcons.has(idealIcon)) {
    return idealIcon;
  }

  const startIndex = getFallbackIconStartIndex(currentId);
  const fallbackIcon = getAvailableFallbackIcon(usedIcons, startIndex);

  return fallbackIcon || idealIcon || FALLBACK_ICONS[startIndex];
};

/**
 * Generate a unique ID with a prefix
 * @param {string} prefix - The prefix for the ID
 * @returns {string} The generated ID
 */
export function generateId(prefix) {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.randomUUID) {
    return `${prefix}-${window.crypto.randomUUID()}`;
  }

  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

const deepClone = (value) => {
  if (value === undefined) {
    return undefined;
  }

  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
};

const getNormalizedConnectionShape = (connection) => ({
  id: connection?.id,
  source: connection?.source || connection?.source_node || '',
  target: connection?.target || connection?.target_node || '',
});

const getResolvedNodePosition = (node, sourceNode) => ({
  x:
    typeof node?.position?.x === 'number'
      ? node.position.x
      : typeof sourceNode?.position?.x === 'number'
        ? sourceNode.position.x
        : typeof sourceNode?.x === 'number'
          ? sourceNode.x
          : 0,
  y:
    typeof node?.position?.y === 'number'
      ? node.position.y
      : typeof sourceNode?.position?.y === 'number'
        ? sourceNode.position.y
        : typeof sourceNode?.y === 'number'
          ? sourceNode.y
          : 0,
});

const getNodeType = (node) =>
  String(node?.data?.nodeType || node?.type || '')
    .trim()
    .toLowerCase();

const getConnectionNodePosition = (node) => ({
  x:
    typeof node?.position?.x === 'number'
      ? node.position.x
      : typeof node?.x === 'number'
        ? node.x
        : 0,
  y:
    typeof node?.position?.y === 'number'
      ? node.position.y
      : typeof node?.y === 'number'
        ? node.y
        : 0,
});

const getNodeDimensions = (node) => ({
  width: node?.measured?.width || node?.width || 220,
  height: node?.measured?.height || node?.height || 72,
});

const getRenderableNodeCenter = (node) => {
  const position = getConnectionNodePosition(node);
  const dimensions = getNodeDimensions(node);

  return {
    x: position.x + dimensions.width / 2,
    y: position.y + dimensions.height / 2,
  };
};

export function resolveRelativeHandleSide({ sourceNode, targetNode }) {
  if (!sourceNode || !targetNode) {
    return 'right';
  }

  const sourceCenter = getRenderableNodeCenter(sourceNode);
  const targetCenter = getRenderableNodeCenter(targetNode);
  const deltaX = targetCenter.x - sourceCenter.x;
  const deltaY = targetCenter.y - sourceCenter.y;

  if (Math.abs(deltaY) > Math.abs(deltaX)) {
    return deltaY >= 0 ? 'bottom' : 'top';
  }

  return deltaX >= 0 ? 'right' : 'left';
}

const getBranchHandleFromNodes = (sourceNode, targetNode) => {
  const branchConfig = BRANCH_SOURCE_HANDLE_MAP[getNodeType(sourceNode)];
  if (!branchConfig || !targetNode) {
    return null;
  }

  const sourcePosition = getConnectionNodePosition(sourceNode);
  const targetPosition = getConnectionNodePosition(targetNode);
  const deltaY = targetPosition.y - sourcePosition.y;
  const verticalThreshold = Math.max(72, Math.round(WRAP_ROW_GAP * 0.48));

  return deltaY >= verticalThreshold ? branchConfig.bottom : branchConfig.right;
};

const getTargetHandleForSide = (side) => {
  const targetHandleBySide = {
    bottom: 'target-top',
    top: 'target-bottom',
    left: 'target-right',
  };

  return targetHandleBySide[side] || 'target';
};

const getSourceHandleForSide = (side) => (side === 'left' ? 'source-left' : 'source');

export function resolveConnectionHandles(connection, nodeLookup) {
  const sourceHandle = normalizeHandlePort(
    connection?.sourceHandle || connection?.source_port,
    'source'
  );
  const targetHandle = normalizeHandlePort(
    connection?.targetHandle || connection?.target_port,
    'target'
  );
  const sourceNode = nodeLookup?.get?.(connection?.source || connection?.source_node);
  const targetNode = nodeLookup?.get?.(connection?.target || connection?.target_node);
  const branchConfig = BRANCH_SOURCE_HANDLE_MAP[getNodeType(sourceNode)];

  if (!branchConfig) {
    return {
      sourceHandle,
      targetHandle,
    };
  }

  if (branchConfig.valid.has(sourceHandle)) {
    return {
      sourceHandle,
      targetHandle,
    };
  }

  const inferredSourceHandle =
    AUTO_SOURCE_HANDLES.has(sourceHandle) || !sourceHandle
      ? getBranchHandleFromNodes(sourceNode, targetNode)
      : getBranchHandleFromNodes(sourceNode, targetNode) || sourceHandle;

  return {
    sourceHandle: inferredSourceHandle || sourceHandle || 'source',
    targetHandle,
  };
}

export function resolveRenderableEdgeHandles({
  sourceNode,
  targetNode,
  sourceHandle = 'source',
  targetHandle = 'target',
}) {
  const normalizedSourceHandle = normalizeHandlePort(sourceHandle, 'source');
  const normalizedTargetHandle = normalizeHandlePort(targetHandle, 'target');

  if (!sourceNode || !targetNode) {
    return {
      sourceHandle: normalizedSourceHandle || 'source',
      targetHandle: normalizedTargetHandle || 'target',
    };
  }

  const preferredSide = resolveRelativeHandleSide({ sourceNode, targetNode });
  const isBranchSourceHandle = BRANCH_SOURCE_HANDLES.has(normalizedSourceHandle);
  const isAutoSourceHandle =
    AUTO_SOURCE_HANDLES.has(normalizedSourceHandle) || !normalizedSourceHandle;
  const isAutoTargetHandle =
    AUTO_TARGET_HANDLES.has(normalizedTargetHandle) || !normalizedTargetHandle;

  if (isBranchSourceHandle) {
    return {
      sourceHandle: normalizedSourceHandle,
      targetHandle: getTargetHandleForSide(preferredSide),
    };
  }

  if (!isAutoSourceHandle && !isAutoTargetHandle) {
    return {
      sourceHandle: normalizedSourceHandle || 'source',
      targetHandle: normalizedTargetHandle || 'target',
    };
  }

  if (preferredSide === 'bottom' || preferredSide === 'top') {
    return {
      sourceHandle: preferredSide === 'bottom' ? 'source-bottom' : 'source-top',
      targetHandle: preferredSide === 'bottom' ? 'target-top' : 'target-bottom',
    };
  }

  return {
    sourceHandle: getSourceHandleForSide(preferredSide),
    targetHandle: getTargetHandleForSide(preferredSide),
  };
}

const getConnectionLabel = (connection) => {
  const explicitLabel =
    typeof connection?.label === 'string' && connection.label.trim() ? connection.label.trim() : '';

  if (explicitLabel) {
    return explicitLabel;
  }

  const sourceHandle = String(connection?.sourceHandle || '')
    .trim()
    .toLowerCase();
  return SOURCE_HANDLE_LABELS[sourceHandle] || '';
};

const getNodeDependencies = (nodeId, edges) =>
  edges
    .filter((edge) => String(edge?.target) === String(nodeId))
    .map((edge) => String(edge?.source))
    .filter(Boolean);

const getStartNodeId = (nodes, edges, sourceFlow) => {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return sourceFlow?.start_node || sourceFlow?.startNode || null;
  }

  const starterNode = nodes.find((node) => node?.data?.isStarter);
  if (starterNode?.id) {
    return String(starterNode.id);
  }

  const incomingCount = new Map(nodes.map((node) => [String(node.id), 0]));
  edges.forEach((edge) => {
    const targetId = String(edge?.target || '');
    if (!targetId || !incomingCount.has(targetId)) {
      return;
    }
    incomingCount.set(targetId, (incomingCount.get(targetId) || 0) + 1);
  });

  const noIncomingNode = nodes.find((node) => (incomingCount.get(String(node.id)) || 0) === 0);
  if (noIncomingNode?.id) {
    return String(noIncomingNode.id);
  }

  return String(nodes[0]?.id || sourceFlow?.start_node || sourceFlow?.startNode || '');
};

const normalizeVariableType = (value) => {
  if (Array.isArray(value)) {
    return 'array';
  }
  if (value === null) {
    return 'string';
  }
  switch (typeof value) {
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'object':
      return 'object';
    default:
      return 'string';
  }
};

export const normalizeFlowVariableTypeLabel = (type) => {
  const normalized = String(type || '')
    .trim()
    .toLowerCase();
  if (normalized === 'bool') return 'boolean';
  if (['string', 'number', 'boolean', 'object', 'array', 'cron'].includes(normalized)) {
    return normalized;
  }
  return '';
};

const variableDescriptionImpliesArray = (description) => {
  const text = String(description || '').toLowerCase();
  return text.includes('comma-separated') || /\(\s*array\b/.test(text) || /\barray or\b/.test(text);
};

export const reconcileFlowVariableType = (variable) => {
  const value = variable?.value ?? variable?.default_value ?? variable?.defaultValue;
  const declaredType =
    normalizeFlowVariableTypeLabel(variable?.type) || normalizeVariableType(value);

  if (declaredType === 'object') {
    if (Array.isArray(value)) {
      return 'array';
    }
    if (variableDescriptionImpliesArray(variable?.description)) {
      return 'array';
    }
  }

  return declaredType || 'string';
};

export const normalizeFlowVariableEntry = (variable) => {
  if (!variable || typeof variable !== 'object') {
    return variable;
  }

  const reconciledType = reconcileFlowVariableType(variable);
  const declaredType = normalizeFlowVariableTypeLabel(variable.type);
  if (!declaredType || declaredType === reconciledType) {
    return variable;
  }

  return {
    ...variable,
    type: reconciledType,
  };
};

export const normalizeFlowVariables = (variables) => {
  if (Array.isArray(variables)) {
    const normalizedVariables = variables.map(normalizeFlowVariableEntry);
    return normalizedVariables.every((variable, index) => variable === variables[index])
      ? variables
      : normalizedVariables;
  }

  if (!variables || typeof variables !== 'object') {
    return [];
  }

  return Object.entries(variables).map(([name, value]) =>
    normalizeFlowVariableEntry({
      name,
      type: normalizeVariableType(value),
      mutable: true,
      description: '',
      default_value: value,
    })
  );
};

export const getFlowVariableEffectiveValueFromEntry = (variable) => {
  if (!variable || typeof variable !== 'object') {
    return undefined;
  }

  if (Object.prototype.hasOwnProperty.call(variable, 'value') && variable.value !== undefined) {
    return variable.value;
  }

  if (Object.prototype.hasOwnProperty.call(variable, 'default_value')) {
    return variable.default_value;
  }

  if (Object.prototype.hasOwnProperty.call(variable, 'defaultValue')) {
    return variable.defaultValue;
  }

  return undefined;
};

export const serializeFlowVariablesForBackend = (variables) =>
  normalizeFlowVariables(variables).map((variable) => {
    const effectiveValue = getFlowVariableEffectiveValueFromEntry(variable);
    const next = { ...variable };

    delete next.defaultValue;
    delete next.value;

    if (effectiveValue !== undefined) {
      next.default_value = effectiveValue;
    }

    return next;
  });

/**
 * Accept both top-level flow payloads and wrapped `{ data: flow }` payloads.
 * @param {Object} payload - Raw API response payload or flow object
 * @returns {Object} Unwrapped flow object
 */
export function unwrapFlowResponse(payload) {
  if (!payload || (typeof payload !== 'object' && typeof payload !== 'string')) {
    return payload;
  }

  const isFlowShape = (value) =>
    Boolean(
      value &&
      typeof value === 'object' &&
      (Array.isArray(value.nodes) || Array.isArray(value.connections) || Array.isArray(value.edges))
    );

  const tryParseJsonObject = (value) => {
    if (typeof value !== 'string') {
      return null;
    }
    const trimmed = value.trim();
    if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
      return null;
    }
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  };

  const rootParsedObject = tryParseJsonObject(payload);
  const root = rootParsedObject || payload;

  if (isFlowShape(root)) {
    return root;
  }

  const preferredKeys = [
    'data',
    'flow',
    'definition',
    'flow_definition',
    'flowDefinition',
    'full_definition',
    'fullDefinition',
    'version_data',
    'versionData',
    'item',
    'payload',
  ];
  const queue = [{ value: root, depth: 0 }];
  const visited = new Set();

  while (queue.length > 0) {
    const { value, depth } = queue.shift();
    if (!value || typeof value !== 'object') {
      continue;
    }

    if (visited.has(value)) {
      continue;
    }
    visited.add(value);

    if (isFlowShape(value)) {
      return value;
    }

    if (depth >= 5) {
      continue;
    }

    if (Array.isArray(value)) {
      value.forEach((item) => {
        const parsed = tryParseJsonObject(item);
        if (parsed) {
          queue.push({ value: parsed, depth: depth + 1 });
        } else if (item && typeof item === 'object') {
          queue.push({ value: item, depth: depth + 1 });
        }
      });
      continue;
    }

    preferredKeys.forEach((key) => {
      const nextValue = value[key];
      const parsed = tryParseJsonObject(nextValue);
      if (parsed) {
        queue.push({ value: parsed, depth: depth + 1 });
      } else if (nextValue && typeof nextValue === 'object') {
        queue.push({ value: nextValue, depth: depth + 1 });
      }
    });

    Object.values(value).forEach((nextValue) => {
      const parsed = tryParseJsonObject(nextValue);
      if (parsed) {
        queue.push({ value: parsed, depth: depth + 1 });
      } else if (nextValue && typeof nextValue === 'object') {
        queue.push({ value: nextValue, depth: depth + 1 });
      }
    });
  }

  return root;
}

const getFlowVariableEffectiveValue = (variables, name) => {
  const variable = variables.find((item) => item?.name === name);
  if (!variable) return null;

  const raw = getFlowVariableEffectiveValueFromEntry(variable);
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed || null;
  }

  return raw;
};

const flowHasVariable = (variables, name) => variables.some((item) => item?.name === name);

/**
 * When hr_cron_expression / hr_cron_timezone flow variables are present, copy their
 * effective values into schedule triggers and cron nodes so RefreshCronSchedule
 * registers the updated expression after save.
 * @param {Object} payload - Backend-ready flow payload
 * @returns {Object} Payload with synced schedule config
 */
export const syncScheduleConfigFromVariables = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return payload;
  }

  const variables = Array.isArray(payload.variables) ? payload.variables : [];
  const hasCronExpressionVar = flowHasVariable(variables, 'hr_cron_expression');
  const hasCronTimezoneVar = flowHasVariable(variables, 'hr_cron_timezone');

  if (!hasCronExpressionVar && !hasCronTimezoneVar) {
    return payload;
  }

  const cronExpression = hasCronExpressionVar
    ? getFlowVariableEffectiveValue(variables, 'hr_cron_expression')
    : null;
  const cronTimezone = hasCronTimezoneVar
    ? getFlowVariableEffectiveValue(variables, 'hr_cron_timezone')
    : null;

  const next = { ...payload };

  if (Array.isArray(next.triggers)) {
    next.triggers = next.triggers.map((trigger) => {
      if (!trigger || trigger.type !== 'schedule') {
        return trigger;
      }
      const config = { ...(trigger.config || {}) };
      if (cronExpression) {
        config.cron_expression = cronExpression;
      }
      if (cronTimezone) {
        config.timezone = cronTimezone;
      }
      return { ...trigger, config };
    });
  }

  if (Array.isArray(next.nodes)) {
    next.nodes = next.nodes.map((node) => {
      if (!node || node.type !== 'cron') {
        return node;
      }
      const config = { ...(node.config || {}) };
      if (cronExpression) {
        config.cron_expression = cronExpression;
      }
      if (cronTimezone) {
        config.timezone = cronTimezone;
      }
      return { ...node, config };
    });
  }

  return next;
};

/**
 * Build a backend-compatible flow payload from React Flow state.
 * @param {Object} params
 * @param {Array} params.nodes
 * @param {Array} params.edges
 * @param {Object} params.flowMetadata
 * @param {Object|null} params.sourceFlow - Original backend flow used for preserving unknown fields
 * @returns {Object} Backend-ready flow payload
 */
export function buildBackendFlowPayload({ nodes, edges, flowMetadata = {}, sourceFlow = null }) {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeEdges = Array.isArray(edges) ? edges : [];
  const source = unwrapFlowResponse(sourceFlow);
  const sourceFlowClone = source && typeof source === 'object' ? deepClone(source) : null;
  const currentNodesById = new Map(safeNodes.map((node) => [String(node.id), node]));
  const sourceNodes = Array.isArray(sourceFlowClone?.nodes) ? sourceFlowClone.nodes : [];
  const sourceConnections = Array.isArray(sourceFlowClone?.connections)
    ? sourceFlowClone.connections
    : Array.isArray(sourceFlowClone?.edges)
      ? sourceFlowClone.edges
      : [];
  const sourceNodesById = new Map(sourceNodes.map((node) => [String(node.id), node]));
  const sourceConnectionsById = new Map();
  const sourceConnectionsByPair = new Map();

  sourceConnections.forEach((connection) => {
    const normalized = getNormalizedConnectionShape(connection);
    if (normalized.id) {
      sourceConnectionsById.set(String(normalized.id), connection);
    }
    const pairKey = `${normalized.source}::${normalized.target}`;
    if (!sourceConnectionsByPair.has(pairKey)) {
      sourceConnectionsByPair.set(pairKey, []);
    }
    sourceConnectionsByPair.get(pairKey).push(connection);
  });

  sourceNodes.forEach((node) => {
    const nodeId = String(node?.id || '');
    if (nodeId && !currentNodesById.has(nodeId)) {
      currentNodesById.set(nodeId, node);
    }
  });

  const startNodeId = getStartNodeId(safeNodes, safeEdges, sourceFlowClone);

  const serializedNodes = safeNodes.map((node) => {
    const nodeId = String(node.id);
    const sourceNode = sourceNodesById.get(nodeId) || {};
    const resolvedPosition = getResolvedNodePosition(node, sourceNode);
    const isStarter =
      typeof node?.data?.isStarter === 'boolean'
        ? node.data.isStarter
        : Boolean(sourceNode?.ui?.isStarter);
    const isTerminal =
      typeof node?.data?.isTerminal === 'boolean'
        ? node.data.isTerminal
        : Boolean(sourceNode?.ui?.isTerminal);
    const showSourceHandle =
      typeof node?.data?.showSourceHandle === 'boolean'
        ? node.data.showSourceHandle
        : sourceNode?.ui?.showSourceHandle !== false;
    const showTargetHandle =
      typeof node?.data?.showTargetHandle === 'boolean'
        ? node.data.showTargetHandle
        : sourceNode?.ui?.showTargetHandle !== false;

    const payloadNode = {
      ...sourceNode,
      id: nodeId,
      type: node?.data?.nodeType || sourceNode.type || node.type || 'unknown',
      name:
        (typeof node?.data?.label === 'string' && node.data.label.trim()) ||
        sourceNode.name ||
        'Untitled Node',
      description:
        typeof node?.data?.description === 'string'
          ? node.data.description
          : sourceNode.description || '',
      position: resolvedPosition,
      config: node?.data?.config ?? sourceNode.config ?? {},
      inputs: node?.data?.inputs ?? sourceNode.inputs ?? {},
      outputs: node?.data?.outputs ?? sourceNode.outputs ?? {},
      dependencies: getNodeDependencies(nodeId, safeEdges),
      ui: {
        ...(sourceNode?.ui && typeof sourceNode.ui === 'object' ? sourceNode.ui : {}),
        isStarter,
        isTerminal,
        showSourceHandle,
        showTargetHandle,
      },
    };

    if (typeof payloadNode.enabled !== 'boolean') {
      payloadNode.enabled = true;
    }

    delete payloadNode.executionDetails;

    return payloadNode;
  });

  const serializedConnections = safeEdges.map((edge, index) => {
    const edgeId = String(edge?.id || `conn_${index + 1}`);
    const sourceNodeId = String(edge?.source || '');
    const targetNodeId = String(edge?.target || '');
    const pairKey = `${sourceNodeId}::${targetNodeId}`;
    const pairMatches = sourceConnectionsByPair.get(pairKey) || [];
    const sourceConnection = sourceConnectionsById.get(edgeId) || pairMatches.shift() || {};
    const resolvedHandles = resolveConnectionHandles(
      {
        ...edge,
        source: sourceNodeId,
        target: targetNodeId,
      },
      currentNodesById
    );
    const sourceHandle = resolvedHandles.sourceHandle;
    const targetHandle = resolvedHandles.targetHandle;
    const edgeMappings = Array.isArray(edge?.data?.mappings) ? edge.data.mappings : undefined;
    const nextData = {
      ...(sourceConnection?.data && typeof sourceConnection.data === 'object'
        ? sourceConnection.data
        : {}),
      ...(edgeMappings ? { mappings: edgeMappings } : {}),
    };

    if (edge?.data?.status) {
      nextData.status = edge.data.status;
    }

    const payloadConnection = {
      ...sourceConnection,
      id: edgeId,
      source: sourceNodeId,
      target: targetNodeId,
      source_node: sourceNodeId,
      target_node: targetNodeId,
      sourceHandle: sourceHandle || 'source',
      targetHandle: targetHandle || 'target',
      source_port: sourceHandle || 'source',
      target_port: targetHandle || 'target',
      data: nextData,
    };

    if (edgeMappings) {
      payloadConnection.mappings = edgeMappings;
    }

    delete payloadConnection.type;
    delete payloadConnection.animated;
    delete payloadConnection.style;
    delete payloadConnection.markerEnd;
    delete payloadConnection.selected;

    return payloadConnection;
  });

  const payload = {
    ...(sourceFlowClone && typeof sourceFlowClone === 'object' ? sourceFlowClone : {}),
    ...(flowMetadata?.id ? { id: flowMetadata.id } : {}),
    name: flowMetadata?.name || sourceFlowClone?.name || 'Untitled Flow',
    description:
      typeof flowMetadata?.description === 'string'
        ? flowMetadata.description
        : sourceFlowClone?.description || '',
    version: flowMetadata?.version || sourceFlowClone?.version || '1',
    start_node: startNodeId || sourceFlowClone?.start_node || sourceFlowClone?.startNode || '',
    nodes: serializedNodes,
    connections: serializedConnections,
    variables:
      flowMetadata && Object.prototype.hasOwnProperty.call(flowMetadata, 'variables')
        ? flowMetadata.variables
        : sourceFlowClone?.variables,
  };

  payload.variables = prepareFlowVariablesForBackend(
    serializeFlowVariablesForBackend(payload.variables),
    { syncDefaultValue: false }
  );

  delete payload.startNode;
  delete payload.edges;
  delete payload.createdAt;
  delete payload.updatedAt;
  delete payload.executionGraph;
  delete payload.executionResults;

  return syncScheduleConfigFromVariables(payload);
}

/**
 * Build a node object with the given type and position
 * @param {string} type - The node type
 * @param {Object} position - The position {x, y}
 * @param {Object} overrides - Optional overrides for the node
 * @returns {Object} The node object
 */
export function buildNode(type, position, overrides = {}) {
  let definition = NODE_LIBRARY_MAP[type];

  // Handle dynamic tool nodes that aren't in NODE_LIBRARY_MAP
  if (!definition && type.startsWith('tool_')) {
    const toolName = type.replace('tool_', '');
    definition = {
      label: overrides.data?.toolLabel || toolName,
      icon: IconTool,
      nodeType: type,
      description: overrides.data?.toolDescription || 'Discovery tool node',
      isStarter: false,
      isTerminal: false,
      category: 'Tools',
    };
  }

  // Handle dynamic vault nodes that aren't in NODE_LIBRARY_MAP
  if (!definition && type.startsWith('vault_')) {
    const vaultKey = type.replace('vault_', '');
    definition = {
      label: overrides.data?.vaultKey || vaultKey,
      icon: IconLock,
      nodeType: type,
      description: overrides.data?.vaultDescription || 'Vault secret node',
      isStarter: false,
      isTerminal: false,
      category: 'Vaults',
    };
  }

  // Handle dynamic storage nodes that aren't in NODE_LIBRARY_MAP
  if (!definition && type.startsWith('knowledgeHub_')) {
    const knowledgeHubId = type.replace('knowledgeHub_', '');
    definition = {
      label: overrides.data?.knowledgeHubName || knowledgeHubId,
      icon: IconDatabase,
      nodeType: type,
      description: overrides.data?.knowledgeHubDescription || 'Vector database node',
      isStarter: false,
      isTerminal: false,
      category: 'Knowledge Hub',
    };
  }

  if (!definition) {
    // Create a default definition for unknown node types
    // This allows new node types to be added without updating NODE_LIBRARY_MAP
    const formattedLabel = type
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');

    definition = {
      label: overrides.data?.label || formattedLabel,
      icon: overrides.data?.icon || IconBook2,
      nodeType: type,
      description: overrides.data?.description || `${formattedLabel} node`,
      isStarter: false,
      isTerminal: false,
      category: 'Custom',
    };
  }

  // Initialize default inputs and outputs based on node type
  const defaultInputs = {};
  const defaultOutputs = {};

  // Common output for most nodes
  if (!definition.isTerminal) {
    defaultOutputs.result = {
      type: 'string',
      description: 'Main output result from this node',
      value: null,
    };
  }

  // Common input for most nodes (except starter nodes and nodes with specific inputs)
  if (!definition.isStarter && type !== 'agent' && type !== 'calculation') {
    defaultInputs.input_data = {
      type: 'string',
      required: false,
      default: '',
      description: 'Input data for processing',
      source: 'user',
      value: null,
    };
  }

  // Node-specific defaults
  if (type === 'calculation') {
    defaultInputs.operand_a = {
      type: 'number',
      required: true,
      description: 'First operand',
      source: 'user',
      value: 0,
    };
    defaultInputs.operand_b = {
      type: 'number',
      required: true,
      description: 'Second operand',
      source: 'user',
      value: 0,
    };
    defaultOutputs.result = {
      type: 'number',
      description: 'Calculation result',
      value: null,
    };
  }

  if (type === 'agent') {
    // Agent nodes start with no default inputs - users add custom inputs as needed
    defaultOutputs.response = {
      type: 'string',
      description: 'Agent response',
      value: null,
    };
  }

  return {
    id: overrides.id || generateId(type),
    type: 'base-node',
    position,
    data: {
      label: definition.label,
      icon: definition.icon,
      nodeType: type,
      description: definition.description,
      isStarter: Boolean(definition.isStarter),
      isTerminal: Boolean(definition.isTerminal),
      showSourceHandle: !definition.isTerminal,
      showTargetHandle: !definition.isStarter,
      status: 'Idle',
      inputs: defaultInputs,
      outputs: defaultOutputs,
      config: {},
      dependencies: [],
      ...overrides.data,
    },
    dragHandle: '.flow-node__body',
    ...overrides.rest,
  };
}

/**
 * Convert backend flow JSON (like scenario_1_sequential) to React Flow format
 * @param {Object} backendFlow - Flow from backend with full structure
 * @returns {Object} Flow with nodes and edges for React Flow
 */
export function convertBackendFlowToReactFlow(backendFlow) {
  if (!backendFlow || !Array.isArray(backendFlow.nodes)) {
    throw new Error('Invalid backend flow: missing nodes array');
  }

  const normalizedConnections = getNormalizedBackendConnections(backendFlow);
  const nodeIds = new Set(backendFlow.nodes.map((node) => node.id));

  const incomingCount = new Map();
  const outgoingCount = new Map();

  backendFlow.nodes.forEach((node) => {
    incomingCount.set(node.id, 0);
    outgoingCount.set(node.id, 0);
  });

  normalizedConnections.forEach((connection) => {
    if (!nodeIds.has(connection.source) || !nodeIds.has(connection.target)) {
      return;
    }

    outgoingCount.set(connection.source, (outgoingCount.get(connection.source) || 0) + 1);
    incomingCount.set(connection.target, (incomingCount.get(connection.target) || 0) + 1);
  });

  const startNodeId =
    backendFlow.start_node ||
    backendFlow.startNode ||
    backendFlow.nodes.find((node) => (incomingCount.get(node.id) || 0) === 0)?.id ||
    backendFlow.nodes[0]?.id;

  const preparedNodes = backendFlow.nodes.map((backendNode) => {
    const x =
      typeof backendNode?.position?.x === 'number'
        ? backendNode.position.x
        : typeof backendNode?.x === 'number'
          ? backendNode.x
          : 0;
    const y =
      typeof backendNode?.position?.y === 'number'
        ? backendNode.position.y
        : typeof backendNode?.y === 'number'
          ? backendNode.y
          : 0;

    return {
      backendNode,
      position: { x, y },
      needsAutoPosition: false,
    };
  });

  const uniqueXPositions = new Set(preparedNodes.map((node) => Math.round(node.position.x)));
  const shouldAutoLayoutSingleColumn =
    preparedNodes.length > 2 &&
    uniqueXPositions.size === 1 &&
    Number.isFinite(preparedNodes[0]?.position?.x);
  const minY = Math.min(...preparedNodes.map((node) => node.position.y));
  const maxY = Math.max(...preparedNodes.map((node) => node.position.y));
  const shouldAutoWrapSingleRow =
    preparedNodes.length > WRAP_AFTER_COLUMNS &&
    Number.isFinite(minY) &&
    Number.isFinite(maxY) &&
    maxY - minY <= 40;

  const normalizedPreparedNodes = preparedNodes.map((node) => ({
    ...node,
    needsAutoPosition:
      shouldAutoWrapSingleRow ||
      shouldAutoLayoutSingleColumn ||
      (node.position.x === 0 && node.position.y === 0),
  }));

  const nodesWithoutAutoPosition = normalizedPreparedNodes.filter(
    (node) => !node.needsAutoPosition
  );
  const autoPositionStartX =
    nodesWithoutAutoPosition.length > 0
      ? Math.max(...nodesWithoutAutoPosition.map((node) => node.position.x)) +
        MIN_HORIZONTAL_NODE_GAP
      : 100;
  const autoPositionStartY =
    nodesWithoutAutoPosition[0]?.position?.y ?? (shouldAutoWrapSingleRow ? 80 : 120);

  const autoPositions = getHorizontalAutoPositions({
    nodes: backendFlow.nodes,
    connections: normalizedConnections,
    fallbackNodeIds: normalizedPreparedNodes
      .filter((node) => node.needsAutoPosition)
      .map((node) => node.backendNode.id),
    startNodeId,
    startX: autoPositionStartX,
    y: autoPositionStartY,
    columnGap: MIN_HORIZONTAL_NODE_GAP,
    rowGap: WRAP_ROW_GAP,
    wrapAfter: shouldAutoWrapSingleRow ? WRAP_AFTER_COLUMNS : Number.POSITIVE_INFINITY,
    serpentineWrap: shouldAutoWrapSingleRow,
  });

  // Convert nodes
  const reactFlowNodes = normalizedPreparedNodes.map(
    ({ backendNode, position, needsAutoPosition }) => {
      const fallbackPosition = autoPositions.get(backendNode.id);
      const resolvedPosition = needsAutoPosition && fallbackPosition ? fallbackPosition : position;
      const isStarter = backendNode.ui?.isStarter ?? backendNode.id === startNodeId;
      const isTerminal =
        backendNode.ui?.isTerminal ?? (outgoingCount.get(backendNode.id) || 0) === 0;

      return {
        id: backendNode.id,
        type: 'base-node',
        position: resolvedPosition,
        data: {
          label: backendNode.name || 'Untitled',
          nodeType: backendNode.type,
          description: backendNode.description || '',
          icon: getIconForNodeType(backendNode.type),

          // Input/Output configuration
          inputs: backendNode.inputs || {},
          outputs: backendNode.outputs || {},
          config: backendNode.config || {},
          dependencies: backendNode.dependencies || [],

          // Execution state
          status: backendNode.execution?.status === 'completed' ? 'Completed' : 'Idle',

          // UI properties
          isStarter,
          isTerminal,
          showSourceHandle: backendNode.ui?.showSourceHandle ?? !isTerminal,
          showTargetHandle: backendNode.ui?.showTargetHandle ?? !isStarter,
        },
        dragHandle: '.flow-node__body',
      };
    }
  );

  // Convert connections/edges
  const reactFlowEdges = normalizedConnections.map((connection) => {
    const edge = {
      id: connection.id || generateId('edge'),
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle,
      targetHandle: connection.targetHandle,
      type: 'addable-edge',
      animated: false,
      data: {
        label: getConnectionLabel(connection),
        mappings: connection.data?.mappings || connection.mappings || [],
        status: connection.data?.status || 'idle',
      },
    };

    return edge;
  });

  return {
    nodes: reactFlowNodes,
    edges: reactFlowEdges,
    name: backendFlow.name || 'Imported Flow',
    description: backendFlow.description || '',
    version: backendFlow.version || '1',
  };
}

function getNormalizedBackendConnections(backendFlow) {
  const connectionsSource = backendFlow.connections || backendFlow.edges || [];
  const nodeLookup = new Map(
    (Array.isArray(backendFlow.nodes) ? backendFlow.nodes : []).map((node) => [
      String(node.id),
      node,
    ])
  );

  if (!Array.isArray(connectionsSource)) {
    return [];
  }

  return connectionsSource
    .map((connection) => {
      const normalizedConnection = {
        ...connection,
        source: connection.source || connection.source_node,
        target: connection.target || connection.target_node,
      };
      const resolvedHandles = resolveConnectionHandles(normalizedConnection, nodeLookup);

      return {
        ...normalizedConnection,
        sourceHandle: resolvedHandles.sourceHandle,
        targetHandle: resolvedHandles.targetHandle,
      };
    })
    .filter((connection) => connection.source && connection.target);
}

function normalizeHandlePort(port, direction) {
  if (typeof port !== 'string' || !port.trim()) {
    return direction;
  }

  const normalized = port.trim().toLowerCase();

  if (direction === 'source') {
    if (['source', 'output', 'out', 'right'].includes(normalized)) {
      return 'source';
    }
    return normalized;
  }

  if (['target', 'input', 'in', 'left'].includes(normalized)) {
    return 'target';
  }
  return normalized;
}

function getHorizontalAutoPositions({
  nodes,
  connections,
  fallbackNodeIds,
  startNodeId,
  startX,
  y,
  columnGap = MIN_HORIZONTAL_NODE_GAP,
  rowGap = WRAP_ROW_GAP,
  wrapAfter = Number.POSITIVE_INFINITY,
  serpentineWrap = false,
}) {
  const autoPositions = new Map();

  if (!fallbackNodeIds.length) {
    return autoPositions;
  }

  const adjacencyList = new Map();
  nodes.forEach((node) => {
    adjacencyList.set(node.id, []);
  });

  connections.forEach((connection) => {
    if (adjacencyList.has(connection.source)) {
      adjacencyList.get(connection.source).push(connection.target);
    }
  });

  const fallbackNodeSet = new Set(fallbackNodeIds);
  const orderedFallbackNodes = [];
  const orderedFallbackNodeSet = new Set();
  const queue = [];
  const visited = new Set();

  if (startNodeId) {
    queue.push(startNodeId);
    visited.add(startNodeId);
  }

  while (queue.length > 0) {
    const currentNodeId = queue.shift();

    if (fallbackNodeSet.has(currentNodeId) && !orderedFallbackNodeSet.has(currentNodeId)) {
      orderedFallbackNodes.push(currentNodeId);
      orderedFallbackNodeSet.add(currentNodeId);
    }

    const children = adjacencyList.get(currentNodeId) || [];
    children.forEach((childNodeId) => {
      if (!visited.has(childNodeId)) {
        visited.add(childNodeId);
        queue.push(childNodeId);
      }
    });
  }

  nodes.forEach((node) => {
    if (fallbackNodeSet.has(node.id) && !orderedFallbackNodeSet.has(node.id)) {
      orderedFallbackNodes.push(node.id);
      orderedFallbackNodeSet.add(node.id);
    }
  });

  orderedFallbackNodes.forEach((nodeId, index) => {
    const shouldWrap = Number.isFinite(wrapAfter) && wrapAfter > 0;
    const row = shouldWrap ? Math.floor(index / wrapAfter) : 0;
    const column = shouldWrap ? index % wrapAfter : index;
    const visualColumn =
      serpentineWrap && shouldWrap && row % 2 === 1 ? wrapAfter - 1 - column : column;

    autoPositions.set(nodeId, {
      x: startX + visualColumn * columnGap,
      y: y + row * rowGap,
    });
  });

  return autoPositions;
}

/**
 * Get icon component for a node type
 * @param {string} nodeType - The node type
 * @returns {Object} Icon component
 */
function getIconForNodeType(nodeType) {
  if (nodeType.startsWith('tool_')) return IconTool;
  if (nodeType.startsWith('vault_')) return IconLock;
  if (nodeType.startsWith('knowledgeHub_')) return IconDatabase;

  const nodeDefinition = NODE_LIBRARY_MAP[nodeType];
  return nodeDefinition?.icon || null;
}

/**
 * Create the default flow with initial nodes and edges
 * @returns {Object} The default flow {nodes, edges, name, description, version}
 */
export function createDefaultFlow() {
  return {
    nodes: [],
    edges: [],
    name: 'New Flow',
    description: 'Start building your flow',
    version: '1',
  };
}

export const defaultEdgeOptions = {
  type: 'addable-edge',
  style: { stroke: 'var(--flow-edge-color)', strokeWidth: 2 },
  markerEnd: {
    type: MarkerType.ArrowClosed,
    color: 'var(--flow-edge-color)',
    width: 16,
    height: 16,
  },
};

/**
 * Validate a connection between nodes
 * @param {Object} connection - The connection to validate
 * @param {Array} nodes - The current nodes
 * @param {Array} edges - The current edges
 * @returns {boolean|string} true if valid, error type string otherwise
 */
export function validateConnection(connection, nodes, edges) {
  const { source, target, sourceHandle = 'source', targetHandle = 'target' } = connection;

  if (!source || !target) {
    return 'missing';
  }

  if (source === target) {
    return 'self';
  }

  const sourceNode = nodes.find((node) => node.id === source);
  const targetNode = nodes.find((node) => node.id === target);

  if (sourceNode?.data?.isTerminal) {
    return 'terminal';
  }

  if (targetNode?.data?.isStarter) {
    return 'starter';
  }

  const sourceNodeType = String(sourceNode?.data?.nodeType || '')
    .trim()
    .toLowerCase();
  const isExclusiveBranchHandle =
    (sourceNodeType === 'if_else' && ['true', 'false'].includes(sourceHandle)) ||
    (sourceNodeType === 'human_approval' && ['approved', 'rejected'].includes(sourceHandle));

  if (isExclusiveBranchHandle) {
    const existingBranchMapping = edges.some(
      (edge) =>
        edge.source === source &&
        (edge.sourceHandle || 'source') === sourceHandle &&
        edge.target !== target
    );

    if (existingBranchMapping) {
      return 'branch-occupied';
    }
  }

  const duplicateEdge = edges.some(
    (edge) =>
      edge.source === source &&
      edge.target === target &&
      (edge.sourceHandle || 'source') === sourceHandle &&
      (edge.targetHandle || 'target') === targetHandle
  );

  if (duplicateEdge) {
    return 'duplicate';
  }

  return true;
}

/**
 * Analyze flow dependencies and execution order
 * @param {Array} nodes - The nodes to analyze
 * @param {Array} edges - The edges representing connections
 * @returns {Object} Dependency analysis with execution order and parallel groups
 */
export function analyzeDependencies(nodes, edges) {
  // Build adjacency list and in-degree map
  const adjacencyList = new Map();
  const inDegree = new Map();
  const dependencies = new Map();

  // Initialize
  nodes.forEach((node) => {
    adjacencyList.set(node.id, []);
    inDegree.set(node.id, 0);
    dependencies.set(node.id, []);
  });

  // Build graph
  edges.forEach((edge) => {
    if (!adjacencyList.has(edge.source) || !inDegree.has(edge.target)) {
      return;
    }

    adjacencyList.get(edge.source).push(edge.target);
    inDegree.set(edge.target, inDegree.get(edge.target) + 1);
    dependencies.get(edge.target).push(edge.source);
  });

  // Topological sort using Kahn's algorithm
  const executionOrder = [];
  const parallelGroups = [];
  const queue = [];
  const levels = new Map();

  // Find all nodes with no dependencies (level 0)
  nodes.forEach((node) => {
    if (inDegree.get(node.id) === 0) {
      queue.push({ id: node.id, level: 0 });
      levels.set(node.id, 0);
    }
  });

  let currentLevel = 0;
  let maxLevel = 0;

  while (queue.length > 0) {
    // Get all nodes at current level
    const currentLevelNodes = queue.filter((item) => item.level === currentLevel);

    if (currentLevelNodes.length === 0) {
      currentLevel++;
      continue;
    }

    // Add nodes at this level to parallel group
    const parallelNodeIds = currentLevelNodes.map((item) => item.id);
    if (parallelNodeIds.length > 0) {
      parallelGroups.push({
        level: currentLevel,
        nodes: parallelNodeIds,
        canRunInParallel: parallelNodeIds.length > 1,
      });
    }

    // Process nodes at current level
    currentLevelNodes.forEach((item) => {
      executionOrder.push(item.id);
      const index = queue.indexOf(item);
      queue.splice(index, 1);

      // Add children to queue
      const children = adjacencyList.get(item.id) || [];
      children.forEach((childId) => {
        const childInDegree = inDegree.get(childId) - 1;
        inDegree.set(childId, childInDegree);

        if (childInDegree === 0) {
          const childLevel = item.level + 1;
          queue.push({ id: childId, level: childLevel });
          levels.set(childId, childLevel);
          maxLevel = Math.max(maxLevel, childLevel);
        }
      });
    });
  }

  // Find critical path (longest path through the graph)
  const criticalPath = findCriticalPath(nodes, edges, levels);
  const unresolvedNodeIds = nodes
    .map((node) => node.id)
    .filter((nodeId) => !executionOrder.includes(nodeId));

  return {
    executionOrder,
    parallelGroups,
    criticalPath,
    dependencies: Object.fromEntries(dependencies),
    levels: Object.fromEntries(levels),
    maxLevel,
    hasCycle: unresolvedNodeIds.length > 0,
    unresolvedNodeIds,
  };
}

const ARITHMETIC_TOKEN_PATTERN = /\s*(\*\*|[()+\-*/%]|\d*\.?\d+(?:[eE][+-]?\d+)?)\s*/y;

const tokenizeArithmeticExpression = (expression) => {
  const tokens = [];
  ARITHMETIC_TOKEN_PATTERN.lastIndex = 0;

  while (ARITHMETIC_TOKEN_PATTERN.lastIndex < expression.length) {
    const match = ARITHMETIC_TOKEN_PATTERN.exec(expression);
    if (!match) {
      const invalidToken = expression
        .slice(ARITHMETIC_TOKEN_PATTERN.lastIndex)
        .trim()
        .split(/\s+/)[0];
      throw new Error(`Unsupported token "${invalidToken}"`);
    }
    tokens.push(match[1]);
  }

  return tokens;
};

/**
 * Evaluate a math-only expression without executing arbitrary JavaScript.
 * Supported operators: +, -, *, /, %, ** and parentheses.
 *
 * @param {string} expression - Arithmetic expression to evaluate
 * @returns {number} Evaluated numeric result
 */
export function evaluateFormulaExpression(expression) {
  const normalized = String(expression ?? '').trim();
  if (!normalized) {
    throw new Error('Formula is empty');
  }

  const tokens = tokenizeArithmeticExpression(normalized);
  let cursor = 0;

  const peek = () => tokens[cursor];
  const consume = () => tokens[cursor++];

  const parseExpression = () => {
    let value = parseTerm();

    while (peek() === '+' || peek() === '-') {
      const operator = consume();
      const nextValue = parseTerm();
      value = operator === '+' ? value + nextValue : value - nextValue;
    }

    return value;
  };

  const parseTerm = () => {
    let value = parsePower();

    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const operator = consume();
      const nextValue = parsePower();

      if (operator === '*') value *= nextValue;
      if (operator === '/') value /= nextValue;
      if (operator === '%') value %= nextValue;
    }

    return value;
  };

  const parsePower = () => {
    const value = parseUnary();
    if (peek() === '**') {
      consume();
      const exponent = parsePower();
      return value ** exponent;
    }
    return value;
  };

  const parseUnary = () => {
    if (peek() === '+' || peek() === '-') {
      const operator = consume();
      const nextValue = parseUnary();
      return operator === '-' ? -nextValue : nextValue;
    }

    return parsePrimary();
  };

  const parsePrimary = () => {
    const token = peek();

    if (token === '(') {
      consume();
      const value = parseExpression();
      if (peek() !== ')') {
        throw new Error('Unbalanced parentheses');
      }
      consume();
      return value;
    }

    if (!token) {
      throw new Error('Unexpected end of formula');
    }

    const parsedNumber = Number(token);
    if (!Number.isFinite(parsedNumber)) {
      throw new Error(`Invalid numeric token "${token}"`);
    }

    consume();
    return parsedNumber;
  };

  const result = parseExpression();
  if (cursor < tokens.length) {
    throw new Error(`Unexpected token "${tokens[cursor]}"`);
  }
  if (!Number.isFinite(result)) {
    throw new Error('Formula result is not a finite number');
  }

  return result;
}

/**
 * Find the critical path through the flow graph
 * @param {Array} nodes - The nodes
 * @param {Array} edges - The edges
 * @param {Map} levels - Node levels from topological sort
 * @returns {Array} Node IDs in critical path
 */
function findCriticalPath(nodes, edges, levels) {
  const path = [];

  // Start from the highest level node
  let maxLevel = 0;
  let currentNode = null;

  nodes.forEach((node) => {
    const level = levels.get(node.id) || 0;
    if (level > maxLevel) {
      maxLevel = level;
      currentNode = node.id;
    }
  });

  if (!currentNode) return path;

  // Trace back through dependencies
  path.unshift(currentNode);
  let currentLevel = maxLevel;

  while (currentLevel > 0) {
    const incomingEdges = edges.filter((edge) => edge.target === currentNode);

    if (incomingEdges.length === 0) break;

    // Pick the source with the highest level (longest path)
    let nextNode = null;
    let nextLevel = -1;

    incomingEdges.forEach((edge) => {
      const sourceLevel = levels.get(edge.source) || 0;
      if (sourceLevel > nextLevel) {
        nextLevel = sourceLevel;
        nextNode = edge.source;
      }
    });

    if (nextNode) {
      path.unshift(nextNode);
      currentNode = nextNode;
      currentLevel = nextLevel;
    } else {
      break;
    }
  }

  return path;
}

/**
 * Serialize a flow to comprehensive JSON string
 * @param {Array} nodes - The nodes to serialize
 * @param {Array} edges - The edges to serialize
 * @param {Object} metadata - Optional flow metadata
 * @returns {string} JSON string representation
 */
export function serializeFlow(nodes, edges, metadata = {}) {
  // Analyze dependencies
  const analysis = analyzeDependencies(nodes, edges);

  // Prepare nodes with full structure
  const serializableNodes = nodes.map((node) => {
    const nodeDependencies = analysis.dependencies[node.id] || [];

    return {
      id: node.id,
      type: node.data?.nodeType || node.type,
      name: node.data?.label || 'Untitled Node',
      description: node.data?.description || '',
      position: node.position,

      // Configuration
      config: node.data?.config || {},

      // Inputs
      inputs: node.data?.inputs || {},

      // Outputs
      outputs: node.data?.outputs || {},

      // Dependencies
      dependencies: nodeDependencies,

      // Execution metadata
      execution: node.data?.execution || {
        status: 'idle',
        startTime: null,
        endTime: null,
        duration: null,
        error: null,
        retryCount: 0,
      },

      // UI data
      ui: {
        isStarter: node.data?.isStarter || false,
        isTerminal: node.data?.isTerminal || false,
        showSourceHandle: node.data?.showSourceHandle !== false,
        showTargetHandle: node.data?.showTargetHandle !== false,
      },
    };
  });

  // Prepare edges with data mappings
  const serializableEdges = edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle || 'source',
    targetHandle: edge.targetHandle || 'target',
    type: edge.type || 'default',
    label: edge.label || '',
    data: {
      mappings: edge.data?.mappings || [],
      status: edge.data?.status || 'idle',
    },
  }));

  // Build complete flow structure
  const flowData = {
    ...(metadata?.id ? { id: metadata.id } : {}),
    name: metadata.name || 'Untitled Flow',
    description: metadata.description || '',
    version: metadata.version || '1',
    createdAt: metadata.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),

    // Execution configuration
    execution: {
      mode: 'graph',
      timeout: 300000,
      retryPolicy: {
        enabled: true,
        maxRetries: 3,
        backoff: 'exponential',
      },
    },

    // Nodes and connections
    nodes: serializableNodes,
    connections: serializableEdges,

    // Execution graph analysis
    executionGraph: {
      executionOrder: analysis.executionOrder,
      parallelGroups: analysis.parallelGroups,
      criticalPath: analysis.criticalPath,
      estimatedDuration: null, // Can be calculated based on node timeouts
    },

    // Global variables
    variables: metadata.variables || {},

    // Execution results (populated after execution)
    executionResults: null,
  };

  return JSON.stringify(flowData, null, 2);
}

/**
 * Load a flow from JSON payload
 * @param {string|Object} payload - The JSON payload to load
 * @returns {Object|null} The loaded flow or null
 */
export function loadFlow(payload) {
  if (!payload) {
    return null;
  }

  try {
    const data = typeof payload === 'string' ? JSON.parse(payload) : payload;

    // Handle both old and new format
    const nodesData = data.nodes || [];
    const edgesData = data.connections || data.edges || [];

    const nodes = (Array.isArray(nodesData) ? nodesData : []).map((node) => {
      const nodeType = node?.type || node?.data?.nodeType;
      const definition = NODE_LIBRARY_MAP[nodeType] || {};

      // Handle new format with detailed structure
      if (node.inputs || node.outputs || node.config) {
        return {
          id: node.id,
          type: 'base-node',
          position: node.position || { x: 0, y: 0 },
          dragHandle: '.flow-node__body',
          data: {
            nodeType,
            icon: definition.icon,
            label: node.name || node.label || definition.label || 'Node',
            description: node.description || definition.description || '',

            // New structure fields
            inputs: node.inputs || {},
            outputs: node.outputs || {},
            config: node.config || {},
            dependencies: node.dependencies || [],
            execution: node.execution || {
              status: 'idle',
              startTime: null,
              endTime: null,
              duration: null,
              error: null,
              retryCount: 0,
            },

            // UI fields
            showSourceHandle: node.ui?.showSourceHandle !== false,
            showTargetHandle: node.ui?.showTargetHandle !== false,
            isStarter: node.ui?.isStarter || definition.isStarter || false,
            isTerminal: node.ui?.isTerminal || definition.isTerminal || false,
            status: node.execution?.status || 'Idle',
          },
        };
      }

      // Handle old format (backward compatibility)
      return {
        ...node,
        type: 'base-node',
        dragHandle: '.flow-node__body',
        data: {
          ...node.data,
          nodeType,
          icon: definition.icon,
          label: node.data?.label || definition.label || 'Node',
          description: node.data?.description || definition.description,
          showSourceHandle:
            typeof node.data?.showSourceHandle === 'boolean'
              ? node.data.showSourceHandle
              : !definition.isTerminal,
          showTargetHandle:
            typeof node.data?.showTargetHandle === 'boolean'
              ? node.data.showTargetHandle
              : !definition.isStarter,
          isStarter: node.data?.isStarter ?? Boolean(definition.isStarter),
          isTerminal: node.data?.isTerminal ?? Boolean(definition.isTerminal),
          status: node.data?.status || 'Idle',

          // Initialize new fields if not present
          inputs: node.data?.inputs || {},
          outputs: node.data?.outputs || {},
          config: node.data?.config || {},
          dependencies: node.data?.dependencies || [],
        },
        position: {
          x: node.position?.x || 0,
          y: node.position?.y || 0,
        },
      };
    });

    const edges = (Array.isArray(edgesData) ? edgesData : []).map((edge) => ({
      ...defaultEdgeOptions,
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle || 'source',
      targetHandle: edge.targetHandle || 'target',
      type: edge.type || 'addable-edge',
      label: edge.label || '',
      data: edge.data || {},
    }));

    return {
      nodes,
      edges,
      metadata: {
        id: data.id,
        name: data.name,
        description: data.description,
        version: data.version,
        variables: data.variables,
        executionGraph: data.executionGraph,
      },
    };
  } catch (error) {
    console.error('Failed to load flow:', error);
    throw new Error('Invalid flow JSON.');
  }
}

/**
 * Derives nodeType and nodeData for a new node based on the palette selection.
 * Shared between handleAddNodeSelection and handleAddBranchSelection.
 *
 * @param {string} type     - Selection type: 'agent' | 'tool' | 'vault' | 'knowledgeHub' | custom
 * @param {object|null} itemData - Palette item metadata
 * @returns {{ nodeType: string, nodeData: object }}
 */
export function buildNodeDataFromSelection(type, itemData = null) {
  if (type === 'agent' && itemData) {
    return {
      nodeType: 'agent',
      nodeData: {
        agentId: itemData.id,
        agentName: itemData.name,
        agentAvatar: itemData.agentAvatar,
      },
    };
  }

  if (type === 'tool' && itemData) {
    return {
      nodeType: `tool_${itemData.value}`,
      nodeData: {
        toolName: itemData.value,
        toolLabel: itemData.label,
        toolDescription: itemData.description,
        icon: IconTool,
      },
    };
  }

  if (type === 'vault' && itemData) {
    return {
      nodeType: `vault_${itemData.key}`,
      nodeData: {
        vaultKey: itemData.key,
        vaultDescription: itemData.description,
        icon: IconLock,
      },
    };
  }

  if (type === 'knowledgeHub' && itemData) {
    return {
      nodeType: `knowledgeHub_${itemData.id}`,
      nodeData: {
        knowledgeHubId: itemData.id,
        knowledgeHubName: itemData.name,
        knowledgeHubDescription: itemData.description,
        icon: IconDatabase,
      },
    };
  }

  return { nodeType: type, nodeData: {} };
}

export const BRANCH_HANDLE_POSITION_MAP = {
  right: Position.Right,
  left: Position.Left,
  top: Position.Top,
  bottom: Position.Bottom,
};

// Random fallback icons for nodes without a defined icon
export const FALLBACK_ICONS = [
  IconBox,
  IconCpu,
  IconBrain,
  IconScan,
  IconActivity,
  IconSettings,
  IconBook2,
  IconSatellite,
  IconAtom,
];

// Accent colors for icons - provides visual variety
export const ICON_ACCENTS = [
  '#4f7cff', // Blue
  '#8b5cf6', // Purple
  '#ec4899', // Pink
  '#f59e0b', // Amber
  '#10b981', // Emerald
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#6366f1', // Indigo
  '#14b8a6', // Teal
];

// Deterministic hash function with better distribution to avoid consecutive repeats
export const getHashedIconIndex = (str) => {
  if (!str) return 0;

  let hash = 5381; // Use DJB2 hash algorithm for better distribution
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) + hash + char; // hash * 33 + char
  }

  // Add some mixing to increase entropy
  hash = hash ^ (hash >>> 16);

  return Math.abs(hash) % FALLBACK_ICONS.length;
};

// Get hashed accent color index with different algorithm to ensure variety
export const getHashedAccentIndex = (str) => {
  if (!str) return 0;

  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = Math.trunc(((hash << 3) - hash + char) * 7); // force 32-bit signed int for consistent hashing
  }

  // Additional mixing
  hash = hash ^ (hash >>> 11);

  return Math.abs(hash) % ICON_ACCENTS.length;
};

export const toFormulaNumber = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }

  if (typeof value === 'string') {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : FORMULA_FALLBACK_VALUE;
  }

  return FORMULA_FALLBACK_VALUE;
};

/** Returns "HH:MM:SS.mmm" from any timestamp value */
export const formatLogTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
};

/** Dot color based on eventType or flow status */
export const getLogDotClass = (eventType) => {
  const t = String(eventType || '').toLowerCase();
  if (t.includes('fail') || t.includes('error')) return 'bg-red-500';
  if (t.includes('running') || t.includes('start')) return 'bg-yellow-400';
  return 'bg-emerald-500';
};

export const getExecutionDurationMs = (execution) => {
  if (!execution || typeof execution !== 'object') {
    return null;
  }

  const rawDurationMsValue = execution.durationMs ?? execution.duration_ms;
  if (rawDurationMsValue !== null && rawDurationMsValue !== undefined) {
    const rawDurationMs = Number(rawDurationMsValue);
    if (Number.isFinite(rawDurationMs) && rawDurationMs >= 0) {
      return rawDurationMs;
    }
  }
  const rawDurationValue = execution.duration;
  if (rawDurationValue !== null && rawDurationValue !== undefined) {
    const rawDuration = Number(rawDurationValue);
    if (Number.isFinite(rawDuration) && rawDuration >= 0) {
      // API returns duration in nanoseconds; convert to milliseconds
      return rawDuration / 1_000_000;
    }
  }

  const startedAtRaw = execution.started_at ?? execution.startedAt;
  const completedAtRaw = execution.completed_at ?? execution.completedAt;
  const startedAtMs = startedAtRaw ? new Date(startedAtRaw).getTime() : Number.NaN;
  const completedAtMs = completedAtRaw ? new Date(completedAtRaw).getTime() : Number.NaN;
  if (
    Number.isFinite(startedAtMs) &&
    Number.isFinite(completedAtMs) &&
    completedAtMs >= startedAtMs
  ) {
    return completedAtMs - startedAtMs;
  }
  return null;
};

export const formatDurationLabel = (durationMs) => {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    return '—';
  }

  if (durationMs < 1000) {
    return `${Math.round(durationMs)} ms`;
  }

  if (durationMs < 60000) {
    const seconds = durationMs / 1000;
    return `${seconds < 10 ? seconds.toFixed(1) : seconds.toFixed(0)} s`;
  }

  // Floor total seconds so we never render an invalid "60s" remainder (e.g. 1m 59.9s → 1m 59s, not 1m 60s)
  const totalSeconds = Math.floor(durationMs / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (totalMinutes < 60) {
    return `${totalMinutes}m ${seconds}s`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;

  if (hours < 24) {
    return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
  }

  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
};

export const getTimeAgo = (date) => {
  const diff = new Date() - new Date(date);
  const seconds = Math.floor(diff / 1000);

  if (seconds < 60) {
    return `${seconds}s ago`;
  }

  const minutes = seconds / 60;

  if (minutes < 60) {
    return `${Math.floor(minutes)}m ago`;
  }

  const hours = minutes / 60;

  if (hours < 24) {
    return `${Math.floor(hours)}h ago`;
  }

  const days = hours / 24;

  return `${Math.floor(days)}d ago`;
};
