/**
 * Test-only utilities for flow-builder tests.
 * These helpers are NOT part of the production source and live exclusively in __tests__.
 */
import { convertBackendFlowToReactFlow, createDefaultFlow, generateId } from '../utils';

// ---------------------------------------------------------------------------
// Internal helpers (mirrors of private utils.js functions used here)
// ---------------------------------------------------------------------------

const deepClone = (value) => {
  if (value === undefined) return undefined;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
};

function normalizeHandlePort(port, direction) {
  if (typeof port !== 'string' || !port.trim()) return direction;
  const normalized = port.trim().toLowerCase();
  if (direction === 'source') {
    if (['source', 'output', 'out', 'right'].includes(normalized)) return 'source';
    return normalized;
  }
  if (['target', 'input', 'in', 'left'].includes(normalized)) return 'target';
  return normalized;
}

// ---------------------------------------------------------------------------
// Exported test utilities
// ---------------------------------------------------------------------------

/**
 * Deep-clone a flow payload to avoid mutating source references in tests.
 * @param {Object|null} flow
 * @returns {Object|null}
 */
export function cloneFlow(flow) {
  if (!flow || typeof flow !== 'object') {
    return flow ?? null;
  }

  return {
    ...flow,
    nodes: Array.isArray(flow.nodes) ? deepClone(flow.nodes) : [],
    edges: Array.isArray(flow.edges) ? deepClone(flow.edges) : [],
    connections: Array.isArray(flow.connections) ? deepClone(flow.connections) : undefined,
    metadata:
      flow.metadata && typeof flow.metadata === 'object' ? deepClone(flow.metadata) : flow.metadata,
  };
}

/**
 * Convert an API-shaped flow to the builder flow shape, inferring missing
 * connections (sequential fallback + router fan-out) when the API omits them.
 * @param {Object} apiFlow
 * @returns {Object}
 */
export function convertApiFlowToBuilderFlow(apiFlow) {
  if (!apiFlow || !Array.isArray(apiFlow.nodes)) {
    return createDefaultFlow();
  }

  const sourceNodes = apiFlow.nodes;
  const nodeIdSet = new Set(sourceNodes.map((node) => String(node?.id || '')));
  const normalizedConnectionSource = Array.isArray(apiFlow.connections)
    ? apiFlow.connections
    : Array.isArray(apiFlow.edges)
      ? apiFlow.edges
      : [];

  const inferredConnections = [];
  const seenConnectionKeys = new Set();

  const addConnection = (source, target, sourceHandle = 'source', targetHandle = 'target') => {
    const src = String(source || '');
    const tgt = String(target || '');
    if (!src || !tgt) return;
    if (!nodeIdSet.has(src) || !nodeIdSet.has(tgt)) return;
    const key = `${src}->${tgt}:${sourceHandle}:${targetHandle}`;
    if (seenConnectionKeys.has(key)) return;
    seenConnectionKeys.add(key);
    inferredConnections.push({
      id: generateId('edge'),
      source: src,
      target: tgt,
      sourceHandle,
      targetHandle,
    });
  };

  // Preserve explicit API connections.
  normalizedConnectionSource.forEach((conn) => {
    addConnection(
      conn?.source || conn?.source_node,
      conn?.target || conn?.target_node,
      normalizeHandlePort(conn?.sourceHandle || conn?.source_port, 'source'),
      normalizeHandlePort(conn?.targetHandle || conn?.target_port, 'target')
    );
  });

  // Infer sequential chain when API provides no connections at all.
  if (normalizedConnectionSource.length === 0) {
    for (let i = 0; i < sourceNodes.length - 1; i++) {
      addConnection(sourceNodes[i]?.id, sourceNodes[i + 1]?.id);
    }
  }

  // Infer router fan-out from config.rules / config.default_route.
  sourceNodes.forEach((node) => {
    if (String(node?.type || '').toLowerCase() !== 'router') return;
    const routes = new Set();
    (Array.isArray(node?.config?.rules) ? node.config.rules : []).forEach((rule) => {
      if (typeof rule?.route === 'string' && rule.route.trim()) routes.add(rule.route.trim());
    });
    if (typeof node?.config?.default_route === 'string' && node.config.default_route.trim()) {
      routes.add(node.config.default_route.trim());
    }
    routes.forEach((targetId) => addConnection(node.id, targetId));
  });

  return convertBackendFlowToReactFlow({ ...apiFlow, connections: inferredConnections });
}
