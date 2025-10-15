import { pdf } from '@react-pdf/renderer';
import { StyleSheet } from '@react-pdf/renderer';

import ResumePDF from '@/pages/resume/resumePdf/ResumePDF';
import { transformToResumePageFormat, generateResumeFileName } from '@/utils/resume-data-transformer';

// PDF Styles (matching the format expected by ResumePDF)
const pdfStyles = StyleSheet.create({
  page: {
    display: 'flex',
    flex: 'column',
    paddingVertical: '40px',
    paddingHorizontal: '30px',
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
 * Generate and download resume as PDF
 * @param {Object} resumeData - Resume data in our internal format
 * @returns {Promise<void>}
 */
export const downloadResumePDF = async (resumeData) => {
  try {
    // Transform data to PDF format
    const transformedData = transformToResumePageFormat(resumeData);

    if (!transformedData) {
      throw new Error('Failed to transform resume data');
    }

    // Generate PDF blob
    const blob = await pdf(<ResumePDF resumeData={transformedData} styles={pdfStyles} />).toBlob();

    // Create download link
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = generateResumeFileName(resumeData);
    document.body.appendChild(link);
    link.click();

    // Cleanup
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Failed to generate PDF:', error);
    throw error;
  }
};

/**
 * Resume Download Handler Component
 * Provides download functionality for resume PDF
 */
export default function ResumeDownloadHandler({ resumeData, onSuccess, onError }) {
  const handleDownload = async () => {
    try {
      await downloadResumePDF(resumeData);
      if (onSuccess) {
        onSuccess();
      }
    } catch (error) {
      if (onError) {
        onError(error);
      }
    }
  };

  // This component doesn't render anything, it's just a utility
  // You can call handleDownload directly
  return null;
}
