export const EMPTY_RESPONSE_FALLBACK =
  '⚠️ The agent did not return any content. Please try again or adjust your request.';

export const createMessageId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;
