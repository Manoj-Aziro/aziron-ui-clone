import { JsonRenderer } from '../../json-renderer';
import JsonRendererSchema from '../schemas/jsonRendererSchema';

/**
 * Structured fence plugin registry.
 *
 * Lifecycle:
 * 1) Rehype plugin identifies fenced code blocks.
 * 2) Language token resolves to this registry.
 * 3) JSON payload is parsed and schema-validated.
 * 4) Matching component is rendered through a guarded boundary.
 * 5) Any failure falls back to raw code block rendering.
 */
export const FENCE_RENDERERS = {
  'json-renderer': {
    component: JsonRenderer,
    schema: JsonRendererSchema,
  },
};

export const getFenceRenderer = (type) => {
  if (typeof type !== 'string') {
    return null;
  }
  return FENCE_RENDERERS[type] || null;
};

export default FENCE_RENDERERS;
