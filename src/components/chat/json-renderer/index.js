export { default } from './JsonRenderer';
export { default as JsonRenderer } from './JsonRenderer';
export { default as FallbackRenderer } from './components/FallbackRenderer';
export { JSON_RENDERER_COMPONENTS } from './components/supported/registry';
export { resolveSpec, ensureLowerCaseElementTypes } from './functions/spec';
export { convertLegacyPayloadToSpec, legacyBlockToElement } from './functions/legacyBlocks';
export { normalizeComponentType } from './functions/normalizeComponentType';
export { createRegistryProxy } from './functions/createRegistryProxy';
