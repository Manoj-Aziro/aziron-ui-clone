import AnsiToHtml from 'ansi-to-html';

const converter = new AnsiToHtml({
  newline: false,
  escapeXML: true,
  fg: '#e5e7eb',
  bg: '#0a0a0a',
  colors: {
    0: '#000000',
    1: '#ef4444',
    2: '#22c55e',
    3: '#eab308',
    4: '#3b82f6',
    5: '#a855f7',
    6: '#06b6d4',
    7: '#e5e7eb',
    8: '#6b7280',
    9: '#fca5a5',
    10: '#86efac',
    11: '#fde68a',
    12: '#93c5fd',
    13: '#d8b4fe',
    14: '#67e8f9',
    15: '#f9fafb',
  },
});

export function ansiToHtml(text) {
  if (!text) return '';
  try {
    return converter.toHtml(String(text));
  } catch {
    return String(text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  }
}

export function stripAnsi(text) {
  if (!text) return '';
  // eslint-disable-next-line no-control-regex
  return String(text).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
}
