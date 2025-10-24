/**
 * Document PDF Generator
 * Generic generator for any document using the generic PDF utilities
 */

import { createPdfGeneratorFor, generateFileName } from '@/utils/pdf-generator';

/**
 * Generate PDF blob from document data
 * @param {Object} documentData - Generic document data with sections
 * @param {React.Component} PdfComponent - PDF template component to use
 * @returns {Promise<Blob>} PDF blob
 */
export async function generateDocumentPdfBlob(documentData, PdfComponent) {
  if (!documentData) {
    throw new Error('Document data is required for PDF generation');
  }

  if (!PdfComponent) {
    throw new Error('PDF component is required for PDF generation');
  }

  if (!documentData.sections || !Array.isArray(documentData.sections)) {
    throw new Error('Document data must contain a sections array');
  }

  try {
    const generator = createPdfGeneratorFor(PdfComponent, { documentData });
    return await generator.generateBlob();
  } catch (error) {
    throw new Error(`Failed to generate PDF: ${error.message}`);
  }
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
 * Download document as PDF
 * @param {Object} documentData - Document data
 * @param {string} customFileName - Optional custom file name
 * @param {React.Component} PdfComponent - PDF template component to use
 */
export async function downloadDocumentPdf(documentData, customFileName = null, PdfComponent) {
  if (!PdfComponent) {
    throw new Error('PDF component is required for PDF generation');
  }

  const generator = createPdfGeneratorFor(PdfComponent, { documentData });
  const fileName = customFileName || getDocumentFileName(documentData);
  await generator.download(fileName);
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
