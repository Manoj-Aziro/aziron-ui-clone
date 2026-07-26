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

const DocumentLoadingState = ({ className = '' }) => (
  <div
    className={`flex h-full min-h-[280px] flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground ${className}`}
    role="status"
    aria-live="polite"
    aria-label="Opening your document"
  >
    <Loader2 className="h-7 w-7 animate-spin text-primary" />
    <div className="space-y-1">
      <p className="text-sm font-semibold text-foreground">Opening your document...</p>
      <p className="text-xs text-muted-foreground">Preparing a crisp preview for you.</p>
    </div>
  </div>
);

DocumentLoadingState.propTypes = {
  className: PropTypes.string,
};

const decodeBase64Document = (data) => {
  const base64Data = data.includes(',') ? data.split(',')[1] : data;
  const binaryString = atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.codePointAt(i);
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
      closestPage = Number.parseInt(pageElement.dataset.pageNumber, 10);
    }
  });

  return closestPage;
};

function NoDocumentState() {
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

function DocumentErrorState({ error, onDownload }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-4 h-full text-center"
      role="alert"
      aria-live="assertive"
    >
      <p className="text-sm text-muted-foreground max-w-md">{error}</p>
      <Button variant="default" onClick={onDownload} aria-label="Download file as fallback">
        Download file
      </Button>
    </div>
  );
}

DocumentErrorState.propTypes = {
  error: PropTypes.string,
  onDownload: PropTypes.func,
};

function PdfDocumentView({
  currentPage,
  file,
  handlePdfScroll,
  isMobile,
  isPdfPanning,
  isPdfPanModeActive,
  numPages,
  onDocumentLoadError,
  onDocumentLoadSuccess,
  onDownload,
  onPageChange,
  onZoomIn,
  onZoomOut,
  pageWidth,
  pdfContainerRef,
  pdfContentRef,
  pdfHandlers,
  zoom,
}) {
  return (
    <div className="flex flex-col h-full">
      {/* Controls Bar */}
      <DocumentControls
        zoom={zoom}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onDownload={onDownload}
        currentPage={currentPage}
        totalPages={numPages}
        onPageChange={onPageChange}
      />

      {/* PDF Viewer - All Pages */}
      <div
        ref={pdfContainerRef}
        className="flex-1 overflow-auto bg-gray-100 px-2 py-4 flex justify-center"
        {...pdfHandlers}
        onScroll={handlePdfScroll}
        aria-label={`PDF document: ${file.name || 'Untitled'}`}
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
            loading={<DocumentLoadingState className="p-8" />}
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

PdfDocumentView.propTypes = {
  currentPage: PropTypes.number,
  file: PropTypes.shape({
    data: PropTypes.string,
    name: PropTypes.string,
  }).isRequired,
  handlePdfScroll: PropTypes.func,
  isMobile: PropTypes.bool,
  isPdfPanning: PropTypes.bool,
  isPdfPanModeActive: PropTypes.bool,
  numPages: PropTypes.number,
  onDocumentLoadError: PropTypes.func,
  onDocumentLoadSuccess: PropTypes.func,
  onDownload: PropTypes.func,
  onPageChange: PropTypes.func,
  onZoomIn: PropTypes.func,
  onZoomOut: PropTypes.func,
  pageWidth: PropTypes.number,
  pdfContainerRef: PropTypes.object,
  pdfContentRef: PropTypes.object,
  pdfHandlers: PropTypes.object,
  zoom: PropTypes.number,
};

function DocxDocumentView({
  docxContainerRef,
  docxContainerRefPan,
  docxContentRef,
  docxHandlers,
  file,
  isDocxPanning,
  isDocxPanModeActive,
  isMobile,
  loading,
  onDownload,
  onZoomIn,
  onZoomOut,
  zoom,
}) {
  return (
    <div className="flex flex-col h-full">
      {/* Controls Bar */}
      <DocumentControls
        zoom={zoom}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onDownload={onDownload}
      />

      <div
        ref={docxContainerRefPan}
        className="flex-1 overflow-auto bg-gray-100 px-2 py-4 flex"
        {...docxHandlers}
        aria-label={`Word document: ${file.name || 'Untitled'}`}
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
          {loading && <DocumentLoadingState className="absolute inset-0 bg-white/90" />}
        </div>
      </div>
    </div>
  );
}

DocxDocumentView.propTypes = {
  docxContainerRef: PropTypes.object,
  docxContainerRefPan: PropTypes.object,
  docxContentRef: PropTypes.object,
  docxHandlers: PropTypes.object,
  file: PropTypes.shape({
    name: PropTypes.string,
  }).isRequired,
  isDocxPanning: PropTypes.bool,
  isDocxPanModeActive: PropTypes.bool,
  isMobile: PropTypes.bool,
  loading: PropTypes.bool,
  onDownload: PropTypes.func,
  onZoomIn: PropTypes.func,
  onZoomOut: PropTypes.func,
  zoom: PropTypes.number,
};

function ImageDocumentView({
  file,
  imageContainerRef,
  imageContentRef,
  imageHandlers,
  isImagePanning,
  isImagePanModeActive,
  onDownload,
  onImageLoad,
  onZoomIn,
  onZoomOut,
  zoom,
}) {
  return (
    <div className="flex flex-col h-full">
      {/* Controls Bar */}
      <DocumentControls
        zoom={zoom}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onDownload={onDownload}
      />

      <div
        ref={imageContainerRef}
        className="flex-1 min-h-0 overflow-auto bg-gray-100 p-2 sm:p-4 flex items-center justify-center"
        {...imageHandlers}
        role="img"
        aria-label={`Image preview: ${file.name || 'Untitled image'}`}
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
            onLoad={onImageLoad}
          />
        </div>
      </div>
    </div>
  );
}

ImageDocumentView.propTypes = {
  file: PropTypes.shape({
    data: PropTypes.string,
    name: PropTypes.string,
  }).isRequired,
  imageContainerRef: PropTypes.object,
  imageContentRef: PropTypes.object,
  imageHandlers: PropTypes.object,
  isImagePanning: PropTypes.bool,
  isImagePanModeActive: PropTypes.bool,
  onDownload: PropTypes.func,
  onImageLoad: PropTypes.func,
  onZoomIn: PropTypes.func,
  onZoomOut: PropTypes.func,
  zoom: PropTypes.number,
};

function UnsupportedDocumentState({ type }) {
  return (
    <div
      className="flex items-center justify-center h-full text-muted-foreground"
      role="alert"
      aria-live="polite"
    >
      <p className="text-sm">Unsupported file type: {type}</p>
    </div>
  );
}

UnsupportedDocumentState.propTypes = {
  type: PropTypes.string,
};

function useDocumentPageWidth(pdfContainerRef, docxContainerRefPan, setPageWidth) {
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
  }, [pdfContainerRef, docxContainerRefPan, setPageWidth]);
}

function useDocxRendering(file, isDocx, docxContainerRef, setLoading, setError) {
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
  }, [file, isDocx, docxContainerRef, setLoading, setError]);
}

function DocumentContent({
  currentPage,
  docxContainerRef,
  docxContainerRefPan,
  docxContentRef,
  docxHandlers,
  error,
  file,
  handleDownload,
  handlePageChange,
  handlePdfScroll,
  imageContainerRef,
  imageContentRef,
  imageHandlers,
  isDocx,
  isDocxPanning,
  isDocxPanModeActive,
  isImage,
  isImagePanning,
  isImagePanModeActive,
  isMobile,
  isPdf,
  isPdfPanning,
  isPdfPanModeActive,
  loading,
  numPages,
  onDocumentLoadError,
  onDocumentLoadSuccess,
  onZoomIn,
  onZoomOut,
  pageWidth,
  pdfContainerRef,
  pdfContentRef,
  pdfHandlers,
  setLoading,
  zoom,
}) {
  if (!file) {
    return <NoDocumentState />;
  }

  if (error) {
    return <DocumentErrorState error={error} onDownload={handleDownload} />;
  }

  // Don't show loading spinner for DOCX (needs container to render first)
  // Images and PDF handle their own loading states
  if (loading && !error && !isDocx) {
    return <DocumentLoadingState />;
  }

  // Render PDF - All pages with vertical scroll
  if (isPdf) {
    return (
      <PdfDocumentView
        currentPage={currentPage}
        file={file}
        handlePdfScroll={handlePdfScroll}
        isMobile={isMobile}
        isPdfPanning={isPdfPanning}
        isPdfPanModeActive={isPdfPanModeActive}
        numPages={numPages}
        onDocumentLoadError={onDocumentLoadError}
        onDocumentLoadSuccess={onDocumentLoadSuccess}
        onDownload={handleDownload}
        onPageChange={handlePageChange}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        pageWidth={pageWidth}
        pdfContainerRef={pdfContainerRef}
        pdfContentRef={pdfContentRef}
        pdfHandlers={pdfHandlers}
        zoom={zoom}
      />
    );
  }

  // Render DOCX
  if (isDocx) {
    return (
      <DocxDocumentView
        docxContainerRef={docxContainerRef}
        docxContainerRefPan={docxContainerRefPan}
        docxContentRef={docxContentRef}
        docxHandlers={docxHandlers}
        file={file}
        isDocxPanning={isDocxPanning}
        isDocxPanModeActive={isDocxPanModeActive}
        isMobile={isMobile}
        loading={loading}
        onDownload={handleDownload}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        zoom={zoom}
      />
    );
  }

  // Render images
  if (isImage) {
    return (
      <ImageDocumentView
        file={file}
        imageContainerRef={imageContainerRef}
        imageContentRef={imageContentRef}
        imageHandlers={imageHandlers}
        isImagePanning={isImagePanning}
        isImagePanModeActive={isImagePanModeActive}
        onDownload={handleDownload}
        onImageLoad={() => setLoading(false)}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        zoom={zoom}
      />
    );
  }

  return <UnsupportedDocumentState type={file.type} />;
}

DocumentContent.propTypes = {
  currentPage: PropTypes.number,
  docxContainerRef: PropTypes.object,
  docxContainerRefPan: PropTypes.object,
  docxContentRef: PropTypes.object,
  docxHandlers: PropTypes.object,
  error: PropTypes.string,
  file: PropTypes.shape({
    data: PropTypes.string,
    name: PropTypes.string,
    type: PropTypes.string,
  }),
  handleDownload: PropTypes.func,
  handlePageChange: PropTypes.func,
  handlePdfScroll: PropTypes.func,
  imageContainerRef: PropTypes.object,
  imageContentRef: PropTypes.object,
  imageHandlers: PropTypes.object,
  isDocx: PropTypes.bool,
  isDocxPanning: PropTypes.bool,
  isDocxPanModeActive: PropTypes.bool,
  isImage: PropTypes.bool,
  isImagePanning: PropTypes.bool,
  isImagePanModeActive: PropTypes.bool,
  isMobile: PropTypes.bool,
  isPdf: PropTypes.bool,
  isPdfPanning: PropTypes.bool,
  isPdfPanModeActive: PropTypes.bool,
  loading: PropTypes.bool,
  numPages: PropTypes.number,
  onDocumentLoadError: PropTypes.func,
  onDocumentLoadSuccess: PropTypes.func,
  onZoomIn: PropTypes.func,
  onZoomOut: PropTypes.func,
  pageWidth: PropTypes.number,
  pdfContainerRef: PropTypes.object,
  pdfContentRef: PropTypes.object,
  pdfHandlers: PropTypes.object,
  setLoading: PropTypes.func,
  zoom: PropTypes.number,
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
  useDocumentPageWidth(pdfContainerRef, docxContainerRefPan, setPageWidth);

  // Set initial loading state based on file type
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Check file type
  const { isPdf, isDocx, isImage } = getDocumentType(file);

  // Only use useEffect for DOCX rendering (PDF and images don't need it)
  useDocxRendering(file, isDocx, docxContainerRef, setLoading, setError);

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

  return (
    <DocumentContent
      currentPage={currentPage}
      docxContainerRef={docxContainerRef}
      docxContainerRefPan={docxContainerRefPan}
      docxContentRef={docxContentRef}
      docxHandlers={docxHandlers}
      error={error}
      file={file}
      handleDownload={handleDownload}
      handlePageChange={handlePageChange}
      handlePdfScroll={handlePdfScroll}
      imageContainerRef={imageContainerRef}
      imageContentRef={imageContentRef}
      imageHandlers={imageHandlers}
      isDocx={isDocx}
      isDocxPanning={isDocxPanning}
      isDocxPanModeActive={isDocxPanModeActive}
      isImage={isImage}
      isImagePanning={isImagePanning}
      isImagePanModeActive={isImagePanModeActive}
      isMobile={isMobile}
      isPdf={isPdf}
      isPdfPanning={isPdfPanning}
      isPdfPanModeActive={isPdfPanModeActive}
      loading={loading}
      numPages={numPages}
      onDocumentLoadError={onDocumentLoadError}
      onDocumentLoadSuccess={onDocumentLoadSuccess}
      onZoomIn={handleZoomIn}
      onZoomOut={handleZoomOut}
      pageWidth={pageWidth}
      pdfContainerRef={pdfContainerRef}
      pdfContentRef={pdfContentRef}
      pdfHandlers={pdfHandlers}
      setLoading={setLoading}
      zoom={zoom}
    />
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
