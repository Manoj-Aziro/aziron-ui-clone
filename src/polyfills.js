import { Buffer } from 'buffer';

// Polyfill Node's Buffer for browser-targeted libraries (e.g. @react-pdf/renderer).
// This module is imported first in main.jsx so its body executes before any other
// module initialises — ESM evaluates imported modules depth-first in declaration order.
// Guard prevents clobbering an existing Buffer provided by another polyfill.
if (typeof globalThis.Buffer === 'undefined') {
  globalThis.Buffer = Buffer;
}
