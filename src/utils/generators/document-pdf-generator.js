/**
 * Document PDF Generator
 * Generic generator for any document using HTML-to-PDF conversion
 */

import { renderComponentToPdf } from '@/utils/html-to-pdf';
import { generateFileName } from '@/utils/pdf-generator';
import StaticDocumentPage from '@/components/document/StaticDocumentPage';

/**
 * Default style configuration for PDF documents
 * Uses Tailwind CSS classes for consistent styling
 */
const DEFAULT_STYLE_CONFIG = {
  documentWrapper: 'flex flex-col',
  page: 'w-[794px] bg-white shadow-lg p-[40px] relative flex flex-col font-sans text-[12pt] leading-relaxed text-gray-700 mb-5 min-h-[1122px]',
  logoContainer: 'mb-4',
  logo: 'h-24 w-24',
  header: 'mb-1 pb-4 border-b border-gray-300',
  nameSection: 'mb-5',
  name: 'text-[32pt] font-bold text-[#05339C] mb-2 tracking-wide',
  contactInfo: 'mt-1',
  contactItem: 'text-[11pt] text-gray-700 mb-0.5 leading-snug',
  content: 'py-2',
  section: 'mb-6',
  sectionTitle: 'text-xl font-semibold text-[#05339C] mt-4 mb-2 leading-relaxed font-sans',
  text: 'text-gray-700 mb-1 leading-relaxed font-sans',
  paragraph: 'text-gray-700 mb-2 leading-relaxed font-sans text-justify',
  keyValueContainer: 'mb-2',
  timelineContainer: 'space-y-4',
  timelineItem: 'mb-4',
  timelineTitle: 'font-semibold text-gray-900 mb-1 text-[12pt] leading-snug',
  timelineOrganization: 'font-normal text-gray-900',
  timelineDate: 'font-normal text-gray-900',
  timelineDescription: 'text-gray-700 mb-1 leading-snug',
  list: 'space-y-1 mt-1',
  listItem: 'ps-4 ml-4 list-disc text-gray-700 leading-relaxed font-sans',
  tagsContainer: 'flex flex-wrap gap-2 mt-2',
  tag: 'px-3 py-1 bg-gray-100 text-gray-700 rounded text-sm',
  cardsContainer: 'space-y-3',
  card: 'p-4 bg-gray-50 rounded',
  cardTitle: 'font-semibold text-gray-900 mb-1',
  cardMetadata: 'flex gap-3 mt-2 text-sm text-gray-600',
  cardMetadataItem: '',
  footer: 'absolute bottom-[40px] left-[40px] right-[40px] text-right text-[10pt] text-gray-500',
};

/**
 * Generate PDF blob from document data
 * @param {Object} documentData - Generic document data with sections
 * @param {React.Component} TemplateComponent - HTML template component to use (e.g., GenericDocumentTemplate)
 * @param {Object} styleConfig - Optional custom style configuration (defaults to DEFAULT_STYLE_CONFIG)
 * @returns {Promise<Blob>} PDF blob
 */
export async function generateDocumentPdfBlob(
  documentData,
  TemplateComponent,
  styleConfig = DEFAULT_STYLE_CONFIG
) {
  if (!documentData) {
    throw new Error('Document data is required for PDF generation');
  }

  if (!TemplateComponent) {
    throw new Error('Template component is required for PDF generation');
  }

  if (!documentData.sections || !Array.isArray(documentData.sections)) {
    throw new Error('Document data must contain a sections array');
  }

  try {
    // Use StaticDocumentPage to wrap the template with proper page structure
    // This is a simplified version without dynamic pagination, optimized for PDF generation
    const blob = await renderComponentToPdf(StaticDocumentPage, {
      Template: TemplateComponent,
      documentData,
      styleConfig,
      header: documentData.header || null,
    });
    return blob;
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
 * @param {React.Component} TemplateComponent - HTML template component to use
 */
export async function downloadDocumentPdf(documentData, customFileName = null, TemplateComponent) {
  if (!TemplateComponent) {
    throw new Error('Template component is required for PDF generation');
  }

  // Generate PDF blob
  const blob = await generateDocumentPdfBlob(documentData, TemplateComponent);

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
