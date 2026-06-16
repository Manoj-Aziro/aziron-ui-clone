/**
 * Parse and validate a flow JSON file/text against the backend create-flow schema
 * (`POST /api/v1/flows`): { name, nodes[], connections[], start_node, variables[], ... }.
 *
 * This mirrors the documented API validations client-side so users get fast,
 * specific feedback before the flow is opened in the builder. The backend remains
 * the final authority when the flow is saved.
 *
 * Throws an Error (with a user-facing message) on any blocking problem.
 * On success returns `{ flow, warnings }` where `flow` is the normalized backend
 * flow object, ready to pass into the builder via navigation state.
 */

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB

const getConnectionEndpoints = (connection) => ({
  source: connection?.source ?? connection?.source_node ?? connection?.sourceNode ?? null,
  target: connection?.target ?? connection?.target_node ?? connection?.targetNode ?? null,
});

/**
 * @param {string} jsonText - raw file contents or pasted text
 * @returns {{ flow: object, warnings: string[] }}
 */
export function parseAndValidateBackendFlowImport(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    throw new Error('Nothing to import — the JSON is empty.');
  }

  if (jsonText.length > MAX_BYTES) {
    throw new Error('JSON is too large — use a file under 2 MB.');
  }

  let data;
  try {
    data = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON — check that the content is valid JSON.');
  }

  if (Array.isArray(data)) {
    throw new Error('Expected a single flow object, but received an array.');
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Expected a flow object with a "name" and "nodes".');
  }

  // Reject the legacy "steps" export shape (handled by the old catalog importer).
  if (Array.isArray(data.steps) && !Array.isArray(data.nodes)) {
    throw new Error(
      'This looks like a legacy flow export (uses "steps"). Expected a flow with "nodes" and "connections".'
    );
  }

  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (!name) {
    throw new Error('Name is required.');
  }

  if (!Array.isArray(data.nodes) || data.nodes.length === 0) {
    throw new Error('At least one node is required.');
  }

  // Node ids: present, string, unique.
  const nodeIds = new Set();
  data.nodes.forEach((node, index) => {
    const id = node?.id;
    if (id === undefined || id === null || String(id).trim() === '') {
      throw new Error(`Node at index ${index} is missing an "id".`);
    }
    const key = String(id);
    if (nodeIds.has(key)) {
      throw new Error(`Duplicate node ID: ${key}`);
    }
    nodeIds.add(key);
  });

  const warnings = [];

  // start_node: if present must match a node id; if absent, the builder infers one.
  const startNode = data.start_node ?? data.startNode ?? null;
  if (startNode !== null && startNode !== undefined && String(startNode).trim() !== '') {
    if (!nodeIds.has(String(startNode))) {
      throw new Error(`start_node "${startNode}" does not match any node.`);
    }
  } else {
    warnings.push('No start_node specified — the builder will infer one.');
  }

  // Connections (accept `connections` or `edges`): endpoints must reference existing nodes.
  const connections = Array.isArray(data.connections)
    ? data.connections
    : Array.isArray(data.edges)
      ? data.edges
      : [];

  connections.forEach((connection, index) => {
    const { source, target } = getConnectionEndpoints(connection);
    if (source === null && target === null) {
      warnings.push(`Connection at index ${index} has no source/target and will be ignored.`);
      return;
    }
    if (source !== null && !nodeIds.has(String(source))) {
      throw new Error(`Connection source node "${source}" not found.`);
    }
    if (target !== null && !nodeIds.has(String(target))) {
      throw new Error(`Connection target node "${target}" not found.`);
    }
  });

  const flow = { ...data, name };

  return { flow, warnings };
}

/**
 * Convenience summary for the import dialog (node + connection counts).
 * @param {object} flow
 */
export function summarizeImportedFlow(flow) {
  const nodeCount = Array.isArray(flow?.nodes) ? flow.nodes.length : 0;
  const connectionCount = Array.isArray(flow?.connections)
    ? flow.connections.length
    : Array.isArray(flow?.edges)
      ? flow.edges.length
      : 0;
  return { nodeCount, connectionCount };
}
