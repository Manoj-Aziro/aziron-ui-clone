/**
 * Pulse Messenger Service
 * Handles bidirectional communication between Aziron UI and VS Code (code-server) via postMessage API
 *
 * Architecture:
 * - Host (React) sends commands to VS Code via postMessage
 * - VS Code extension broadcasts events back to host
 * - Promise-based request-response pattern using unique requestIds
 */

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:8080', // Aziron Server (dev)
  'http://localhost:8081', // Aziron Pulse (dev)
  'http://localhost:3000', // Aziron UI (dev)
  'https://api.aziron.com', // Production API
  'https://aziron.com', // Production UI
];

const normalizeOrigin = (value) => {
  if (!value || typeof value !== 'string') {
    return null;
  }
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

const getAllowedOrigins = () => {
  const originSet = new Set();

  DEFAULT_ALLOWED_ORIGINS.forEach((origin) => {
    const normalized = normalizeOrigin(origin);
    if (normalized) {
      originSet.add(normalized);
    }
  });

  const envPulseOrigin = normalizeOrigin(import.meta.env?.VITE_PULSE_BASE_URL);
  if (envPulseOrigin) {
    originSet.add(envPulseOrigin);
  }

  const envBackendOrigin = normalizeOrigin(import.meta.env?.VITE_BACKEND_BASE_URL);
  if (envBackendOrigin) {
    originSet.add(envBackendOrigin);
  }

  const windowOrigin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : null;
  if (windowOrigin) {
    originSet.add(windowOrigin);
  }

  return originSet;
};

const debugLog = (...args) => {
  if (import.meta.env?.DEV) {
    console.log(...args);
  }
};

// Message types
export const MESSAGE_TYPES = {
  // Commands (Host → VS Code)
  COMMAND_EXECUTE: 'command.execute',
  FILE_OPEN: 'file.open',
  TERMINAL_RUN: 'terminal.run',
  GET_ACTIVE_FILE: 'get.activeFile',
  REVIEW_COMMENTS_SET: 'review.comments.set',
  REVIEW_COMMENT_OPEN: 'review.comment.open',
  REVIEW_COMMENT_RESOLVED: 'review.comment.resolved',
  REVIEW_FIX_REQUESTED: 'review.fix.requested',

  // Events (VS Code → Host)
  FILE_OPENED: 'file.opened',
  FILE_CLOSED: 'file.closed',
  EDITOR_CHANGED: 'editor.changed',
  DIAGNOSTICS_UPDATED: 'diagnostics.updated',
  TERMINAL_OUTPUT: 'terminal.output',
  ERROR: 'error',

  // Response
  RESPONSE: 'response',
};

/**
 * PulseMessenger class
 * Manages postMessage communication with VS Code iframe
 */
class PulseMessenger {
  constructor() {
    this.iframeWindow = null;
    this.targetOrigin = null;
    this.listeners = new Map(); // Event type → Set of callbacks
    this.pendingRequests = new Map(); // requestId → { resolve, reject, timeout }
    this.messageHandler = this.handleMessage.bind(this);
    this.requestIdCounter = 0;
  }

  /**
   * Initialize messenger with iframe reference
   * @param {HTMLIFrameElement} iframe - The iframe element containing VS Code
   * @param {string} targetOrigin - The origin of the iframe (e.g., 'http://localhost:8080')
   */
  init(iframe, targetOrigin = 'http://localhost:8080') {
    if (!iframe || !iframe.contentWindow) {
      throw new Error('Invalid iframe reference');
    }

    const normalizedTargetOrigin = normalizeOrigin(targetOrigin);
    if (!normalizedTargetOrigin) {
      throw new Error(`Invalid target origin: ${targetOrigin}`);
    }

    const allowedOrigins = getAllowedOrigins();
    if (!allowedOrigins.has(normalizedTargetOrigin)) {
      throw new Error(`Origin not allowed: ${normalizedTargetOrigin}`);
    }

    // Idempotent init: prevent duplicated message listeners on re-init.
    window.removeEventListener('message', this.messageHandler);

    this.iframeWindow = iframe.contentWindow;
    this.targetOrigin = normalizedTargetOrigin;

    // Add message listener
    window.addEventListener('message', this.messageHandler);

    debugLog('[PulseMessenger] Initialized with origin:', this.targetOrigin);
  }

  /**
   * Cleanup and remove event listeners
   */
  destroy() {
    window.removeEventListener('message', this.messageHandler);

    // Reject all pending requests
    this.pendingRequests.forEach(({ reject, timeout }) => {
      clearTimeout(timeout);
      reject(new Error('PulseMessenger destroyed'));
    });

    this.pendingRequests.clear();
    this.listeners.clear();
    this.iframeWindow = null;

    debugLog('[PulseMessenger] Destroyed');
  }

  /**
   * Handle incoming messages from VS Code
   * @param {MessageEvent} event
   */
  handleMessage(event) {
    // Ensure messenger is initialized before accepting messages.
    if (!this.iframeWindow || !this.targetOrigin) {
      return;
    }

    // Validate message source and origin strictly against configured iframe.
    if (event.source !== this.iframeWindow) {
      return;
    }

    if (event.origin !== this.targetOrigin) {
      console.warn('[PulseMessenger] Blocked message from unexpected origin:', event.origin);
      return;
    }

    // Validate message structure
    const { type, payload, requestId } = event.data;
    if (!type || typeof type !== 'string') {
      console.warn('[PulseMessenger] Invalid message format:', event.data);
      return;
    }

    debugLog('[PulseMessenger] Received message:', { type, payload, requestId });

    // Handle response messages (for pending requests)
    if (type === MESSAGE_TYPES.RESPONSE && requestId) {
      const pending = this.pendingRequests.get(requestId);
      if (pending) {
        clearTimeout(pending.timeout);
        this.pendingRequests.delete(requestId);

        if (payload.error) {
          pending.reject(new Error(payload.error));
        } else {
          pending.resolve(payload.result);
        }
      }
      return;
    }

    // Emit event to registered listeners
    const eventListeners = this.listeners.get(type);
    if (eventListeners) {
      eventListeners.forEach((callback) => {
        try {
          callback(payload);
        } catch (error) {
          console.error('[PulseMessenger] Error in event listener:', error);
        }
      });
    }
  }

  /**
   * Send command to VS Code (with response)
   * @param {string} type - Message type
   * @param {any} payload - Message payload
   * @param {number} timeout - Timeout in milliseconds
   * @returns {Promise<any>} Response from VS Code
   */
  sendCommand(type, payload, timeout = 5000) {
    if (!this.iframeWindow) {
      return Promise.reject(new Error('PulseMessenger not initialized'));
    }

    return new Promise((resolve, reject) => {
      const requestId = `req_${++this.requestIdCounter}_${Date.now()}`;

      // Set timeout
      const timeoutId = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error(`Command timeout: ${type}`));
      }, timeout);

      // Store pending request
      this.pendingRequests.set(requestId, { resolve, reject, timeout: timeoutId });

      // Send message
      const message = { type, payload, requestId };
      this.iframeWindow.postMessage(message, this.targetOrigin);

      debugLog('[PulseMessenger] Sent command:', message);
    });
  }

  /**
   * Subscribe to VS Code events
   * @param {string} type - Event type
   * @param {Function} callback - Event handler
   * @returns {Function} Unsubscribe function
   */
  on(type, callback) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }

    this.listeners.get(type).add(callback);

    // Return unsubscribe function
    return () => {
      const callbacks = this.listeners.get(type);
      if (callbacks) {
        callbacks.delete(callback);
        if (callbacks.size === 0) {
          this.listeners.delete(type);
        }
      }
    };
  }

  /**
   * Unsubscribe from all events of a type
   * @param {string} type - Event type
   */
  off(type) {
    this.listeners.delete(type);
  }

  // ===== Command Methods =====

  /**
   * Open a file in VS Code
   * @param {string} filePath - Absolute or workspace-relative file path
   * @returns {Promise<void>}
   */
  async openFile(filePath) {
    return this.sendCommand(MESSAGE_TYPES.FILE_OPEN, { filePath });
  }

  /**
   * Execute a VS Code command
   * @param {string} command - Command ID (e.g., 'workbench.action.files.save')
   * @param {...any} args - Command arguments
   * @returns {Promise<any>} Command result
   */
  async executeCommand(command, ...args) {
    return this.sendCommand(MESSAGE_TYPES.COMMAND_EXECUTE, { command, args });
  }

  /**
   * Run a command in the integrated terminal
   * @param {string} command - Shell command to execute
   * @returns {Promise<void>}
   */
  async runTerminalCommand(command) {
    return this.sendCommand(MESSAGE_TYPES.TERMINAL_RUN, { command });
  }

  /**
   * Get the currently active file
   * @returns {Promise<string>} Active file path
   */
  async getActiveFile() {
    return this.sendCommand(MESSAGE_TYPES.GET_ACTIVE_FILE, {});
  }

  /**
   * Send a one-way event to VS Code without waiting for a response.
   * @param {string} type - Message type
   * @param {any} payload - Message payload
   */
  postEvent(type, payload) {
    if (!this.iframeWindow) {
      throw new Error('PulseMessenger not initialized');
    }

    const message = { type, payload };
    this.iframeWindow.postMessage(message, this.targetOrigin);
    debugLog('[PulseMessenger] Posted event:', message);
  }

  /**
   * Push normalized Pulse review comments into the embedded editor.
   * @param {Object} payload - Editor-comments response payload
   */
  setReviewComments(payload) {
    this.postEvent(MESSAGE_TYPES.REVIEW_COMMENTS_SET, payload);
  }

  /**
   * Ask the embedded editor to open a review finding.
   * @param {Object} payload - { findingId | finding_id | id }
   */
  openReviewComment(payload) {
    this.postEvent(MESSAGE_TYPES.REVIEW_COMMENT_OPEN, payload);
  }
}

// Singleton instance
let messengerInstance = null;

/**
 * Get or create PulseMessenger singleton
 * @returns {PulseMessenger}
 */
export function getPulseMessenger() {
  if (!messengerInstance) {
    messengerInstance = new PulseMessenger();
  }
  return messengerInstance;
}

/**
 * Destroy singleton instance
 */
export function destroyPulseMessenger() {
  if (messengerInstance) {
    messengerInstance.destroy();
    messengerInstance = null;
  }
}

export default PulseMessenger;
