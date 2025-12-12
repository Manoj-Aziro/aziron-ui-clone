import { useState, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { Document, Page, pdfjs } from 'react-pdf';
import { renderAsync } from 'docx-preview';

import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DocumentControls from './DocumentControls';
import { usePanZoom } from '@/hooks/usePanZoom';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

/* global atob */

// Configure PDF.js worker - use the file from public folder
// This serves the worker from your own server, not from any external CDN
// In dev: http://localhost:5173/pdf.worker.min.mjs
// In prod: https://yourdomain.com/pdf.worker.min.mjs
pdfjs.GlobalWorkerOptions.workerSrc = `${window.location.origin}/pdf.worker.min.mjs`;

export default function OriginalDocumentViewer({ file }) {
  // Local zoom state
  const [zoom, setZoom] = useState(100);
  const [numPages, setNumPages] = useState(null);
  const docxContainerRef = useRef(null);

  // Pan/zoom hooks for each document type
  const pdfPanZoom = usePanZoom({ zoom, enabled: true });
  const docxPanZoom = usePanZoom({ zoom, enabled: true });
  const imagePanZoom = usePanZoom({ zoom, enabled: true });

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

  if (!file) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <p className="text-sm">No document selected.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 h-full text-center">
        <p className="text-sm text-muted-foreground max-w-md">{error}</p>
        <Button variant="default" onClick={handleDownload}>
          Download file
        </Button>
      </div>
    );
  }

  // Don't show loading spinner for DOCX (needs container to render first)
  // Images and PDF handle their own loading states
  if (loading && !error && !isDocx) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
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
        />

        {/* PDF Viewer - All Pages */}
        <div
          ref={pdfPanZoom.containerRef}
          className="flex-1 overflow-auto bg-gray-100 flex items-start justify-center px-2 sm:px-4 py-4"
          {...pdfPanZoom.handlers}
          style={{
            userSelect: pdfPanZoom.isPanning ? 'none' : 'auto',
          }}
        >
          <div
            ref={pdfPanZoom.contentRef}
            style={{
              transform: `scale(${zoom / 100})`,
              transformOrigin: 'top center',
              pointerEvents: pdfPanZoom.isPanning ? 'none' : 'auto',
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
                <div key={`page_${index + 1}`} className="mb-4">
                  <Page
                    pageNumber={index + 1}
                    scale={1}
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
          className="flex-1 overflow-auto bg-gray-100 flex items-start justify-center px-2 sm:px-4 py-4"
          {...docxPanZoom.handlers}
          style={{
            userSelect: docxPanZoom.isPanning ? 'none' : 'auto',
          }}
        >
          <div
            ref={docxPanZoom.contentRef}
            className="relative w-full max-w-[800px]"
            style={{
              transform: `scale(${zoom / 100})`,
              transformOrigin: 'top center',
              pointerEvents: docxPanZoom.isPanning ? 'none' : 'auto',
            }}
          >
            <div
              ref={docxContainerRef}
              className="p-4 sm:p-8"
              style={{
                minWidth: '100%',
                minHeight: '400px',
              }}
            />
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/90">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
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
          className="flex-1 overflow-auto bg-gray-100 flex items-center justify-center p-4"
          {...imagePanZoom.handlers}
          style={{
            userSelect: imagePanZoom.isPanning ? 'none' : 'auto',
          }}
        >
          <div
            ref={imagePanZoom.contentRef}
            style={{
              pointerEvents: imagePanZoom.isPanning ? 'none' : 'auto',
            }}
          >
            <img
              src={file.data}
              alt={file.name}
              style={{ transform: `scale(${zoom / 100})` }}
              className="max-w-full h-auto shadow-lg"
              onLoad={() => setLoading(false)}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center h-full text-muted-foreground">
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
