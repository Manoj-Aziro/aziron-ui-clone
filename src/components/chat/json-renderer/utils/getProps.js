import { propsOf } from '../components/supported/helpers';

// extract style from element props
export function extractJsonRendererStyle(element) {
  const props = propsOf(element);

  // Only a plain object is a valid React inline-style value. The json-renderer
  // contract also allows `style` to be a named variant string (e.g. "body",
  // "title"); spreading a string/array yields indexed character keys and throws
  // "Failed to set an indexed property [0] on 'CSSStyleDeclaration'". Beyond the
  // type check, sanitize the object's contents too: drop numeric/indexed keys
  // (which hit the same CSSStyleDeclaration crash) and any non-primitive value,
  // so no payload-supplied object can reach the DOM as invalid CSS.
  const styleValue = props.style;
  const styleObject = {};
  if (styleValue && typeof styleValue === 'object' && !Array.isArray(styleValue)) {
    for (const key of Object.keys(styleValue)) {
      if (/^\d+$/.test(key)) continue;
      const value = styleValue[key];
      if (typeof value === 'string' || typeof value === 'number') {
        styleObject[key] = value;
      }
    }
  }

  return {
    ...styleObject,
    color: '', // no need to set color here, as it can be overridden by the style prop
  };
}

// extract children/childrens from element props
export function extractJsonRendererChildren(element) {
  const props = propsOf(element);
  return element?.children || props.children || [];
}
