/**
 * Flow Builder Module
 * 
 * This module provides a visual flow builder for creating workflows with nodes and edges.
 * It includes components for:
 * - FlowBuilder: Main flow canvas component
 * - NodePalette: Accordion-style palette for selecting nodes
 * - AddNodeDialog: Modal dialog for adding nodes
 * - Custom hooks for fetching agents and discovery tools
 * 
 * @module flow-builder
 */

export { default } from './FlowBuilder';
export { default as FlowBuilder } from './FlowBuilder';
export { NodePalette } from './NodePalette';
export { AddNodeDialog } from './AddNodeDialog';
export { useAgents, useDiscoveryTools } from './hooks';
export { serializeFlow, loadFlow } from './utils';
export {
  NODE_LIBRARY,
  NODE_LIBRARY_MAP,
  convertToolsToNodeLibrary,
  getFullNodeLibrary,
} from './constants';
