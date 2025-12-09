import { useState, useRef, useEffect } from 'react';
import PropTypes from 'prop-types';

import PaginatedDocument from './PaginatedDocument';
import { PDF_STYLE_CONFIG } from '@/templates/resume/styles-config/document-style';
import { PAGE_HEIGHT, PAGE_WIDTH } from '@/constants';
import DocumentControls from './DocumentControls';
import { getTemplateComponent } from '@/utils/template-util';
import { downloadDocx, downloadPdf } from '@/utils/download-util';

export default function ConvertedDocumentViewer({
  documentData,
  dataAttribute = null,
  originalFile = null,
  type = 'resume',
  template = 'professional',
}) {
  // Local zoom state
  const [zoom, setZoom] = useState(100);
  // Page navigation state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const containerRef = useRef(null);

  // Helper function to get page elements
  const getPages = () => {
    if (!containerRef.current) return [];
    return containerRef.current.querySelectorAll('[data-page]');
  };

  // Calculate total pages on mount and when document changes
  useEffect(() => {
    // Use a small delay to ensure DOM is fully rendered
    const timer = setTimeout(() => {
      const pages = getPages();
      if (pages.length > 0) {
        setTotalPages(pages.length);
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [documentData, documentType, templateId]);

  // Zoom controls
  const handleZoomIn = () => setZoom((prev) => Math.min(200, prev + 10));
  const handleZoomOut = () => setZoom((prev) => Math.max(50, prev - 10));

  // Page navigation handler
  const handlePageChange = (pageNumber) => {
    const pageElement = containerRef.current?.querySelector(`[data-page="${pageNumber}"]`);
    if (pageElement) {
      // Scroll to the page
      pageElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setCurrentPage(pageNumber);
    }
  };

  // Track current page on scroll
  const handleScroll = () => {
    const pages = getPages();
    if (pages.length === 0) return;

    // Find which page is currently in view
    const scrollContainer = containerRef.current;
    const scrollTop = scrollContainer.scrollTop;
    const containerTop = scrollContainer.getBoundingClientRect().top;

    let closestPage = 1;
    let minDistance = Infinity;

    pages.forEach((page) => {
      const pageTop = page.getBoundingClientRect().top - containerTop + scrollTop;
      const distance = Math.abs(scrollTop - pageTop);

      if (distance < minDistance) {
        minDistance = distance;
        closestPage = parseInt(page.getAttribute('data-page'), 10);
      }
    });

    if (closestPage !== currentPage) {
      setCurrentPage(closestPage);
    }
  };

  // Download converted document as DOCX with editable text
  const handleDownloadAsDocx = async () => {
    try {
      downloadDocx(documentData, type, template, originalFile?.name);
    } catch (error) {
      console.error('Failed to download as DOCX:', error);
    }
  };

  // Download converted document as PDF using @react-pdf/renderer
  const handleDownloadAsPdf = async () => {
    try {
      downloadPdf(documentData, type, template, originalFile?.name);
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

  // * Get the template for preview from the registry
  const PreviewTemplate = getTemplateComponent(type, template, 'preview');

  if (!PreviewTemplate) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <p className="text-sm">
          Preview template not found: {type}.{template}
        </p>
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
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={handlePageChange}
      />

      {/* Document Content - Vertical Scroll */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto bg-gray-100 flex items-start justify-center px-2 sm:px-4 py-4"
        onScroll={handleScroll}
        {...(dataAttribute && { [dataAttribute]: true })}
      >
        <div
          className="w-full max-w-[595px]"
          style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
        >
          <PaginatedDocument
            Template={PreviewTemplate}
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
  type: PropTypes.string,
  template: PropTypes.string,
  originalFile: PropTypes.shape({
    name: PropTypes.string,
    type: PropTypes.string,
    data: PropTypes.string,
    size: PropTypes.number,
  }),
};
