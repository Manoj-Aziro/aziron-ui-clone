import { NODE_LIBRARY_MAP, defaultEdgeOptions, MOCK_DATA_FLOW } from './constants';
import { IconTool, IconLock, IconDatabase } from '@tabler/icons-react';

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
    throw new Error(`Unknown node type: ${type}`);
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
      ...overrides.data,
    },
    dragHandle: '.flow-node__body',
    ...overrides.rest,
  };
}

/**
 * Create the default flow with initial nodes and edges
 * @returns {Object} The default flow {nodes, edges, name, description, version}
 */
export function createDefaultFlow() {
  // Use MOCK_DATA_FLOW if available, otherwise use hardcoded default
  if (MOCK_DATA_FLOW && Array.isArray(MOCK_DATA_FLOW) && MOCK_DATA_FLOW.length > 0) {
    const mockFlow = MOCK_DATA_FLOW[0];
    const flow = convertApiFlowToBuilderFlow(mockFlow);
    return {
      ...flow,
      name: mockFlow.name || 'Untitled Flow',
      description: mockFlow.description || '',
      version: mockFlow.version || '1.0.0',
    };
  }

  // Fallback to hardcoded flow
  const nodes = [
    buildNode('trigger', { x: 80, y: 240 }, { id: 'node-trigger' }),
    buildNode('jira-details', { x: 320, y: 240 }, { id: 'node-jira-details' }),
    buildNode('reading-text', { x: 320, y: 420 }, { id: 'node-reading-text' }),
    buildNode('jira-comments', { x: 580, y: 320 }, { id: 'node-jira-comments' }),
    buildNode('jira-history', { x: 840, y: 240 }, { id: 'node-jira-history' }),
    buildNode('history-retrieved', { x: 1100, y: 320 }, { id: 'node-history-retrieved' }),
    buildNode('rca-analysis', { x: 1380, y: 240 }, { id: 'node-rca-analysis' }),
    buildNode('rca-complete', { x: 1660, y: 360 }, { id: 'node-rca-complete' }),
  ];

  const edges = [
    {
      id: 'edge-trigger-details',
      source: 'node-trigger',
      target: 'node-jira-details',
    },
    {
      id: 'edge-details-reading',
      source: 'node-jira-details',
      target: 'node-reading-text',
    },
    {
      id: 'edge-details-comments',
      source: 'node-jira-details',
      target: 'node-jira-comments',
    },
    {
      id: 'edge-comments-history',
      source: 'node-jira-comments',
      target: 'node-jira-history',
    },
    {
      id: 'edge-history-retrieved',
      source: 'node-jira-history',
      target: 'node-history-retrieved',
    },
    {
      id: 'edge-retrieved-analysis',
      source: 'node-history-retrieved',
      target: 'node-rca-analysis',
    },
    {
      id: 'edge-analysis-complete',
      source: 'node-rca-analysis',
      target: 'node-rca-complete',
    },
  ].map((edge) => ({ ...defaultEdgeOptions, ...edge }));

  return {
    nodes,
    edges,
    name: 'JIRA Issue Analyzer',
    description: 'Analyze JIRA issues and provide root cause analysis',
    version: '1.0.0',
  };
}

/**
 * Convert API flow response to flow builder format with proper positioning
 * @param {Object} apiFlow - Flow from API response
 * @returns {Object} Flow with nodes and edges for React Flow
 */
export function convertApiFlowToBuilderFlow(apiFlow) {
  const HORIZONTAL_SPACING = 350;
  const VERTICAL_SPACING = 180;
  const START_X = 100;
  const START_Y = 100;

  // Build adjacency list to determine node hierarchy
  const adjacencyList = new Map();
  const inDegree = new Map();

  // Initialize
  apiFlow.nodes.forEach((node) => {
    adjacencyList.set(node.id, []);
    inDegree.set(node.id, 0);
  });

  // Build graph from connections/edges
  let connections = apiFlow.connections || [];

  // If connections array is empty, infer sequential connections from node order
  if (connections.length === 0 && apiFlow.nodes.length > 1) {
    connections = [];

    // Create sequential connections based on node order
    for (let i = 0; i < apiFlow.nodes.length - 1; i++) {
      const currentNode = apiFlow.nodes[i];
      const nextNode = apiFlow.nodes[i + 1];

      // Special handling for router nodes - they may branch to multiple paths
      if (currentNode.type === 'router' && currentNode.config && currentNode.config.rules) {
        // Connect router to all possible route targets mentioned in rules
        const routeTargets = currentNode.config.rules
          .map((rule) => rule.route)
          .filter((route) => route && apiFlow.nodes.some((n) => n.id === route));

        // Also include default_route if specified
        if (
          currentNode.config.default_route &&
          apiFlow.nodes.some((n) => n.id === currentNode.config.default_route)
        ) {
          routeTargets.push(currentNode.config.default_route);
        }

        // Create connections for all unique targets
        const uniqueTargets = [...new Set(routeTargets)];
        uniqueTargets.forEach((target) => {
          connections.push({ source: currentNode.id, target });
        });
      } else {
        // Regular sequential connection
        connections.push({
          source: currentNode.id,
          target: nextNode.id,
        });
      }
    }
  }

  connections.forEach((conn) => {
    if (conn.source && conn.target) {
      adjacencyList.get(conn.source).push(conn.target);
      inDegree.set(conn.target, inDegree.get(conn.target) + 1);
    }
  });

  // Find start node
  const startNodeId =
    apiFlow.start_node ||
    apiFlow.nodes.find((n) => inDegree.get(n.id) === 0)?.id ||
    apiFlow.nodes[0]?.id;

  // Calculate positions using BFS to create a hierarchical layout
  const positions = new Map();
  const levels = new Map();
  const queue = [{ id: startNodeId, level: 0 }];
  const visited = new Set([startNodeId]);
  let maxLevel = 0;

  while (queue.length > 0) {
    const { id, level } = queue.shift();

    if (!levels.has(level)) {
      levels.set(level, []);
    }
    levels.get(level).push(id);
    maxLevel = Math.max(maxLevel, level);

    const children = adjacencyList.get(id) || [];
    children.forEach((childId) => {
      if (!visited.has(childId)) {
        visited.add(childId);
        queue.push({ id: childId, level: level + 1 });
      }
    });
  }

  // Assign positions based on levels
  levels.forEach((nodeIds, level) => {
    const nodesInLevel = nodeIds.length;
    nodeIds.forEach((nodeId, index) => {
      const x = START_X + level * HORIZONTAL_SPACING;
      const y =
        START_Y +
        index * VERTICAL_SPACING +
        (maxLevel > 3 && nodesInLevel === 1 ? VERTICAL_SPACING : 0);
      positions.set(nodeId, { x, y });
    });
  });

  // Convert API nodes to builder nodes
  const nodes = apiFlow.nodes.map((apiNode) => {
    const position = positions.get(apiNode.id) || { x: START_X, y: START_Y };
    const isStarter = apiNode.id === startNodeId;
    const hasOutgoing = (adjacencyList.get(apiNode.id) || []).length > 0;
    const isTerminal = !hasOutgoing;

    return {
      id: apiNode.id,
      type: 'base-node',
      position,
      data: {
        label: apiNode.name || 'Untitled Node',
        icon: NODE_LIBRARY_MAP[apiNode.type]?.icon || null,
        nodeType: apiNode.type,
        description: apiNode.config?.message?.substring(0, 100) || '',
        isStarter,
        isTerminal,
        showSourceHandle: !isTerminal,
        showTargetHandle: !isStarter,
        status: 'Idle',
      },
      dragHandle: '.flow-node__body',
    };
  });

  // Convert connections to edges
  const edges = connections
    .filter((conn) => conn.source && conn.target)
    .map((conn) => ({
      ...defaultEdgeOptions,
      id: `edge-${conn.source}-${conn.target}`,
      source: conn.source,
      target: conn.target,
    }));

  return { nodes, edges };
}

/**
 * Clone a flow object (deep copy)
 * @param {Object} flow - The flow to clone
 * @returns {Object} The cloned flow
 */
export function cloneFlow(flow) {
  return {
    nodes: flow.nodes.map((node) => ({
      ...node,
      position: { ...node.position },
      data: { ...node.data },
    })),
    edges: flow.edges.map((edge) => ({ ...edge })),
  };
}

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
 * Serialize a flow to JSON string
 * @param {Array} nodes - The nodes to serialize
 * @param {Array} edges - The edges to serialize
 * @returns {string} JSON string representation
 */
export function serializeFlow(nodes, edges) {
  const serializableNodes = nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      icon: undefined,
    },
  }));

  const serializableEdges = edges.map((edge) => ({ ...edge }));

  return JSON.stringify(
    {
      nodes: serializableNodes,
      edges: serializableEdges,
    },
    null,
    2
  );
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
    const nodes = (Array.isArray(data.nodes) ? data.nodes : []).map((node) => {
      const nodeType = node?.data?.nodeType;
      const definition = NODE_LIBRARY_MAP[nodeType] || {};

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
        },
        position: {
          x: node.position?.x || 0,
          y: node.position?.y || 0,
        },
      };
    });

    const edges = (Array.isArray(data.edges) ? data.edges : []).map((edge) => ({
      ...defaultEdgeOptions,
      ...edge,
    }));

    return {
      nodes,
      edges,
    };
  } catch {
    throw new Error('Invalid flow JSON.');
  }
}
