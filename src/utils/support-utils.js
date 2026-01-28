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
 * Email validation regex pattern (RFC 5322 simplified)
 * Matches standard email format: local@domain.tld
 */
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validate email format
 * @param {string} email - Email address to validate
 * @returns {boolean} True if email is valid, false otherwise
 */
export const validateEmail = (email) => {
  if (!email || typeof email !== 'string') return false;
  return EMAIL_REGEX.test(email.trim());
};

/**
 * Validate required field (non-empty after trimming)
 * @param {string} value - Value to validate
 * @returns {boolean} True if value is non-empty, false otherwise
 */
export const validateRequired = (value) => {
  if (value === null || value === undefined) return false;
  return typeof value === 'string' && value.trim().length > 0;
};

/**
 * Validate support form data
 * @param {Object} formData - Form data object
 * @param {string} formData.username - User's name
 * @param {string} formData.email - User's email
 * @param {string} formData.issueDescription - Issue description
 * @returns {Object} Validation result with isValid boolean and optional error message
 */
export const validateSupportForm = (formData) => {
  if (!validateRequired(formData?.username)) {
    return { isValid: false, error: 'Please enter your name' };
  }
  if (!validateRequired(formData?.email)) {
    return { isValid: false, error: 'Please enter your email' };
  }
  if (!validateEmail(formData.email)) {
    return { isValid: false, error: 'Please enter a valid email address' };
  }
  if (!validateRequired(formData?.issueDescription)) {
    return { isValid: false, error: 'Please describe the issue' };
  }
  return { isValid: true };
};

/**
 * Validate form and handle field-level errors with focus management
 * This combines validation with UI feedback logic
 *
 * @param {Object} formData - Form data to validate
 * @param {Function} setFieldErrors - State setter for field errors
 * @param {Function} showToast - Toast notification function
 * @returns {boolean} True if valid, false if validation failed
 */
export const validateAndFocusErrors = (formData, setFieldErrors, showToast) => {
  const validation = validateSupportForm(formData);

  if (!validation.isValid) {
    showToast(validation.error);

    // Determine which field has the error and focus it
    if (validation.error.includes('name')) {
      setFieldErrors({ username: validation.error });
      document.getElementById('username')?.focus();
    } else if (validation.error.includes('email')) {
      setFieldErrors({ email: validation.error });
      document.getElementById('email')?.focus();
    } else if (validation.error.includes('issue')) {
      setFieldErrors({ issueDescription: validation.error });
      document.getElementById('issueDescription')?.focus();
    }

    return false;
  }

  return true;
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
