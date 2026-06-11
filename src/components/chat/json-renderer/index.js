export { default } from './JsonRenderer';
export { default as JsonRenderer } from './JsonRenderer';
export { default as FallbackRenderer } from './components/FallbackRenderer';
export { JSON_RENDERER_COMPONENTS } from './components/supported/registry';
export { resolveSpec, ensureLowerCaseElementTypes } from './utils/spec';
export { convertLegacyPayloadToSpec, legacyBlockToElement } from './utils/legacyBlocks';
export { normalizeComponentType } from './utils/normalizeComponentType';
export { createRegistryProxy } from './utils/createRegistryProxy';
