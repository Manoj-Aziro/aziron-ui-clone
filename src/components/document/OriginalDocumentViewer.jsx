import { useState, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { Document, Page, pdfjs } from 'react-pdf';
import { renderAsync } from 'docx-preview';

import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DocumentControls from './DocumentControls';
import { usePanZoom } from '@/hooks/usePanZoom';
import { useIsMobile } from '@/hooks/use-mobile';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

/* global atob */

// Configure PDF.js worker with fallback strategy
// Priority: 1. Local worker, 2. CDN fallback
const configureWorker = () => {
  const localWorkerUrl = `${window.location.origin}/pdf.worker.min.mjs`;
  const cdnWorkerUrl = `https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.worker.min.mjs`;

  // Try local worker first, fallback to CDN if it fails
  pdfjs.GlobalWorkerOptions.workerSrc = localWorkerUrl;

  // Test if local worker is accessible, fallback to CDN if not
  fetch(localWorkerUrl, { method: 'HEAD' })
    .then((response) => {
      if (!response.ok || !response.headers.get('content-type')?.includes('javascript')) {
        console.warn('Local PDF worker not available or wrong MIME type, using CDN fallback');
        pdfjs.GlobalWorkerOptions.workerSrc = cdnWorkerUrl;
      }
    })
    .catch(() => {
      console.warn('Failed to fetch local PDF worker, using CDN fallback');
      pdfjs.GlobalWorkerOptions.workerSrc = cdnWorkerUrl;
    });
};

configureWorker();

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
  const pdfPanZoom = usePanZoom({ zoom, enabled: true });
  const docxPanZoom = usePanZoom({ zoom, enabled: true });
  const imagePanZoom = usePanZoom({ zoom, enabled: true });

  // Calculate fixed page width to fit in container
  useEffect(() => {
    const calculatePageWidth = () => {
      const container = pdfPanZoom.containerRef.current || docxPanZoom.containerRef.current;
      if (!container) return;

      const containerWidth = container.offsetWidth;
      const padding = 32; // Account for horizontal padding (px-2 = 4px each side, 8px total) + extra buffer

      // Set fixed width that fits in container
      const availableWidth = containerWidth - padding;
      // Use standard A4 width in pixels at 72 DPI as base (595px)
      // Ensure it fits in the container but doesn't exceed 800px for readability
      const standardWidth = 595;
      setPageWidth(Math.min(availableWidth, standardWidth));
    };

    calculatePageWidth();

    // Recalculate on window resize
    const handleResize = () => calculatePageWidth();
    window.addEventListener('resize', handleResize);

    return () => window.removeEventListener('resize', handleResize);
  }, [pdfPanZoom.containerRef, docxPanZoom.containerRef]);

  // Set initial loading state based on file type
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Check file type
  const isPdf = file.type === 'application/pdf' || file.name?.endsWith('.pdf');
  const isDocx =
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    file.name?.endsWith('.docx');
  const isImage = file.type?.startsWith('image/');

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

        const base64Data = file.data.includes(',') ? file.data.split(',')[1] : file.data;
        const binaryString = atob(base64Data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        if (cancelled) return;

        // Clear previous content before rendering
        container.replaceChildren();

        await renderAsync(bytes.buffer, container, undefined, {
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
    if (!isPdf || !pdfPanZoom.containerRef.current) return;

    const pageElement = pdfPanZoom.containerRef.current.querySelector(
      `[data-page-number="${pageNumber}"]`
    );
    if (pageElement) {
      const container = pdfPanZoom.containerRef.current;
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
    link.download = file.name || 'document';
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
    if (!isPdf || !pdfPanZoom.containerRef.current || pdfPanZoom.isPanning) return;

    const container = pdfPanZoom.containerRef.current;
    const containerRect = container.getBoundingClientRect();
    const pages = container.querySelectorAll('[data-page-number]');

    let closestPage = 1;
    let minDistance = Infinity;

    pages.forEach((pageElement) => {
      const pageRect = pageElement.getBoundingClientRect();
      const distance = Math.abs(pageRect.top - containerRect.top);

      if (distance < minDistance) {
        minDistance = distance;
        closestPage = parseInt(pageElement.getAttribute('data-page-number'), 10);
      }
    });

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
          ref={pdfPanZoom.containerRef}
          className="flex-1 overflow-auto bg-gray-100 px-2 py-4 flex justify-center"
          {...pdfPanZoom.handlers}
          onScroll={handlePdfScroll}
          role="document"
          aria-label={`PDF document: ${file.name || 'Untitled'}`}
          tabIndex={0}
          style={{
            userSelect: pdfPanZoom.panModeActive ? 'none' : 'auto',
            alignItems: 'flex-start',
          }}
        >
          <div
            ref={pdfPanZoom.contentRef}
            style={{
              transform: `scale(${zoom / 100})`,
              transformOrigin: isMobile ? 'top left' : 'top center',
              pointerEvents: pdfPanZoom.isPanning ? 'none' : 'auto',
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
          ref={docxPanZoom.containerRef}
          className="flex-1 overflow-auto bg-gray-100 px-2 py-4 flex"
          {...docxPanZoom.handlers}
          role="document"
          aria-label={`Word document: ${file.name || 'Untitled'}`}
          tabIndex={0}
          style={{
            userSelect: docxPanZoom.panModeActive ? 'none' : 'auto',
            alignItems: 'flex-start',
            justifyContent: isMobile ? 'flex-start' : 'center',
          }}
        >
          <div
            ref={docxPanZoom.contentRef}
            style={{
              transform: `scale(${zoom / 100})`,
              transformOrigin: isMobile ? 'top left' : 'top center',
              pointerEvents: docxPanZoom.isPanning ? 'none' : 'auto',
              minWidth: 'min-content',
            }}
          >
            <div
              ref={docxContainerRef}
              className="p-4 sm:p-8"
              style={{
                maxWidth: '800px',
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
          ref={imagePanZoom.containerRef}
          className="flex-1 overflow-auto bg-gray-100 p-2 sm:p-4 flex justify-center"
          {...imagePanZoom.handlers}
          role="img"
          aria-label={`Image preview: ${file.name || 'Untitled image'}`}
          tabIndex={0}
          style={{
            userSelect: imagePanZoom.panModeActive ? 'none' : 'auto',
            alignItems: 'flex-start',
          }}
        >
          <div
            ref={imagePanZoom.contentRef}
            style={{
              pointerEvents: imagePanZoom.isPanning ? 'none' : 'auto',
              transform: `scale(${zoom / 100})`,
              transformOrigin: isMobile ? 'top left' : 'top center',
              minWidth: 'min-content',
            }}
          >
            <img
              src={file.data}
              alt={`Preview of ${file.name || 'uploaded image'}`}
              className="max-w-full h-auto shadow-lg"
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
