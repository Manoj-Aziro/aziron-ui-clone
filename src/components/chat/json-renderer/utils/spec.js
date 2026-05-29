import { convertLegacyPayloadToSpec } from './legacyBlocks';
import { normalizeComponentType } from './normalizeComponentType';

export const ensureLowerCaseElementTypes = (spec) => {
  const transformedElements = {};

  for (const [key, element] of Object.entries(spec?.elements || {})) {
    transformedElements[key] = {
      ...element,
      type: normalizeComponentType(element?.type),
      props: element?.props && typeof element.props === 'object' ? element.props : {},
      children: Array.isArray(element?.children) ? element.children : [],
    };
  }

  return { ...spec, elements: transformedElements };
};

export const resolveSpec = (data) => {
  if (data?.root && data?.elements && typeof data.root === 'string') {
    return data;
  }

  return convertLegacyPayloadToSpec(data);
};

export default resolveSpec;
