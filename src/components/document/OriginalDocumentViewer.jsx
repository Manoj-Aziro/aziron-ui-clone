import { useState, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { Document, Page, pdfjs } from 'react-pdf';
import { renderAsync } from 'docx-preview';

import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DocumentControls from './DocumentControls';
import { usePanZoom } from '@/hooks/usePanZoom';
import { useIsMobile } from '@/hooks/use-mobile';
import { ensureFileNameExtension } from '@/utils';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const getDocumentType = (file) => ({
  isPdf: file.type === 'application/pdf' || file.name?.endsWith('.pdf'),
  isDocx:
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    file.name?.endsWith('.docx'),
  isImage: file.type?.startsWith('image/'),
});

const decodeBase64Document = (data) => {
  const base64Data = data.includes(',') ? data.split(',')[1] : data;
  const binaryString = atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
};

const getClosestPdfPage = (container) => {
  const containerRect = container.getBoundingClientRect();
  const pages = container.querySelectorAll('[data-page-number]');
  let closestPage = 1;
  let minDistance = Infinity;

  pages.forEach((pageElement) => {
    const pageRect = pageElement.getBoundingClientRect();
    const distance = Math.abs(pageRect.top - containerRect.top);

    if (distance < minDistance) {
      minDistance = distance;
      closestPage = parseInt(pageElement.dataset.pageNumber, 10);
    }
  });

  return closestPage;
};

export default function OriginalDocumentViewer({ file }) {
  // Local zoom state - represents user's zoom level (100% = fit to width)
  const [zoom, setZoom] = useState(100);
  // Fixed page width for consistent rendering across all PDFs
  const [pageWidth, setPageWidth] = useState(595);
  const [numPages, setNumPages] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const docxContainerRef = useRef(null);

  // Responsive breakpoint for mobile/desktop zoom behavior
  const isMobile = useIsMobile();

  // Pan/zoom hooks for each document type
  const {
    containerRef: pdfContainerRef,
    contentRef: pdfContentRef,
    isPanning: isPdfPanning,
    panModeActive: isPdfPanModeActive,
    handlers: pdfHandlers,
  } = usePanZoom({ zoom, enabled: true });
  const {
    containerRef: docxContainerRefPan,
    contentRef: docxContentRef,
    isPanning: isDocxPanning,
    panModeActive: isDocxPanModeActive,
    handlers: docxHandlers,
  } = usePanZoom({ zoom, enabled: true });
  const {
    containerRef: imageContainerRef,
    contentRef: imageContentRef,
    isPanning: isImagePanning,
    panModeActive: isImagePanModeActive,
    handlers: imageHandlers,
  } = usePanZoom({ zoom, enabled: true });

  // Calculate fixed page width to fit in container
  useEffect(() => {
    const calculatePageWidth = () => {
      const container = pdfContainerRef.current || docxContainerRefPan.current;
      if (!container) return;

      const containerWidth = container.offsetWidth;
      const padding = 32; // Account for horizontal padding (px-2 = 4px each side, 8px total) + extra buffer

      // Ensure container has rendered with actual size (not during panel animation)
      // If containerWidth is too small, it means panel is still animating
      if (containerWidth < 100) return;

      // Set fixed width that fits in container
      const availableWidth = containerWidth - padding;
      // Use standard A4 width in pixels at 72 DPI as base (595px)
      // Allow up to 900px for better use of desktop space
      const maxWidth = 900;
      setPageWidth(Math.min(availableWidth, maxWidth));
    };

    // Initial calculation with delay to allow panel animation to complete
    const initialTimeout = setTimeout(calculatePageWidth, 100);

    // Setup ResizeObserver for container size changes
    const container = pdfContainerRef.current || docxContainerRefPan.current;
    let resizeObserver;

    if (container) {
      resizeObserver = new ResizeObserver(() => {
        calculatePageWidth();
      });
      resizeObserver.observe(container);
    }

    // Recalculate on window resize
    const handleResize = () => calculatePageWidth();
    window.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(initialTimeout);
      if (resizeObserver && container) {
        resizeObserver.unobserve(container);
        resizeObserver.disconnect();
      }
      window.removeEventListener('resize', handleResize);
    };
  }, [pdfContainerRef, docxContainerRefPan]);

  // Set initial loading state based on file type
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Check file type
  const { isPdf, isDocx, isImage } = getDocumentType(file);

  // Only use useEffect for DOCX rendering (PDF and images don't need it)
  useEffect(() => {
    if (!file || !isDocx) return;

    const container = docxContainerRef.current;
    if (!container) return;

    let cancelled = false;

    const renderDocx = async () => {
      try {
        setLoading(true);
        setError(null);

        if (cancelled) return;

        // Clear previous content before rendering
        container.replaceChildren();

        await renderAsync(decodeBase64Document(file.data), container, undefined, {
          className: 'docx-wrapper',
          inWrapper: false,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: false,
          experimental: false,
          trimXmlDeclaration: true,
          useBase64URL: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          renderComments: false,
        });

        if (!cancelled) {
          setLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Error loading DOCX:', error);
          setError('Failed to load DOCX document: ' + error.message);
          setLoading(false);
        }
      }
    };

    renderDocx();

    return () => {
      cancelled = true;
    };
  }, [file, isDocx]);

  // Zoom controls
  const handleZoomIn = () => setZoom((prev) => Math.min(200, prev + 10));
  const handleZoomOut = () => setZoom((prev) => Math.max(50, prev - 10));

  // Page navigation handler for PDF
  const handlePageChange = (pageNumber) => {
    if (!isPdf || !pdfContainerRef.current) return;

    const pageElement = pdfContainerRef.current.querySelector(`[data-page-number="${pageNumber}"]`);
    if (pageElement) {
      const container = pdfContainerRef.current;
      const containerRect = container.getBoundingClientRect();
      const pageRect = pageElement.getBoundingClientRect();
      const scrollTop = container.scrollTop + pageRect.top - containerRect.top;

      container.scrollTo({
        top: scrollTop,
        behavior: 'smooth',
      });
      setCurrentPage(pageNumber);
    }
  };

  // Download handler
  const handleDownload = () => {
    if (!file) return;
    const link = document.createElement('a');
    link.href = file.data;
    // Generated/previewed files (e.g. images) may carry a name without an
    // extension; derive one from the MIME type so the download is usable.
    link.download = ensureFileNameExtension(file.name, file.type, file.data);
    link.click();
  };

  const onDocumentLoadSuccess = ({ numPages: loadedPages }) => {
    setNumPages(loadedPages);
  };

  const onDocumentLoadError = (loadError) => {
    console.error('Error loading PDF:', loadError);
    setError('Failed to load PDF document.');
  };

  // Track current page on scroll for PDF
  const handlePdfScroll = () => {
    if (!isPdf || !pdfContainerRef.current || isPdfPanning) return;

    const container = pdfContainerRef.current;
    const closestPage = getClosestPdfPage(container);

    if (closestPage !== currentPage) {
      setCurrentPage(closestPage);
    }
  };

  if (!file) {
    return (
      <div
        className="flex items-center justify-center h-full text-muted-foreground"
        role="alert"
        aria-live="polite"
      >
        <p className="text-sm">No document selected.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-4 h-full text-center"
        role="alert"
        aria-live="assertive"
      >
        <p className="text-sm text-muted-foreground max-w-md">{error}</p>
        <Button variant="default" onClick={handleDownload} aria-label="Download file as fallback">
          Download file
        </Button>
      </div>
    );
  }

  // Don't show loading spinner for DOCX (needs container to render first)
  // Images and PDF handle their own loading states
  if (loading && !error && !isDocx) {
    return (
      <div
        className="flex items-center justify-center h-full"
        role="status"
        aria-live="polite"
        aria-label="Loading document"
      >
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <span className="sr-only">Loading document, please wait...</span>
      </div>
    );
  }

  // Render PDF - All pages with vertical scroll
  if (isPdf) {
    return (
      <div className="flex flex-col h-full">
        {/* Controls Bar */}
        <DocumentControls
          zoom={zoom}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onDownload={handleDownload}
          currentPage={currentPage}
          totalPages={numPages}
          onPageChange={handlePageChange}
        />

        {/* PDF Viewer - All Pages */}
        <div
          ref={pdfContainerRef}
          className="flex-1 overflow-auto bg-gray-100 px-2 py-4 flex justify-center"
          {...pdfHandlers}
          onScroll={handlePdfScroll}
          role="document"
          aria-label={`PDF document: ${file.name || 'Untitled'}`}
          tabIndex={0}
          style={{
            userSelect: isPdfPanModeActive ? 'none' : 'auto',
            alignItems: 'flex-start',
          }}
        >
          <div
            ref={pdfContentRef}
            style={{
              transform: `scale(${zoom / 100})`,
              transformOrigin: isMobile ? 'top left' : 'top center',
              pointerEvents: isPdfPanning ? 'none' : 'auto',
              minWidth: 'min-content',
            }}
          >
            <Document
              file={file.data}
              onLoadSuccess={onDocumentLoadSuccess}
              onLoadError={onDocumentLoadError}
              loading={
                <div className="flex items-center justify-center p-8">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
              }
            >
              {Array.from(new Array(numPages), (el, index) => (
                <div key={`page_${index + 1}`} className="mb-4" data-page-number={index + 1}>
                  <Page
                    pageNumber={index + 1}
                    width={pageWidth}
                    renderTextLayer={true}
                    renderAnnotationLayer={true}
                    className="shadow-lg"
                  />
                </div>
              ))}
            </Document>
          </div>
        </div>
      </div>
    );
  }

  // Render DOCX
  if (isDocx) {
    return (
      <div className="flex flex-col h-full">
        {/* Controls Bar */}
        <DocumentControls
          zoom={zoom}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onDownload={handleDownload}
        />

        <div
          ref={docxContainerRefPan}
          className="flex-1 overflow-auto bg-gray-100 px-2 py-4 flex"
          {...docxHandlers}
          role="document"
          aria-label={`Word document: ${file.name || 'Untitled'}`}
          tabIndex={0}
          style={{
            userSelect: isDocxPanModeActive ? 'none' : 'auto',
            alignItems: 'flex-start',
            justifyContent: isMobile ? 'flex-start' : 'center',
          }}
        >
          <div
            ref={docxContentRef}
            style={{
              transform: `scale(${zoom / 100})`,
              transformOrigin: isMobile ? 'top left' : 'top center',
              pointerEvents: isDocxPanning ? 'none' : 'auto',
              minWidth: 'min-content',
            }}
          >
            <div
              ref={docxContainerRef}
              className="p-4 sm:p-8"
              style={{
                maxWidth: '900px',
                minHeight: '400px',
              }}
            />
            {loading && (
              <div
                className="absolute inset-0 flex items-center justify-center bg-white/90"
                role="status"
                aria-live="polite"
                aria-label="Loading Word document"
              >
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                <span className="sr-only">Loading Word document, please wait...</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Render images
  if (isImage) {
    return (
      <div className="flex flex-col h-full">
        {/* Controls Bar */}
        <DocumentControls
          zoom={zoom}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onDownload={handleDownload}
        />

        <div
          ref={imageContainerRef}
          className="flex-1 min-h-0 overflow-auto bg-gray-100 p-2 sm:p-4 flex items-center justify-center"
          {...imageHandlers}
          role="img"
          aria-label={`Image preview: ${file.name || 'Untitled image'}`}
          tabIndex={0}
          style={{ userSelect: isImagePanModeActive ? 'none' : 'auto' }}
        >
          <div
            ref={imageContentRef}
            style={{
              pointerEvents: isImagePanning ? 'none' : 'auto',
              transform: `scale(${zoom / 100})`,
              transformOrigin: 'center',
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <img
              src={file.data}
              alt={`Preview of ${file.name || 'uploaded image'}`}
              className="max-w-full max-h-full object-contain shadow-lg"
              onLoad={() => setLoading(false)}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex items-center justify-center h-full text-muted-foreground"
      role="alert"
      aria-live="polite"
    >
      <p className="text-sm">Unsupported file type: {file.type}</p>
    </div>
  );
}

OriginalDocumentViewer.propTypes = {
  file: PropTypes.shape({
    name: PropTypes.string,
    type: PropTypes.string,
    data: PropTypes.string,
    size: PropTypes.number,
  }).isRequired,
};
