import { useState, useEffect, useRef, useCallback } from 'react';
import PropTypes from 'prop-types';
import { Document, Page, pdfjs } from 'react-pdf';
import { renderAsync } from 'docx-preview';

import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DocumentControls from './DocumentControls';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { Spinner } from '../ui/spinner';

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

  // Set initial loading state based on file type
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Check file type
  const isPdf = file.type === 'application/pdf' || file.name?.endsWith('.pdf');
  const isDocx =
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    file.name?.endsWith('.docx');
  const isImage = file.type?.startsWith('image/');

  const renderDocx = useCallback(async () => {
    const container = docxContainerRef.current;
    if (!container || !file || !isDocx) return;

    let cancelled = false;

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

    return () => {
      cancelled = true;
    };
  }, [file, isDocx]);

  // Render DOCX when component mounts or file changes
  useEffect(() => {
    if (file && isDocx) {
      renderDocx();
    } else if (file && !isDocx) {
      // For non-DOCX files, show loading until the document handlers clear it
      setLoading(true);
    }
  }, [file, isDocx, renderDocx]);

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
    setLoading(false);
  };

  const onDocumentLoadError = (loadError) => {
    console.error('Error loading PDF:', loadError);
    setError('Failed to load PDF document.');
    setLoading(false);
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

  // Render PDF - All pages with vertical scroll
  const renderPdf = () => {
    console.log('load pdf');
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
        <div className="flex-1 overflow-auto bg-gray-100 flex items-start justify-center px-2 sm:px-4 py-4">
          <div style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}>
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
  };

  // Render DOCX
  const renderDocxFile = () => {
    return (
      <div className="flex flex-col h-full">
        {/* Controls Bar */}
        <DocumentControls
          zoom={zoom}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onDownload={handleDownload}
        />
        <div className="flex-1 overflow-auto bg-gray-100 flex items-start justify-center px-2 sm:px-4 py-4">
          <div
            className="relative w-full max-w-[800px]"
            style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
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
              <div className="absolute inset-0 flex items-center justify-center bg-gray-100/90">
                <div className="flex items-center gap-3">
                  <Spinner variant="circle" className="h-6 w-6 text-blue-600" />
                  <p className="text-sm text-gray-600 font-medium">Loading document...</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Render images
  const renderImage = () => {
    return (
      <div className="flex flex-col h-full">
        {/* Controls Bar */}
        <DocumentControls
          zoom={zoom}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onDownload={handleDownload}
        />
        <div className="flex-1 overflow-auto bg-gray-100 flex items-center justify-center p-4">
          <img
            src={file.data}
            alt={file.name}
            style={{ transform: `scale(${zoom / 100})` }}
            className="max-w-full h-auto shadow-lg"
            onLoad={() => setLoading(false)}
            onError={() => {
              setError('Failed to load image.');
              setLoading(false);
            }}
          />
        </div>
      </div>
    );
  };

  if (file) {
    return (
      <>
        {isPdf && renderPdf()}
        {isDocx && renderDocxFile()}
        {isImage && renderImage()}
      </>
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
