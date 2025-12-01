import { TEMPLATE_REGISTRY } from '@/constants';

/**
 * Helper function to get template component
 * @param {string} documentType - Type of document (e.g., 'cv', 'invoice')
 * @param {string} templateId - Template identifier (e.g., 'standard', 'modern')
 * @param {string} variant - 'preview' or 'download'
 * @returns {Component|null} Template component or null if not found
 */
export function getTemplateComponent(documentType, templateId = 'standard', variant = 'preview') {
  const component = TEMPLATE_REGISTRY[documentType]?.[templateId]?.[variant] || null;
  if (component === null) {
    console.warn(
      `[getTemplateComponent] Template not found: documentType="${documentType}", templateId="${templateId}", variant="${variant}"`
    );
  }
  return component;
}

/**
 * Helper function to get template metadata
 * @param {string} documentType - Type of document
 * @param {string} templateId - Template identifier
 * @returns {Object|null} Template metadata or null if not found
 */
export function getTemplateMetadata(documentType, templateId = 'standard') {
  return TEMPLATE_REGISTRY[documentType]?.[templateId]?.metadata || null;
}

/**
 * Get all available templates for a document type
 * @param {string} documentType - Type of document
 * @returns {Array} Array of template info objects
 */
export function getAvailableTemplates(documentType) {
  const templates = TEMPLATE_REGISTRY[documentType];
  if (!templates) return [];

  return Object.entries(templates).map(([templateId, config]) => ({
    id: templateId,
    ...config.metadata,
  }));
}
