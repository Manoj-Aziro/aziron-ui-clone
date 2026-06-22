export const propsOf = (element) =>
  element?.props && typeof element.props === 'object' ? element.props : {};

export const arr = (value) => (Array.isArray(value) ? value : []);

// True only for plain objects (records), not arrays or null. Used to tell an
// object-shaped payload apart from arrays/primitives before treating it as one.
export const isRecord = (value) =>
  value != null && typeof value === 'object' && !Array.isArray(value);

// Coerce any value to a renderable string. AI-generated payloads can put objects
// or arrays where text is expected; without this they would render as the
// useless "[object Object]". Falls back to JSON so the content stays visible.
export const str = (value) => {
  if (value == null) return '';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};
