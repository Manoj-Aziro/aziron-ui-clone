import { normalizeComponentType } from '../utils/normalizeComponentType';

export const createRegistryProxy = (registry, fallbackRenderer) =>
  new Proxy(registry, {
    get(target, property, receiver) {
      const normalizedProperty = normalizeComponentType(property);
      if (Reflect.has(target, normalizedProperty)) {
        return Reflect.get(target, normalizedProperty, receiver);
      }

      return fallbackRenderer;
    },
  });

export default createRegistryProxy;
