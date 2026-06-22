/**
 * FlowBuilderContext — shared context object.
 * Lives in a plain .js file so ESLint Fast Refresh is happy.
 *
 * Import this in both FlowBuilderProvider.jsx and useFlowBuilderContext.js.
 */
import { createContext } from 'react';

export const FlowBuilderContext = createContext(null);
