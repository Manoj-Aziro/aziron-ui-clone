import { propsOf } from '../components/supported/helpers';

// extract style from element props
export function extractJsonRendererStyle(element) {
  const props = propsOf(element);

  return {
    ...props.style,
    color: '', // no need to set color here, as it can be overridden by the style prop
  };
}

// extract children/childrens from element props
export function extractJsonRendererChildren(element) {
  const props = propsOf(element);
  return element?.children || props.children || [];
}
