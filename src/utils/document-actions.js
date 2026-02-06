/**
 * Generic Document Actions Handler
 * Provides a scalable framework for handling various document actions from adaptive cards
 * Supports multiple file types (PDF, DOCX, etc.) and action types (download, preview, share, etc.)
 */

import { DEV_ENV, DOCUMENT_ACTION_TYPES } from '@/constants';
import { normalizeFileType } from '.';

/**
 * Base class for document action handlers
 * Extend this class to create specific action handlers
 */
export class DocumentActionHandler {
  constructor(config = {}) {
    this.config = config;
  }

  /**
   * Execute the action
   * @param {Object} actionData - The action data from adaptive card
   * @returns {Promise<any>}
   */
  async execute(actionData) {
    void actionData;
    throw new Error('execute() must be implemented by subclass');
  }

  /**
   * Validate action data
   * @param {Object} actionData - The action data to validate
   * @returns {boolean}
   */
  validate(actionData) {
    return actionData && typeof actionData === 'object';
  }
}

/**
 * Download action handler
 * Handles downloading documents in various formats
 */
export class DownloadActionHandler extends DocumentActionHandler {
  async execute(actionData, messageId = null) {
    if (DEV_ENV) {
      console.log('🔴 DownloadActionHandler.execute called:', {
        action: actionData.action,
        messageId,
      });
    }

    if (!this.validate(actionData)) {
      throw new Error('Invalid action data for download');
    }

    const parsedData = actionData?.parsedData?.data;

    const options = {
      originalFileName: actionData?.parsedData?.name,
      originalFileType: normalizeFileType(actionData?.parsedData?.type),
      documentType: actionData.documentType,
      documentTemplate: actionData.documentTemplate,
    };

    await this.getGenerator(parsedData, options, messageId);
  }

  /**
   * Generate file blob based on type
   * @param {Object} data - Document data
   * @param {string} fileType - File type to generate
   * @param {Object} options - Additional options
   * @param {string} messageId - Optional message ID for tracking
   * @returns {Promise<Blob>}
   */
  async getGenerator(data, options = {}, messageId = null) {
    if (DEV_ENV) {
      console.log('⚡ DownloadActionHandler.getGenerator called:', {
        hasData: !!data,
        options,
      });
    }

    const fileType = options.originalFileType || 'pdf';

    const generator = this.config.generators?.[fileType];

    if (!generator) {
      throw new Error(`No generator found for file type: ${fileType}`);
    }

    if (typeof generator !== 'function') {
      throw new Error(`Generator for ${fileType} is not a function`);
    }

    if (DEV_ENV) {
      console.log('⚡ Calling generator for file type:', fileType);
    }

    return await generator(data, options, messageId);
  }

  validate(actionData) {
    const hasData = actionData.parsedData?.data;
    const BlobCtor = globalThis.Blob;
    const hasBlob = BlobCtor ? actionData.blob instanceof BlobCtor : false;
    return super.validate(actionData) && (hasBlob || hasData);
  }
}

/**
 * Preview action handler
 * Handles previewing documents
 */
export class PreviewActionHandler extends DocumentActionHandler {
  async execute(actionData) {
    if (!this.validate(actionData)) {
      throw new Error('Invalid action data for preview');
    }

    const { onPreview } = this.config;

    if (typeof onPreview !== 'function') {
      throw new Error('Preview callback not configured');
    }

    return onPreview(actionData);
  }

  validate(actionData) {
    // Support both old structure (actionData.data) and new structure (actionData.parsedData)
    return super.validate(actionData) && (actionData.data || actionData.parsedData);
  }
}

/**
 * Share action handler
 * Handles sharing documents via Web Share API or custom methods
 */
export class ShareActionHandler extends DocumentActionHandler {
  async execute(actionData) {
    if (!this.validate(actionData)) {
      throw new Error('Invalid action data for share');
    }

    const parsedData = actionData.parsedData;
    let fileType = parsedData?.type;

    // Normalize MIME type to file extension (same as DownloadActionHandler)
    fileType = normalizeFileType(fileType);

    const data = parsedData?.data;
    const fileName = parsedData?.name || actionData.fileName || `document.${fileType}`;

    // Check if Web Share API is available
    if (navigator.share) {
      return this.shareViaWebAPI(data, fileName, fileType);
    }

    // Fallback to custom share method
    const { onShare } = this.config;
    if (typeof onShare === 'function') {
      return onShare(actionData);
    }

    throw new Error('Share functionality not available');
  }

  async shareViaWebAPI(data, fileName, fileType) {
    const BlobCtor = globalThis.Blob;
    const FileCtor = globalThis.File;

    // Generate file if needed
    const blob =
      BlobCtor && data instanceof BlobCtor ? data : await this.generateFile(data, fileType);

    if (!FileCtor) {
      throw new Error('File API not available');
    }

    const file = new FileCtor([blob], fileName, { type: blob.type });

    await navigator.share({
      files: [file],
      title: fileName,
    });

    return { success: true };
  }

  async generateFile(data, fileType) {
    const generator = this.config.generators?.[fileType];
    if (!generator) {
      throw new Error(`No generator found for file type: ${fileType}`);
    }
    return await generator(data);
  }
}

/**
 * Print action handler
 * Handles printing documents
 */
export class PrintActionHandler extends DocumentActionHandler {
  async execute(actionData) {
    if (!this.validate(actionData)) {
      throw new Error('Invalid action data for print');
    }

    const { onPrint } = this.config;

    if (typeof onPrint === 'function') {
      return onPrint(actionData);
    }

    // Default print behavior using window.print()
    window.print();
    return { success: true };
  }
}

/**
 * Document Action Registry
 * Centralized registry for all document action handlers
 */
export class DocumentActionRegistry {
  constructor(config = {}) {
    this.handlers = new Map();
    this.config = config;
    this.registerDefaultHandlers();
  }

  /**
   * Register default action handlers
   */
  registerDefaultHandlers() {
    this.register(
      DOCUMENT_ACTION_TYPES.DOWNLOAD,
      new DownloadActionHandler(this.config.download || {})
    );
    this.register(
      DOCUMENT_ACTION_TYPES.PREVIEW,
      new PreviewActionHandler(this.config.preview || {})
    );
    this.register(DOCUMENT_ACTION_TYPES.SHARE, new ShareActionHandler(this.config.share || {}));
    this.register(DOCUMENT_ACTION_TYPES.PRINT, new PrintActionHandler(this.config.print || {}));
  }

  /**
   * Register a custom action handler
   * @param {string} actionType - The action type
   * @param {DocumentActionHandler} handler - The handler instance
   */
  register(actionType, handler) {
    if (!(handler instanceof DocumentActionHandler)) {
      throw new Error('Handler must be an instance of DocumentActionHandler');
    }
    this.handlers.set(actionType, handler);
  }

  /**
   * Unregister an action handler
   * @param {string} actionType - The action type to unregister
   */
  unregister(actionType) {
    this.handlers.delete(actionType);
  }

  /**
   * Get a registered handler
   * @param {string} actionType - The action type
   * @returns {DocumentActionHandler|null}
   */
  getHandler(actionType) {
    return this.handlers.get(actionType) || null;
  }

  /**
   * Execute an action using the registered handler
   * @param {string} actionType - The action type
   * @param {Object} actionData - The action data
   * @param {string} messageId - Optional message ID for tracking
   * @returns {Promise<any>}
   */
  async execute(actionType, actionData, messageId = null) {
    const handler = this.getHandler(actionType);

    if (!handler) {
      throw new Error(`No handler registered for action type: ${actionType}`);
    }

    return await handler.execute(actionData, messageId);
  }

  /**
   * Check if an action type is registered
   * @param {string} actionType - The action type to check
   * @returns {boolean}
   */
  hasHandler(actionType) {
    return this.handlers.has(actionType);
  }
}

/**
 * Create a document action registry with configuration
 * @param {Object} config - Configuration for action handlers
 * @returns {DocumentActionRegistry}
 */
export function createDocumentActionRegistry(config = {}) {
  return new DocumentActionRegistry(config);
}

/**
 * Helper function to handle adaptive card actions
 * This is a convenience wrapper around the registry
 * @param {Object} actionData - Action data from adaptive card
 * @param {DocumentActionRegistry} registry - The action registry to use
 * @param {string} messageId - Optional message ID for tracking
 * @returns {Promise<any>}
 */
export async function handleAdaptiveCardAction(actionData, registry, messageId = null) {
  if (!actionData || !actionData.action) {
    throw new Error('Invalid action data: missing action type');
  }

  const actionType = actionData.action;
  return await registry.execute(actionType, actionData, messageId);
}

/**
 * Extract action metadata from adaptive card action data
 * @param {Object} actionData - Raw action data from adaptive card
 * @returns {Object} Normalized action metadata
 */
export function extractActionMetadata(actionData) {
  // Extract document type and template from parsedData.metadata
  const metadata = actionData.parsedData?.metadata || {};
  const documentType = metadata.type || 'resume';
  const documentTemplate = metadata.template || 'professional';

  return {
    action: actionData.action,
    parsedData: actionData.parsedData,
    metadata: actionData.metadata || {},
    originalFile: actionData.originalFile,
    documentType,
    documentTemplate,
  };
}
