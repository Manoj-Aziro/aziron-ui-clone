import { TEMPLATE_REGISTRY } from '@/constants';

/**
 * Helper function to get template component
 * @param {string} type - Type of document (e.g., 'resume', 'invoice')
 * @param {string} template - Template identifier (e.g., 'professional', 'modern')
 * @param {string} variant - 'preview' or 'download'
 * @returns {Component|null} Template component or null if not found
 */
export function getTemplateComponent(
  type,
  template = 'professional',
  variant = 'preview',
  format = 'pdf'
) {
  let component = null;

  if (variant === 'download') {
    component = TEMPLATE_REGISTRY[type]?.[template]?.download?.[format] || null;
  } else {
    component = TEMPLATE_REGISTRY[type]?.[template]?.[variant] || null;
  }

  if (component === null) {
    console.warn(
      `[getTemplateComponent] Template not found: type="${type}", template="${template}", variant="${variant}", format="${format}"`
    );
  }
  return component;
}

/**
 * Helper function to get template metadata
 * @param {string} type - Type of document
 * @param {string} template - Template identifier
 * @returns {Object|null} Template metadata or null if not found
 */
export function getTemplateMetadata(type, template = 'professional') {
  return TEMPLATE_REGISTRY[type]?.[template]?.metadata || null;
}

/**
 * Get all available templates for a document type
 * @param {string} type - Type of document
 * @returns {Array} Array of template info objects
 */
export function getAvailableTemplates(type) {
  const templates = TEMPLATE_REGISTRY[type];
  if (!templates) return [];

  return Object.entries(templates).map(([template, config]) => ({
    id: template,
    ...config.metadata,
  }));
}
