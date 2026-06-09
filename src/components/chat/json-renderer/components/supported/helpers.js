export const propsOf = (element) =>
  element?.props && typeof element.props === 'object' ? element.props : {};

export const arr = (value) => (Array.isArray(value) ? value : []);

export const str = (value) => (value == null ? '' : String(value));
