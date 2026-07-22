import { useState, useRef, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';

import PaginatedDocument from './PaginatedDocument';
import { PDF_STYLE_CONFIG } from '@/templates/resume/styles-config/document-style';
import { PAGE_HEIGHT, PAGE_WIDTH } from '@/constants';
import DocumentControls from './DocumentControls';
import { getTemplateComponent } from '@/utils/template-util';
import { downloadDocx, downloadPdf } from '@/utils/download-util';
import { Spinner } from '@/components/ui/spinner';
import { usePanZoom } from '@/hooks/usePanZoom';

const DOM_RENDER_DELAY = 1000;

// Enhanced preview dimensions for better desktop viewing
// Maintains A4 aspect ratio (1.415) while using more screen space
const PREVIEW_PAGE_WIDTH = 900; // Increased from 595px
const PREVIEW_PAGE_HEIGHT = Math.round(900 * (PAGE_HEIGHT / PAGE_WIDTH)); // Maintains aspect ratio (~1273px)

const ConvertedDocumentLoadingState = () => (
  <div className="flex flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
    <Spinner variant="circle" className="h-7 w-7 text-primary" />
    <div className="space-y-1">
      <p className="text-sm font-semibold text-foreground">Opening your document...</p>
      <p className="text-xs text-muted-foreground">Preparing a crisp preview for you.</p>
    </div>
  </div>
);

export default function ConvertedDocumentViewer({
  documentData,
  dataAttribute = null,
  originalFile = null,
  type = 'resume',
  template = 'professional',
}) {
  // Local zoom state - represents user's zoom level (100% = fit to width)
  const [zoom, setZoom] = useState(100);
  // Calculated scale based on container width
  const [displayScale, setDisplayScale] = useState(1);
  // Page navigation state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  // Loading state
  const [isLoading, setIsLoading] = useState(true);
  const scrollTimeoutRef = useRef(null);

  // Pan and zoom functionality
  const { containerRef, contentRef, isPanning, panModeActive, handlers } = usePanZoom({
    zoom,
    enabled: true,
  });

  // Calculate display scale to fit document width in container
  useEffect(() => {
    const calculateScale = () => {
      if (!containerRef.current) return;

      const containerWidth = containerRef.current.offsetWidth;

      // Skip if container hasn't rendered with actual size yet (panel still animating)
      if (containerWidth < 100) return;

      const documentWidth = PREVIEW_PAGE_WIDTH; // Use preview width constant
      const padding = 16; // Account for horizontal padding/margins in the container

      // Calculate scale to fit document within container
      const availableWidth = containerWidth - padding;
      const fitScale = availableWidth / documentWidth;

      // Use fit scale if document is wider than container, otherwise use 1 (100%)
      setDisplayScale(Math.min(fitScale, 1));
    };

    // Initial calculation with delay to allow panel animation to complete
    const initialTimeout = setTimeout(calculateScale, 100);

    // Setup ResizeObserver for container size changes
    const container = containerRef.current;
    let resizeObserver;

    if (container) {
      resizeObserver = new ResizeObserver(() => {
        calculateScale();
      });
      resizeObserver.observe(container);
    }

    // Recalculate on window resize
    const handleResize = () => calculateScale();
    window.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(initialTimeout);
      if (resizeObserver && container) {
        resizeObserver.unobserve(container);
        resizeObserver.disconnect();
      }
      window.removeEventListener('resize', handleResize);
    };
  }, [containerRef]);

  // Helper function to get page elements
  const getPages = useCallback(() => {
    if (!contentRef.current) return [];
    return contentRef.current.querySelectorAll('[data-page]');
  }, [contentRef]);

  // Calculate total pages on mount and when document changes
  useEffect(() => {
    const startLoadingTimer = setTimeout(() => {
      setIsLoading(true);
    }, 0);

    // Use a small delay to ensure DOM is fully rendered
    const timer = setTimeout(() => {
      const pages = getPages();
      if (pages.length > 0) {
        setTotalPages(pages.length);
        setIsLoading(false);
      } else {
        // If no pages found, wait a bit longer
        setTimeout(() => {
          const retryPages = getPages();
          if (retryPages.length > 0) {
            setTotalPages(retryPages.length);
          }
          setIsLoading(false);
        }, 200);
      }
    }, DOM_RENDER_DELAY);

    return () => {
      clearTimeout(startLoadingTimer);
      clearTimeout(timer);
      // Clean up scroll timeout on unmount
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, [documentData, getPages, type, template]);

  // Zoom controls
  const handleZoomIn = () => setZoom((prev) => Math.min(200, prev + 10));
  const handleZoomOut = () => setZoom((prev) => Math.max(50, prev - 10));

  // Page navigation handler
  const handlePageChange = (pageNumber) => {
    const pageElement = contentRef.current?.querySelector(`[data-page="${pageNumber}"]`);
    if (pageElement && containerRef.current) {
      // Get container and page positions
      const container = containerRef.current;
      const containerRect = container.getBoundingClientRect();
      const pageRect = pageElement.getBoundingClientRect();

      // Calculate scroll position to center the page
      const scrollTop = container.scrollTop + pageRect.top - containerRect.top;

      container.scrollTo({
        top: scrollTop,
        behavior: 'smooth',
      });
      setCurrentPage(pageNumber);
    }
  };

  // Track current page on scroll (throttled)
  const handleScroll = () => {
    // Skip during panning to avoid conflicts
    if (isPanning) return;

    // Clear existing timeout
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }

    // Throttle scroll updates to once every 100ms
    scrollTimeoutRef.current = setTimeout(() => {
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
          closestPage = Number.parseInt(page.dataset.page, 10);
        }
      });

      if (closestPage !== currentPage) {
        setCurrentPage(closestPage);
      }
    }, 100);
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

  if (!documentData || Object.keys(documentData).length === 0) {
    return (
      <div
        className="flex items-center justify-center h-full text-muted-foreground"
        role="alert"
        aria-live="polite"
      >
        <div className="text-center">
          <p className="text-sm font-medium">No converted data available</p>
          <p className="text-xs mt-1">The document conversion did not produce any data</p>
        </div>
      </div>
    );
  }

  // * Get the template for preview from the registry
  const PreviewTemplate = getTemplateComponent(type, template, 'preview');

  if (!PreviewTemplate) {
    return (
      <div
        className="flex items-center justify-center h-full text-muted-foreground"
        role="alert"
        aria-live="polite"
      >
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
        className="flex-1 overflow-auto bg-gray-100 flex items-start justify-start px-2 py-4 relative"
        onScroll={handleScroll}
        {...handlers}
        {...(dataAttribute && { [dataAttribute]: true })}
        role="document"
        aria-label={`Converted ${type} document${originalFile?.name ? `: ${originalFile.name}` : ''}`}
        aria-busy={isLoading}
        tabIndex={0}
        style={{
          userSelect: panModeActive ? 'none' : 'auto',
        }}
      >
        {isLoading && (
          <div
            className="absolute inset-0 z-10 flex min-h-[280px] items-center justify-center bg-gray-100/80"
            role="status"
            aria-live="polite"
            aria-label="Opening your document"
          >
            <ConvertedDocumentLoadingState />
          </div>
        )}
        <div
          ref={contentRef}
          className="inline-block"
          style={{
            transform: `scale(${(displayScale * zoom) / 100})`,
            // Scale from the top-left so a page wider than the (possibly shrunken)
            // container stays fully visible and left-aligned instead of being
            // centered and clipped on the right. When the page fits, margin:auto
            // still centers it and the origin is a no-op (scale is 1).
            transformOrigin: 'top left',
            opacity: isLoading ? 0 : 1,
            transition: 'opacity 0.2s ease-in-out',
            pointerEvents: isPanning ? 'none' : 'auto',
            width: `${PREVIEW_PAGE_WIDTH}px`,
            maxWidth: `${PREVIEW_PAGE_WIDTH}px`,
            marginLeft: 'auto',
            marginRight: 'auto',
          }}
        >
          <PaginatedDocument
            Template={PreviewTemplate}
            documentData={documentData}
            styleConfig={PDF_STYLE_CONFIG}
            pageHeight={PREVIEW_PAGE_HEIGHT}
            pageWidth={PREVIEW_PAGE_WIDTH}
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
