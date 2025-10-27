import DOMPurify from 'dompurify';

export const formatStatus = (status) => status.charAt(0).toUpperCase() + status.slice(1);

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
