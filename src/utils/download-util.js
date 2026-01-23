import React from 'react';
import { pdf } from '@react-pdf/renderer';
import { Packer } from 'docx';

import { getTemplateComponent } from './template-util';
import { DOCUMENT_ACTION_TYPES } from '@/constants';

export const downloadPdf = async (documentData, type, template, originalFileName = null) => {
  try {
    if (!documentData) {
      console.error('No document data available for PDF download');
      return;
    }
    // Extract filename: use originalFileName or metadata title/filename
    const baseFileName =
      originalFileName ||
      documentData?.metadata?.title ||
      documentData?.metadata?.filename ||
      'document';

    // Remove any existing extension and add .pdf
    const fileName = baseFileName.replace(/\.[^/.]+$/, '') + '.pdf';

    // Get download template from registry
    const DownloadTemplate = getTemplateComponent(
      type,
      template,
      DOCUMENT_ACTION_TYPES.DOWNLOAD,
      'pdf'
    );

    if (!DownloadTemplate) {
      console.error(
        `Download template not found: ${type}.${template}.${DOCUMENT_ACTION_TYPES.DOWNLOAD}.pdf`
      );
      return;
    }

    // Generate PDF blob using @react-pdf/renderer
    const blob = await pdf(React.createElement(DownloadTemplate, { documentData })).toBlob();

    // Create download link
    downloadBlob(blob, fileName);
  } catch (error) {
    console.error('Failed to download as PDF:', error);
  }
};

export const downloadDocx = async (documentData, type, template, originalFileName = null) => {
  try {
    if (!documentData) {
      console.error('No document data available for DOCX download');
      return;
    }

    // Extract filename: use originalFileName or metadata title/filename
    const baseFileName =
      originalFileName ||
      documentData?.metadata?.title ||
      documentData?.metadata?.filename ||
      'document';

    // Remove any existing extension and add .docx
    const fileName = baseFileName.replace(/\.[^/.]+$/, '') + '.docx';
    // Get DOCX template from registry (using 'docx' variant)
    const DocxTemplate = getTemplateComponent(
      type,
      template,
      DOCUMENT_ACTION_TYPES.DOWNLOAD,
      'docx'
    );

    if (!DocxTemplate) {
      console.error(
        `DOCX template not found: ${type}.${template}.${DOCUMENT_ACTION_TYPES.DOWNLOAD}.docx`
      );
      return;
    }

    // Generate DOCX document using template
    const doc = await DocxTemplate({ documentData });

    // Generate docx blob
    const blob = await Packer.toBlob(doc);

    // Create download link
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
export function downloadBlob(blob, fileName) {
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
