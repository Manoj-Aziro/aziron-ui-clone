/**
 * Support System Utilities
 * Validation and helper functions for the support/contact system
 */

// Constants
export const MAX_DESCRIPTION_LENGTH = 1000;
export const SUPPORT_MOCK_DELAY_MS = 1500;
export const DESCRIPTION_WARNING_THRESHOLD = 0.9; // 90% of max length
export const AUTO_FOCUS_DELAY_MS = 100;

/**
 * Validate issue description
 * @param {string} description - Issue description to validate
 * @returns {Object} Validation result with isValid boolean and optional error message
 */
export const validateIssueDescription = (description) => {
  if (!description || typeof description !== 'string') {
    return { isValid: false, error: 'Please describe the issue' };
  }

  const trimmed = description.trim();

  if (trimmed.length === 0) {
    return { isValid: false, error: 'Please describe the issue' };
  }

  if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
    return {
      isValid: false,
      error: `Description must be ${MAX_DESCRIPTION_LENGTH} characters or less`,
    };
  }

  return { isValid: true };
};

/**
 * Capture comprehensive error context for support requests
 * Includes stack trace, component info, and browser details
 *
 * @param {Error|Object} error - Error object to capture
 * @param {Object} additionalContext - Additional context to include
 * @returns {Object} Comprehensive error details
 */
export const captureErrorContext = (error, additionalContext = {}) => {
  const errorContext = {
    message: error?.message || (error ? String(error) : 'Unknown error'),
    timestamp: new Date().toISOString(),
    stack: error?.stack || null,
    name: error?.name || 'Error',
    ...additionalContext,
  };

  // Capture browser and environment info
  if (typeof window !== 'undefined') {
    errorContext.userAgent = navigator?.userAgent || 'Unknown';
    errorContext.url = window?.location?.href || 'Unknown';
    errorContext.viewport = {
      width: window?.innerWidth || 0,
      height: window?.innerHeight || 0,
    };
  }

  return errorContext;
};

/**
 * Suggest an appropriate support category based on error message content
 * Analyzes the error message and returns the most relevant category
 *
 * @param {string|null} errorMessage - Error message to analyze
 * @returns {string} Suggested category value ('agent_error', 'upload_issue', 'preview_problem', 'conversion_failed', 'performance', or 'other')
 */
export const suggestSupportCategory = (errorMessage) => {
  if (!errorMessage || typeof errorMessage !== 'string') {
    return 'agent_error'; // default
  }

  const message = errorMessage.toLowerCase();

  // Check more specific patterns first to avoid false matches

  // Conversion errors (check before 'file' to avoid conflicts)
  if (message.includes('convert') || message.includes('conversion')) {
    return 'conversion_failed';
  }

  // Preview and viewing errors (check before 'file' to avoid conflicts)
  if (message.includes('preview') || message.includes('view')) {
    return 'preview_problem';
  }

  // File upload related errors
  if (message.includes('upload') || message.includes('file')) {
    return 'upload_issue';
  }

  // Performance issues
  if (
    message.includes('slow') ||
    message.includes('performance') ||
    message.includes('timeout') ||
    message.includes('hang') ||
    message.includes('freeze')
  ) {
    return 'performance';
  }

  // Default to agent error
  return 'agent_error';
};
