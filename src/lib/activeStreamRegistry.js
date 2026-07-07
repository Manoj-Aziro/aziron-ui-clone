/**
 * Module-level registry for active SSE AbortControllers.
 *
 * Redux state cannot hold non-serializable objects like AbortController,
 * so this registry is keyed by the stream requestId stored in state.chat.chat.activeStream.
 */

const activeControllers = new Map();

/**
 * Register an AbortController for an active stream.
 * @param {string} requestId
 * @param {AbortController} controller
 */
export function registerStreamController(requestId, controller) {
  activeControllers.set(requestId, controller);
}

/**
 * Retrieve the AbortController for a stream requestId.
 * @param {string} requestId
 * @returns {AbortController | null}
 */
export function getStreamController(requestId) {
  return activeControllers.get(requestId) || null;
}

/**
 * Remove a stream controller from the registry.
 * @param {string} requestId
 */
export function unregisterStreamController(requestId) {
  activeControllers.delete(requestId);
}
