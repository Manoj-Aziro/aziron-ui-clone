import PropTypes from 'prop-types';
import { JSONUIProvider, Renderer } from '@json-render/react';

import FallbackRenderer from './components/FallbackRenderer';
import { JSON_RENDERER_COMPONENTS } from './components/supported/registry';
import { createRegistryProxy } from './functions/createRegistryProxy';
import { ensureLowerCaseElementTypes, resolveSpec } from './functions/spec';

// AI-generated component trees can introduce new or misspelled component types
// before the registry is updated. Proxy fallback keeps those payloads renderable
// instead of letting @json-render/react crash the whole message.
const jsonRenderRegistryWithFallback = createRegistryProxy(
  JSON_RENDERER_COMPONENTS,
  FallbackRenderer
);

function JsonRenderer({ data }) {
  const spec = resolveSpec(data);
  if (!spec) {
    return null;
  }

  const normalizedSpec = ensureLowerCaseElementTypes(spec);

  return (
    <JSONUIProvider registry={jsonRenderRegistryWithFallback}>
      <Renderer spec={normalizedSpec} registry={jsonRenderRegistryWithFallback} />
    </JSONUIProvider>
  );
}

JsonRenderer.propTypes = {
  data: PropTypes.oneOfType([
    PropTypes.shape({
      title: PropTypes.string,
      blocks: PropTypes.arrayOf(PropTypes.object),
    }),
    PropTypes.shape({
      root: PropTypes.string,
      elements: PropTypes.object,
      state: PropTypes.object,
    }),
  ]).isRequired,
};

export default JsonRenderer;
