import { analyzeDependencies } from './utils';

/**
 * Flow Execution Engine
 * Executes flows respecting dependencies and enabling parallel execution
 */

/**
 * Execute a flow with dependency management
 * @param {Array} nodes - The nodes to execute
 * @param {Array} edges - The edges representing connections
 * @param {Function} executeNode - Function to execute a single node
 * @param {Function} onProgress - Callback for execution progress
 * @returns {Promise<Object>} Execution results
 */
export async function executeFlow(nodes, edges, executeNode, onProgress) {
  // Analyze dependencies
  const analysis = analyzeDependencies(nodes, edges);
  if (analysis.hasCycle) {
    const cycleNodes = Array.isArray(analysis.unresolvedNodeIds)
      ? analysis.unresolvedNodeIds.join(', ')
      : '';
    throw new Error(
      `Flow contains cyclic dependencies and cannot execute.${cycleNodes ? ` Nodes involved: ${cycleNodes}.` : ''}`
    );
  }

  // Track execution status
  const results = new Map();
  const startTime = Date.now();

  // Execute nodes level by level (parallel groups)
  for (const group of analysis.parallelGroups) {
    const { nodes: nodeIds, canRunInParallel } = group;

    if (canRunInParallel && nodeIds.length > 1) {
      // Execute in parallel
      await executeParallelGroup(nodeIds, nodes, results, executeNode, onProgress);
    } else {
      // Execute sequentially
      for (const nodeId of nodeIds) {
        await executeSingleNode(nodeId, nodes, results, executeNode, onProgress);
      }
    }
  }

  const endTime = Date.now();

  return {
    status: 'completed',
    startTime: new Date(startTime).toISOString(),
    endTime: new Date(endTime).toISOString(),
    duration: endTime - startTime,
    nodeResults: Object.fromEntries(results),
    executionOrder: analysis.executionOrder,
  };
}

/**
 * Execute a group of nodes in parallel
 * @param {Array} nodeIds - IDs of nodes to execute
 * @param {Array} allNodes - All nodes in the flow
 * @param {Map} results - Execution results map
 * @param {Function} executeNode - Function to execute a node
 * @param {Function} onProgress - Progress callback
 */
async function executeParallelGroup(nodeIds, allNodes, results, executeNode, onProgress) {
  const promises = nodeIds.map((nodeId) =>
    executeSingleNode(nodeId, allNodes, results, executeNode, onProgress)
  );

  await Promise.all(promises);
}

/**
 * Execute a single node
 * @param {string} nodeId - Node ID to execute
 * @param {Array} allNodes - All nodes in the flow
 * @param {Map} results - Execution results map
 * @param {Function} executeNode - Function to execute a node
 * @param {Function} onProgress - Progress callback
 */
async function executeSingleNode(nodeId, allNodes, results, executeNode, onProgress) {
  const node = allNodes.find((n) => n.id === nodeId);

  if (!node) {
    return;
  }

  // Prepare inputs by resolving dependencies
  const resolvedInputs = resolveNodeInputs(node, results);

  // Notify progress
  if (onProgress) {
    onProgress({
      nodeId,
      status: 'executing',
      node,
    });
  }

  const startTime = Date.now();

  try {
    // Execute the node
    const outputs = await executeNode(node, resolvedInputs);

    const endTime = Date.now();

    // Store results
    results.set(nodeId, {
      status: 'completed',
      inputs: resolvedInputs,
      outputs,
      duration: endTime - startTime,
      error: null,
    });

    // Notify progress
    if (onProgress) {
      onProgress({
        nodeId,
        status: 'completed',
        node,
        outputs,
      });
    }
  } catch (error) {
    const endTime = Date.now();

    // Store error
    results.set(nodeId, {
      status: 'failed',
      inputs: resolvedInputs,
      outputs: null,
      duration: endTime - startTime,
      error: error.message,
    });

    // Notify progress
    if (onProgress) {
      onProgress({
        nodeId,
        status: 'failed',
        node,
        error,
      });
    }

    throw error;
  }
}

/**
 * Resolve node inputs by fetching values from dependencies
 * @param {Object} node - The node to resolve inputs for
 * @param {Map} results - Execution results map
 * @returns {Object} Resolved input values
 */
function resolveNodeInputs(node, results) {
  const resolvedInputs = {};
  const inputs = node.data?.inputs || {};

  for (const [key, input] of Object.entries(inputs)) {
    if (input.source === 'user') {
      // User input - use the configured value
      resolvedInputs[key] = input.value;
    } else if (input.source === 'node') {
      // Node input - fetch from dependency results
      const sourceNodeId = input.sourceNode;
      const sourceOutput = input.sourceOutput;

      if (results.has(sourceNodeId)) {
        const sourceResult = results.get(sourceNodeId);
        resolvedInputs[key] = sourceResult.outputs?.[sourceOutput] ?? null;
      } else {
        resolvedInputs[key] = null;
      }
    } else if (input.source === 'global') {
      // Global variable - would fetch from global context
      resolvedInputs[key] = input.value;
    }
  }

  return resolvedInputs;
}

/**
 * Validate that a node can execute
 * @param {Object} node - The node to validate
 * @param {Map} results - Current execution results
 * @returns {boolean} Whether the node can execute
 */
export function canNodeExecute(node, results) {
  const dependencies = node.data?.dependencies || [];

  // Check if all dependencies have completed
  for (const depId of dependencies) {
    if (!results.has(depId)) {
      return false;
    }

    const depResult = results.get(depId);
    if (depResult.status !== 'completed') {
      return false;
    }
  }

  return true;
}

/**
 * Calculate estimated execution time for a flow
 * @param {Array} nodes - The nodes in the flow
 * @param {Array} edges - The edges in the flow
 * @returns {number} Estimated duration in milliseconds
 */
export function estimateFlowDuration(nodes, edges) {
  const analysis = analyzeDependencies(nodes, edges);

  // Calculate duration for each level
  let totalDuration = 0;

  for (const group of analysis.parallelGroups) {
    // For parallel groups, use the max timeout
    const groupNodes = group.nodes.map((id) => nodes.find((n) => n.id === id));
    const maxTimeout = Math.max(...groupNodes.map((node) => node?.data?.config?.timeout || 30000));

    totalDuration += maxTimeout;
  }

  return totalDuration;
}

/**
 * Example executeNode implementation for calculations
 * @param {Object} node - The node to execute
 * @param {Object} inputs - Resolved inputs
 * @returns {Promise<Object>} Node outputs
 */
export async function exampleCalculationExecutor(node, inputs) {
  const config = node.data?.config || {};
  const operation = config.operation;

  // Simulate execution delay
  await new Promise((resolve) => setTimeout(resolve, 500));

  let result;

  switch (operation) {
    case 'add':
      result = (inputs.a || 0) + (inputs.b || 0);
      break;
    case 'multiply':
      result = (inputs.inputValue || 0) * (inputs.factor || 1);
      break;
    case 'square':
      result = (inputs.x || 0) ** 2;
      break;
    case 'cube':
      result = (inputs.y || 0) ** 3;
      break;
    case 'divide':
      result = (inputs.inputValue || 0) / (inputs.divisor || 1);
      break;
    default:
      result = 0;
  }

  return {
    result,
    timestamp: new Date().toISOString(),
  };
}
