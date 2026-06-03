import PropTypes from 'prop-types';

import FenceRendererBoundary, { RawFenceFallback } from './FenceRendererBoundary';
import { getFenceRenderer } from './registry/fenceRenderers';
import { tryParseFencePayload, validateFencePayload } from './utils/fencePayload';

const readDataProp = (props, key) =>
  props[key] || props[key.replace(/-([a-z])/g, (_, c) => c.toUpperCase())];

/**
 * Runtime guard for structured fences.
 *
 * The rehype plugin only emits this node after successful parse/validation,
 * but we validate again here to ensure malformed DOM/state cannot crash chat.
 */
export function StructuredFenceRenderer(props) {
  const type = readDataProp(props, 'data-fence-type');
  const version = readDataProp(props, 'data-fence-version');
  const language = readDataProp(props, 'data-fence-language');
  const payloadRaw = readDataProp(props, 'data-fence-payload');
  const rawCode = readDataProp(props, 'data-fence-raw');

  const fallback = <RawFenceFallback language={language || type} rawCode={rawCode || ''} />;

  const renderer = getFenceRenderer(type);
  if (!renderer) {
    return fallback;
  }

  const parsed = tryParseFencePayload(payloadRaw);
  if (!parsed.success) {
    return fallback;
  }

  const validated = validateFencePayload(type, parsed.data);
  if (!validated.success) {
    return fallback;
  }

  const RendererComponent = renderer.component;

  return (
    <FenceRendererBoundary fallback={fallback}>
      <RendererComponent data={validated.output} version={version || null} />
    </FenceRendererBoundary>
  );
}

StructuredFenceRenderer.propTypes = {
  'data-fence-type': PropTypes.string,
  'data-fence-version': PropTypes.string,
  'data-fence-language': PropTypes.string,
  'data-fence-payload': PropTypes.string,
  'data-fence-raw': PropTypes.string,
};

export default StructuredFenceRenderer;
