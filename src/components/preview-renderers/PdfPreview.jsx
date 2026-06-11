import { useState, useEffect, memo } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';
import { Document, Page, pdfjs } from 'react-pdf';

import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

// new URL(path, import.meta.url) is intercepted by Vite's transform layer and
// bundled as a separate worker entry (IIFE-compatible). Using a static ?url
// import causes Rolldown (Vite 8) to validate react-pdf's package.json exports
// map, which contains an invalid node_modules target that throws a build error.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

// WASM URL for JPX (JPEG 2000) image decoding — required for PDFs that use
// JPX-compressed images. Derived from pdfjs.version so it stays in sync with
// the installed package and never drifts when the dependency is updated.
const PDF_OPTIONS = {
  wasmUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/wasm/`,
};

/**
 * PdfPreview Component
 * Displays the first page of a PDF file
 */
export const PdfPreview = memo(function PdfPreview({ file, fileObj }) {
  // Only base64 data is usable directly — fileObj.preview is the marker 'pdf-preview', not actual data
  const externalData = fileObj?.data ?? null;

  const [localPreview, setLocalPreview] = useState(null);
  const [blobFailed, setBlobFailed] = useState(false);

  useEffect(() => {
    if (externalData) return;
    if (!file) return;

    let blobUrl;
    try {
      blobUrl = URL.createObjectURL(file);
      setLocalPreview(blobUrl);
      setBlobFailed(false);
    } catch (err) {
      console.error('Error creating blob URL:', err);
      setBlobFailed(true);
    }

    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [file, externalData]);

  const preview = externalData || localPreview;

  const showError = blobFailed || (!file && !externalData);

  if (!preview) {
    if (showError) {
      return (
        <div className="flex flex-col items-center justify-center w-full h-full bg-muted p-2">
          <svg
            className="h-10 w-10 text-muted-foreground mb-1"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
            />
          </svg>
          <p className="text-[8px] text-muted-foreground text-center">PDF</p>
        </div>
      );
    }
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <Document
      file={preview}
      options={PDF_OPTIONS}
      onLoadError={(loadError) => {
        console.error('PDF load error:', loadError);
        setBlobFailed(true);
      }}
      loading={
        <div className="flex items-center justify-center w-full h-full bg-muted">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <Page
        pageNumber={1}
        width={90}
        renderTextLayer={false}
        renderAnnotationLayer={false}
        loading={
          <div className="flex items-center justify-center w-full h-full bg-muted">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        }
      />
    </Document>
  );
});

PdfPreview.propTypes = {
  file: PropTypes.instanceOf(File),
  fileObj: PropTypes.shape({
    data: PropTypes.string,
    name: PropTypes.string,
    type: PropTypes.string,
    preview: PropTypes.string,
  }),
};

export default PdfPreview;
