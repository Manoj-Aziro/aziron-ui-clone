/**
 * Document PDF Generator
 * Generic generator for any document using the generic PDF utilities
 */

import GenericDocumentPDF from '@/templates/pdf/GenericDocumentPDF';
import { createPdfGeneratorFor, generateFileName } from '@/utils/pdf-generator';

/**
 * Generate PDF blob from document data
 * @param {Object} documentData - Generic document data with sections
 * @returns {Promise<Blob>} PDF blob
 */
export async function generateDocumentPdfBlob(documentData) {
  if (!documentData) {
    throw new Error('Document data is required for PDF generation');
  }

  if (!documentData.sections || !Array.isArray(documentData.sections)) {
    throw new Error('Document data must contain a sections array');
  }

  try {
    const generator = createPdfGeneratorFor(GenericDocumentPDF, { documentData });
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
 */
export async function downloadDocumentPdf(documentData, customFileName = null) {
  const generator = createPdfGeneratorFor(GenericDocumentPDF, { documentData });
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
