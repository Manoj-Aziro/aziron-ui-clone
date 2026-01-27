import { DOCUMENT_FILE_TYPES, MB, MIME_TYPES_MAP } from '@/constants';
import DOMPurify from 'dompurify';
import { toast } from 'sonner';

export const formatStatus = (status) => status.charAt(0).toUpperCase() + status.slice(1);

/**
 * Check if an error is an abort error
 * Detects both standard AbortError and custom abort messages
 *
 * @param {Error|Object|unknown} error - The error to check
 * @returns {boolean} True if the error represents an abort operation
 */
export const isAbortError = (error) => {
  if (!error) return false;

  // Check for standard AbortError name
  if (error?.name === 'AbortError') return true;

  // Check for custom abort message
  if (typeof error === 'object' && 'message' in error && error.message === 'Aborted') {
    return true;
  }

  return false;
};

/**
 * Sanitize HTML content to prevent XSS attacks
 * Used for rendering user-generated or backend-provided HTML content
 *
 * @param {string} html - HTML content to sanitize
 * @param {Object} options - Optional DOMPurify configuration override
 * @returns {string} Sanitized HTML safe for rendering
 */
export const sanitizeHTML = (html, options = {}) => {
  const defaultConfig = {
    ALLOWED_TAGS: [
      'div',
      'span',
      'p',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'ul',
      'ol',
      'li',
      'strong',
      'em',
      'b',
      'i',
      'u',
      'table',
      'thead',
      'tbody',
      'tr',
      'td',
      'th',
      'img',
      'a',
      'br',
      'hr',
      'section',
      'article',
      'header',
      'footer',
    ],
    ALLOWED_ATTR: ['class', 'style', 'href', 'src', 'alt', 'title', 'target'],
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: true,
    ...options,
  };

  return DOMPurify.sanitize(html, defaultConfig);
};

/**
 * Convert a file to a base64-encoded string
 * @param {*} file - The file to convert
 * @returns {Promise<string>} A promise that resolves to the base64-encoded string
 */
export const convertToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file); // returns "data:application/pdf;base64,JVBERi0xLjc..."
    reader.onload = () => resolve(reader.result);
    reader.onerror = (error) => reject(error);
  });
};

/** Get the file extension from a filename
 * @param {string} filename - The name of the file
 * @returns {string} The file extension (including the dot), or an empty string if none
 */
export const getFileExtension = (filename) => {
  const parts = filename.split('.');
  return parts.length > 1 ? '.' + parts.pop().toLowerCase() : '';
};

// Sanitize and truncate fileName to prevent rendering issues
export const sanitizeFileName = (name) => {
  if (!name) return 'document.pdf';

  // Remove potentially harmful characters (keep alphanumeric, spaces, dots, dashes, underscores)
  let sanitized = name.replace(/[^a-zA-Z0-9.\-_ ]/g, '_');

  // Truncate if too long (max 50 characters, preserve extension)
  if (sanitized.length > 50) {
    const extMatch = sanitized.match(/\.[^.]+$/);
    const ext = extMatch ? extMatch[0] : '';
    const nameWithoutExt = sanitized.substring(0, sanitized.length - ext.length);
    sanitized = nameWithoutExt.substring(0, 47 - ext.length) + '...' + ext;
  }

  return sanitized;
};

/**
 * Normalize MIME type or file type to standard file extension
 * @param {string} fileType - MIME type or file extension
 * @returns {string} Normalized file extension
 */
export const normalizeFileType = (fileType) => {
  if (!fileType) return DOCUMENT_FILE_TYPES.PDF;

  // If already a simple extension, return as-is
  if (!fileType.includes('/')) {
    return fileType.toLowerCase();
  }

  return MIME_TYPES_MAP[fileType.toLowerCase()] || DOCUMENT_FILE_TYPES.PDF;
};

export const getConvertedFilename = (rawFileName, requiredType) => {
  if (!rawFileName && requiredType) return `document-converted.${requiredType}`;

  let filename = '';
  let validFileType = rawFileName.split('.').pop().toLowerCase();
  validFileType = DOCUMENT_FILE_TYPES[validFileType.toUpperCase()];

  if (validFileType) {
    filename = rawFileName.replace(/\.[^/.]+$/, '');
  }

  validFileType = requiredType || DOCUMENT_FILE_TYPES.PDF;

  filename = filename
    ? `${filename}-converted.${validFileType}`
    : `document-converted.${validFileType}`;

  return filename;
};

/**
 * Validate a file for upload
 * Checks file size and type with MIME type + extension fallback
 *
 * @param {File} file - The file to validate
 * @param {Object} options - Validation options
 * @param {number} options.maxSizeMB - Maximum file size in MB (default: 5)
 * @param {string[]} options.allowedMimeTypes - Allowed MIME types
 * @param {string} options.acceptedExtensions - Comma-separated file extensions (e.g., ".pdf,.docx")
 * @returns {string|null} Error message if validation fails, null if valid
 */
export const validateFile = (file, options = {}) => {
  const { maxSizeMB = 5, allowedMimeTypes = [], acceptedExtensions = '' } = options;

  // Validate file size
  const maxSizeBytes = maxSizeMB * MB; // Convert MB to bytes
  if (file.size > maxSizeBytes) {
    return `File "${file.name}" exceeds ${maxSizeMB}MB size limit.`;
  }

  // Validate file type (with extension fallback for files with empty MIME type)
  let isValidType = false;

  // First, try MIME type validation if available
  if (file.type && allowedMimeTypes.includes(file.type)) {
    isValidType = true;
  } else if (!file.type || file.type === '') {
    // Fallback: validate by file extension when MIME type is unavailable
    const fileExt = getFileExtension(file.name);
    const allowedExtensions = acceptedExtensions
      .toLowerCase()
      .split(',')
      .map((ext) => ext.trim());

    if (allowedExtensions.includes(fileExt)) {
      isValidType = true;
    }
  }

  if (!isValidType) {
    return 'Invalid file type. Allowed: PDF, TXT, CSV, Excel, DOC/DOCX, Images';
  }

  return null; // No errors
};

export function logIfNotProd(genericMsg, errMsg) {
  let msg = genericMsg;
  if (import.meta.env.VITE_ENV !== 'prod') {
    msg = errMsg || 'No msg provided';
    console.error(msg);
  }

  toast.error(msg);
}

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
