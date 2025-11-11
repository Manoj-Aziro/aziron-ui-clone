import { useState, useRef } from 'react';
import PropTypes from 'prop-types';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { Document, Packer, Paragraph, ImageRun } from 'docx';

import PaginatedDocument from './PaginatedDocument';
import GenericDocumentTemplate from '@/templates/GenericDocumentTemplate';
import { PDF_STYLE_CONFIG } from '@/templates/styles-config/document-style';
import { PAGE_HEIGHT, PAGE_WIDTH } from '@/constants';
import DocumentControls from './DocumentControls';

/* global atob */

export default function ConvertedDocumentViewer({
  documentData,
  dataAttribute = null,
  originalFile = null,
}) {
  // Local zoom state
  const [zoom, setZoom] = useState(100);
  const containerRef = useRef(null);

  // Zoom controls
  const handleZoomIn = () => setZoom((prev) => Math.min(200, prev + 10));
  const handleZoomOut = () => setZoom((prev) => Math.max(50, prev - 10));

  // Download converted document as DOCX with embedded images
  const handleDownloadAsDocx = async () => {
    try {
      // Find the document wrapper
      const wrapperElement = containerRef.current?.querySelector(
        '[class*="flex flex-col items-center"]'
      );
      if (!wrapperElement) {
        console.error('Could not find document element to download');
        return;
      }

      // Get all pages
      const pages = wrapperElement.querySelectorAll('[data-page]');

      if (pages.length === 0) {
        console.error('No pages found to download');
        return;
      }

      // Temporarily show all pages
      const originalDisplays = [];
      pages.forEach((page, index) => {
        originalDisplays[index] = page.style.display;
        page.style.display = 'flex';
      });

      // Wait for layout
      await new Promise((resolve) => setTimeout(resolve, 50));

      // Render each page to image
      const imageDataArray = [];
      for (let i = 0; i < pages.length; i++) {
        const pageElement = pages[i];

        const canvas = await html2canvas(pageElement, {
          scale: 1.5, // Reduced from 2 to 1.5 for smaller file size while maintaining quality
          useCORS: true,
          logging: false,
          letterRendering: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
        });

        // Convert canvas to base64 JPEG with compression for smaller file size
        const imgData = canvas.toDataURL('image/jpeg', 0.85);
        // Remove the data:image/jpeg;base64, prefix
        const base64Data = imgData.split(',')[1];

        imageDataArray.push({
          data: base64Data,
          width: canvas.width,
          height: canvas.height,
        });
      }

      // Restore original display states
      pages.forEach((page, index) => {
        page.style.display = originalDisplays[index];
      });

      // Create DOCX document with images
      const sections = imageDataArray.map((imgData) => {
        // Convert base64 to Uint8Array
        const binaryString = atob(imgData.data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        return {
          properties: {},
          children: [
            new Paragraph({
              children: [
                new ImageRun({
                  data: bytes,
                  transformation: {
                    width: 600,
                    height: Math.round((imgData.height / imgData.width) * 600),
                  },
                }),
              ],
            }),
          ],
        };
      });

      const doc = new Document({
        sections,
      });

      // Generate and download
      const blob = await Packer.toBlob(doc);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;

      // Generate filename: if original file exists, use its name with .docx extension
      // Otherwise use 'converted-document.docx'
      let filename = 'converted-document.docx';
      if (originalFile?.name) {
        const baseName = originalFile.name.replace(/\.[^/.]+$/, '');
        filename = `${baseName}-converted.docx`;
      }

      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to download as DOCX:', error);
    }
  };

  // Download converted document as PDF
  const handleDownloadAsPdf = async () => {
    try {
      // Find the document wrapper
      const wrapperElement = containerRef.current?.querySelector(
        '[class*="flex flex-col items-center"]'
      );
      if (!wrapperElement) {
        console.error('Could not find document element to download');
        return;
      }

      // Get all pages
      const pages = wrapperElement.querySelectorAll('[data-page]');

      if (pages.length === 0) {
        console.error('No pages found to download');
        return;
      }

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: [PAGE_WIDTH, PAGE_HEIGHT],
      });

      // Temporarily show all pages by setting display flex
      const originalDisplays = [];
      pages.forEach((page, index) => {
        originalDisplays[index] = page.style.display;
        page.style.display = 'flex';
      });

      // Wait for layout
      await new Promise((resolve) => setTimeout(resolve, 50));

      // Render each page separately
      for (let i = 0; i < pages.length; i++) {
        const pageElement = pages[i];

        const canvas = await html2canvas(pageElement, {
          scale: 1.5, // Reduced from 2 to 1.5 for smaller file size while maintaining quality
          useCORS: true,
          logging: false,
          letterRendering: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
        });

        // Use JPEG with compression instead of PNG for much smaller file size
        const imgData = canvas.toDataURL('image/jpeg', 0.85);
        const imgWidth = PAGE_WIDTH;
        const imgHeight = PAGE_HEIGHT;

        if (i > 0) {
          pdf.addPage();
        }

        // Use JPEG format with MEDIUM compression
        pdf.addImage(imgData, 'JPEG', 0, 0, imgWidth, imgHeight, undefined, 'MEDIUM');
      }

      // Restore original display states
      pages.forEach((page, index) => {
        page.style.display = originalDisplays[index];
      });

      // Generate filename: if original file exists, use its name with .pdf extension
      // Otherwise use 'converted-document.pdf'
      let filename = 'converted-document.pdf';
      if (originalFile?.name) {
        const baseName = originalFile.name.replace(/\.[^/.]+$/, '');
        filename = `${baseName}-converted.pdf`;
      }

      pdf.save(filename);
    } catch (error) {
      console.error('Failed to download as PDF:', error);
    }
  };

  if (!documentData) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <p className="text-sm">No converted data available</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Controls Bar with Download Selector */}
      <DocumentControls
        zoom={zoom}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        showFormatSelector={true}
        onDownloadPdf={handleDownloadAsPdf}
        onDownloadDocx={handleDownloadAsDocx}
      />

      {/* Document Content - Vertical Scroll */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto bg-gray-100 flex items-start justify-center px-2 sm:px-4 py-4"
        {...(dataAttribute && { [dataAttribute]: true })}
      >
        <div
          className="w-full max-w-[595px]"
          style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
        >
          <PaginatedDocument
            Template={GenericDocumentTemplate}
            documentData={documentData}
            styleConfig={PDF_STYLE_CONFIG}
            pageHeight={PAGE_HEIGHT}
            pageWidth={PAGE_WIDTH}
          />
        </div>
      </div>
    </div>
  );
}

ConvertedDocumentViewer.propTypes = {
  documentData: PropTypes.object,
  dataAttribute: PropTypes.string,
  originalFile: PropTypes.shape({
    name: PropTypes.string,
    type: PropTypes.string,
    data: PropTypes.string,
    size: PropTypes.number,
  }),
};
