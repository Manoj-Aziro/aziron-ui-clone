/**
 * Document PDF Generator
 * Renders documents as PDF using @react-pdf/renderer for consistent, high-quality output
 */

import React from 'react';
import { pdf } from '@react-pdf/renderer';

/**
 * Generate PDF blob by rendering with @react-pdf/renderer
 * @param {Object} documentData - Generic document data
 * @param {React.Component} TemplateComponent - Template component to use for PDF generation
 * @param {Object} options - Additional options (type, template)
 * @returns {Promise<Blob>} PDF blob
 */
export async function generateDocumentPdfBlob(documentData, TemplateComponent) {
  if (!documentData) {
    throw new Error('Document data is required for PDF generation');
  }

  if (!TemplateComponent) {
    throw new Error('Template component is required for PDF generation');
  }

  // Use @react-pdf/renderer for consistent PDF generation (same as ConvertedDocumentViewer)
  const blob = await pdf(React.createElement(TemplateComponent, { documentData })).toBlob();
  return blob;
}
