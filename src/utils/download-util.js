import React from 'react';
import { pdf } from '@react-pdf/renderer';
import { Packer } from 'docx';

import { getConvertedFilename } from '.';
import { getTemplateComponent } from './template-util';
import { createDownloadableDocx } from '@/templates/resume/download/docx/professionalDlTemplate';

export const downloadPdf = async (documentData, type, template, originalFileName) => {
  try {
    if (!documentData) {
      console.error('No document data available for PDF download');
      return;
    }

    // Get download template from registry
    const DownloadTemplate = getTemplateComponent(type, template, 'download');
    if (!DownloadTemplate) {
      console.error(`Download template not found: ${type}.${template}.download`);
      return;
    }

    const fileName = getConvertedFilename(originalFileName);

    // Generate PDF blob using @react-pdf/renderer
    const blob = await pdf(React.createElement(DownloadTemplate, { documentData })).toBlob();

    // Create download link
    downloadBlob(blob, fileName);
  } catch (error) {
    console.error('Failed to download as PDF:', error);
  }
};

export const downloadDocx = async (documentData, originalFileName) => {
  try {
    if (!documentData) {
      console.error('No document data available for DOCX download');
      return;
    }

    // Convert document data to DOCX with header (same logic as template preview)
    const doc = await createDownloadableDocx(documentData);

    const fileName = getConvertedFilename(originalFileName, 'docx');

    // Generate and download
    const blob = await Packer.toBlob(doc);
    downloadBlob(blob, fileName);
  } catch (error) {
    console.error('Failed to download as DOCX:', error);
  }
};

/**
 * Download a blob to user's device
 * @param {Blob} blob - The blob to download
 * @param {string} fileName - The file name
 */
function downloadBlob(blob, fileName) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';

  document.body.appendChild(link);
  link.click();

  // Cleanup
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}
