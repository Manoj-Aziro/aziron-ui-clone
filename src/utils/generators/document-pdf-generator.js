/**
 * Document PDF Generator
 * Renders PaginatedDocument component and captures it as PDF
 */

import { generateFileName } from '@/utils/pdf-generator';
import { renderComponentToPdf } from '@/utils/html-to-pdf';
import PaginatedDocument from '@/components/document/PaginatedDocument';
import GenericDocumentTemplate from '@/templates/GenericDocumentTemplate';

/**
 * Style configuration for PDF documents
 */
const PDF_STYLE_CONFIG = {
  documentWrapper: 'bg-white flex flex-col items-center py-5',
  page: 'w-[794px] bg-white p-[40px] relative flex flex-col font-sans text-[12pt] leading-relaxed text-gray-700 mb-5 min-h-[1122px]',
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
  timelineItem: 'mb-4 break-inside-avoid',
  timelineTitle: 'font-semibold text-gray-900 mb-1 text-[12pt] leading-snug break-after-avoid',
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
  return renderComponentToPdf(PaginatedDocument, {
    Template: TemplateComponent,
    documentData: documentData,
    styleConfig: PDF_STYLE_CONFIG,
  });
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
