/**
 * Document PDF Generator
 * Renders documents as PDF using @react-pdf/renderer for consistent, high-quality output
 */

import React from 'react';
import { pdf } from '@react-pdf/renderer';
import { generateFileName } from '@/utils/pdf-generator';
import { getTemplateComponent } from '../template-util';

/**
 * Generate PDF blob by rendering with @react-pdf/renderer
 * @param {Object} documentData - Generic document data
 * @param {React.Component} TemplateComponent - Template component to use for PDF generation
 * @param {Object} options - Additional options (documentType, templateId)
 * @returns {Promise<Blob>} PDF blob
 */
export async function generateDocumentPdfBlob(
  documentData,
  TemplateComponent = null,
  options = {}
) {
  if (!documentData) {
    throw new Error('Document data is required for PDF generation');
  }

  // If no TemplateComponent provided, get from registry
  if (!TemplateComponent) {
    const documentType = options.documentType || 'cv';
    const templateId = options.templateId || 'standard';
    TemplateComponent = getTemplateComponent(documentType, templateId, 'download');

    if (!TemplateComponent) {
      throw new Error(`Template not found: ${documentType}.${templateId}.download`);
    }
  }

  // Use @react-pdf/renderer for consistent PDF generation (same as ConvertedDocumentViewer)
  const blob = await pdf(React.createElement(TemplateComponent, { documentData })).toBlob();
  return blob;
}

/**
 * Generate document file name
 * @param {Object} documentData - Document data
 * @returns {string} Generated file name
 */
export function getDocumentFileName(documentData) {
  const type = documentData?.metadata?.type || 'document';
  const author = documentData?.metadata?.author;

  if (author) {
    return generateFileName(`${author}-${type}`, 'pdf');
  }

  return generateFileName(type, 'pdf');
}

/**
 * Download document as PDF by capturing the preview
 * @param {Object} documentData - Document data (used for filename)
 * @param {string} customFileName - Optional custom file name
 */
export async function downloadDocumentPdf(documentData, customFileName = null) {
  // Generate PDF blob from preview
  const blob = await generateDocumentPdfBlob(documentData);

  // Create download link
  const fileName = customFileName || getDocumentFileName(documentData);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';

  document.body.appendChild(link);
  link.click();

  // Cleanup
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Export document PDF generator configuration
 */
export default {
  generateBlob: generateDocumentPdfBlob,
  getFileName: getDocumentFileName,
  download: downloadDocumentPdf,
  fileType: 'pdf',
};
