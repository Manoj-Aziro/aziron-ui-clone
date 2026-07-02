// Generates an RFC-4122 v4 UUID that works in ALL contexts.
//
// crypto.randomUUID() is only defined in a *secure context* (HTTPS or localhost).
// When the app is served over plain HTTP (e.g. an internal IP like 172.30.x.x),
// randomUUID is undefined — so callers that relied on it silently fell back to
// non-UUID ids like `conv_<ts>_<rand>`, which the backend's UUID columns reject,
// breaking conversation persistence. crypto.getRandomValues() has no such
// restriction, so we build the UUID from it; Math.random() is the last resort.
export function safeRandomUUID() {
  const cryptoInstance =
    typeof globalThis !== 'undefined' && globalThis.crypto ? globalThis.crypto : undefined;

  if (cryptoInstance?.randomUUID) {
    return cryptoInstance.randomUUID();
  }

  if (cryptoInstance?.getRandomValues) {
    const bytes = cryptoInstance.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
    return `${hex[0]}${hex[1]}${hex[2]}${hex[3]}-${hex[4]}${hex[5]}-${hex[6]}${hex[7]}-${hex[8]}${hex[9]}-${hex[10]}${hex[11]}${hex[12]}${hex[13]}${hex[14]}${hex[15]}`;
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const r = (Math.random() * 16) | 0;
    const v = char === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default safeRandomUUID;
