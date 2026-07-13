/**
 * Tiny typed event bus for cross-component signals that don't belong in Redux.
 *
 * Usage:
 *   eventBus.on('flow:inspectNode', ({ nodeId, step }) => { ... });
 *   eventBus.emit('flow:inspectNode', { nodeId, step });
 */
class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);

    return () => this.off(event, callback);
  }

  off(event, callback) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.delete(callback);
      if (callbacks.size === 0) {
        this.listeners.delete(event);
      }
    }
  }

  emit(event, payload) {
    const callbacks = this.listeners.get(event);
    if (!callbacks) return;

    callbacks.forEach((callback) => {
      try {
        callback(payload);
      } catch (error) {
        console.error(`[eventBus] listener for "${event}" threw:`, error);
      }
    });
  }
}

export const eventBus = new EventBus();
