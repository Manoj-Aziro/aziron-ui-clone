/**
 * Google Analytics Event Tracking Utility
 * Provides functions to track custom events in Google Analytics
 */

/**
 * Send a custom event to Google Analytics
 * @param {string} eventName - The name of the event
 * @param {Object} eventParams - Additional parameters for the event
 */
export const trackEvent = (eventName, eventParams = {}) => {
  if (typeof window !== 'undefined' && window.gtag) {
    window.gtag('event', eventName, eventParams);
  } else {
    console.warn('Google Analytics is not initialized');
  }
};

/**
 * Track document formatting success
 * @param {Object} params - Document formatting parameters
 * @param {string} params.fileName - Name of the document
 * @param {string} params.fileType - Type of the document (e.g., 'pdf', 'docx')
 * @param {number} params.fileSize - Size of the document in bytes
 * @param {string} params.agentId - ID of the agent that processed the document
 * @param {string} params.model - Model used for processing
 */
export const trackDocumentFormattingSuccess = ({
  fileName,
  fileType,
  fileSize,
  agentId,
  model,
}) => {
  trackEvent('document_formatting_success', {
    event_category: 'Document Formatting',
    event_label: fileName,
    file_type: fileType,
    file_size_kb: Math.round(fileSize / 1024),
    agent_id: agentId,
    model: model || 'unknown',
  });
};

/**
 * Track document formatting failure
 * @param {Object} params - Document formatting parameters
 * @param {string} params.fileName - Name of the document
 * @param {string} params.fileType - Type of the document (e.g., 'pdf', 'docx')
 * @param {number} params.fileSize - Size of the document in bytes
 * @param {string} params.agentId - ID of the agent that processed the document
 * @param {string} params.errorMessage - Error message describing the failure
 * @param {string} params.errorType - Type of error (e.g., 'network', 'parsing', 'server')
 */
export const trackDocumentFormattingFailure = ({
  fileName,
  fileType,
  fileSize,
  agentId,
  errorMessage,
  errorType,
}) => {
  trackEvent('document_formatting_failure', {
    event_category: 'Document Formatting',
    event_label: fileName,
    file_type: fileType,
    file_size_kb: Math.round(fileSize / 1024),
    agent_id: agentId,
    error_message: errorMessage,
    error_type: errorType,
  });
};

/**
 * Track chat message success
 * @param {Object} params - Chat message parameters
 * @param {string} params.agentId - ID of the agent
 * @param {string} params.model - Model used for the response
 * @param {boolean} params.hasFileAttachment - Whether the message had file attachments
 */
export const trackChatSuccess = ({ agentId, model, hasFileAttachment = false }) => {
  trackEvent('chat_message_success', {
    event_category: 'Chat',
    agent_id: agentId,
    model: model || 'unknown',
    has_file_attachment: hasFileAttachment,
  });
};

/**
 * Track chat message failure
 * @param {Object} params - Chat message parameters
 * @param {string} params.agentId - ID of the agent
 * @param {string} params.errorMessage - Error message describing the failure
 * @param {boolean} params.hasFileAttachment - Whether the message had file attachments
 */
export const trackChatFailure = ({ agentId, errorMessage, hasFileAttachment = false }) => {
  trackEvent('chat_message_failure', {
    event_category: 'Chat',
    agent_id: agentId,
    error_message: errorMessage,
    has_file_attachment: hasFileAttachment,
  });
};
