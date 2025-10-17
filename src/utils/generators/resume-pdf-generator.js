/**
 * Resume PDF Generator
 * Specialized generator for resume documents using the generic PDF utilities
 */

import { StyleSheet } from '@react-pdf/renderer';
import ResumePDF from '@/pages/resume/resumePdf/ResumePDF';
import {
  transformToResumePageFormat,
  generateResumeFileName,
} from '@/utils/resume-data-transformer';
import { createPdfGeneratorFor, generateFileName } from '@/utils/pdf-generator';

/**
 * Resume-specific PDF styles
 */
export const resumePdfStyles = StyleSheet.create({
  page: {
    display: 'flex',
    flexDirection: 'column',
    paddingVertical: 40,
    paddingHorizontal: 30,
    fontSize: 12,
    fontFamily: 'Helvetica',
    lineHeight: 1.625,
    backgroundColor: '#ffffff',
  },
  container: {
    flexDirection: 'column',
  },
  header: {
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#D1D5DB',
    marginBottom: 20,
  },
  name: {
    fontSize: 30,
    fontWeight: 'bold',
    color: '#05339C',
    lineHeight: 1.625,
    fontFamily: 'Helvetica',
  },
  subHeader: {
    fontSize: 16,
    paddingBottom: 10,
    fontWeight: 'bold',
    marginTop: 12,
    marginBottom: 4,
    color: '#05339C',
  },
  titleText: { fontWeight: 'bold' },
  text: { marginBottom: 2, color: '#1F2937' },
  listItem: { marginLeft: 12 },
  sectionSpacing: { marginBottom: 8 },
  logo: { width: 96, height: 96 },
  footer: {
    position: 'absolute',
    bottom: 20,
    left: 30,
    right: 30,
    fontSize: 10,
    color: '#6B7280',
    textAlign: 'right',
  },
});

/**
 * Create a resume PDF generator function
 * This generator is configured specifically for resume documents
 */
export const generateResumePdfBlob = createPdfGeneratorFor(
  ResumePDF,
  transformToResumePageFormat,
  resumePdfStyles
);

/**
 * Generate a resume file name
 * @param {Object} data - Resume data
 * @returns {string} Generated file name
 */
export function getResumeFileName(data) {
  // Use the existing resume file name generator if available
  if (typeof generateResumeFileName === 'function') {
    try {
      return generateResumeFileName(data);
    } catch (e) {
      // Fallback to generic generator
    }
  }

  // Fallback to generic file name generator
  return generateFileName('resume', 'pdf', data);
}

/**
 * Export resume PDF generator configuration
 * This can be registered with the document action registry
 */
export default {
  generateBlob: generateResumePdfBlob,
  getFileName: getResumeFileName,
  styles: resumePdfStyles,
  fileType: 'pdf',
};
