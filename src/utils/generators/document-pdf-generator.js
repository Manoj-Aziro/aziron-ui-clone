/**
 * Document PDF Generator
 * Renders PaginatedDocument component and captures it as PDF
 */

import { generateFileName } from '@/utils/pdf-generator';
import { renderComponentToPdf } from '@/utils/html-to-pdf';
import GenericDocumentTemplate from '@/templates/GenericDocumentTemplate';

/**
 * Generate PDF blob by rendering PaginatedDocument
 * @param {Object} documentData - Generic document data
 * @param {React.Component} TemplateComponent - Template component to use
 * @returns {Promise<Blob>} PDF blob
 */
export async function generateDocumentPdfBlob(
  documentData,
  TemplateComponent = GenericDocumentTemplate
) {
  if (!documentData) {
    throw new Error('Document data is required for PDF generation');
  }

  // Use renderComponentToPdf from html-to-pdf.js
  return renderComponentToPdf(documentData, TemplateComponent);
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
