import { useState, useRef } from 'react';
import PropTypes from 'prop-types';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { Packer } from 'docx';

import PaginatedDocument from './PaginatedDocument';
import GenericDocumentTemplate from '@/templates/GenericDocumentTemplate';
import { PDF_STYLE_CONFIG } from '@/templates/styles-config/document-style';
import { PAGE_HEIGHT, PAGE_WIDTH } from '@/constants';
import DocumentControls from './DocumentControls';
import { convertDataToDocxWithHeader } from '@/utils/document-helper';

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

  // Download converted document as DOCX with editable text
  const handleDownloadAsDocx = async () => {
    try {
      if (!documentData) {
        console.error('No document data available for DOCX download');
        return;
      }

      // Convert document data to DOCX with header (same logic as template preview)
      const doc = await convertDataToDocxWithHeader(documentData);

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

      // Render each page separately with maximum quality
      for (let i = 0; i < pages.length; i++) {
        const pageElement = pages[i];

        // Use 4x scale for ultra-high quality (higher than device pixel ratio)
        const scale = 4;

        const canvas = await html2canvas(pageElement, {
          scale: scale,
          useCORS: true,
          logging: false,
          letterRendering: true,
          allowTaint: false,
          backgroundColor: '#ffffff',
          windowWidth: pageElement.scrollWidth,
          windowHeight: pageElement.scrollHeight,
          imageTimeout: 0,
          removeContainer: true,
          foreignObjectRendering: false, // Use native rendering for better quality
          onclone: (clonedDoc) => {
            // Apply maximum quality text rendering
            const clonedElement = clonedDoc.querySelector('[data-page]');
            if (clonedElement) {
              // Apply crisp text rendering
              clonedElement.style.fontSmooth = 'always';
              clonedElement.style.webkitFontSmoothing = 'antialiased';
              clonedElement.style.mozOsxFontSmoothing = 'grayscale';
              clonedElement.style.textRendering = 'optimizeLegibility';
              clonedElement.style.imageRendering = 'high-quality';

              // Ensure all text elements have maximum quality
              const textElements = clonedElement.querySelectorAll('*');
              textElements.forEach((el) => {
                el.style.webkitFontSmoothing = 'antialiased';
                el.style.mozOsxFontSmoothing = 'grayscale';
              });
            }
          },
        });

        // Create high-quality image data
        const imgData = canvas.toDataURL('image/png', 1.0);

        // Calculate dimensions to maintain aspect ratio
        const imgWidth = PAGE_WIDTH;
        const imgHeight = PAGE_HEIGHT;

        if (i > 0) {
          pdf.addPage();
        }

        // Add image with no compression and high quality
        pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight, undefined, 'NONE');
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
