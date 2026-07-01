import { useState, useEffect, useRef, memo } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';
import { renderAsync } from 'docx-preview';

/**
 * DocxPreview Component
 * Displays the first page of a DOCX file using docx-preview
 */
export const DocxPreview = memo(function DocxPreview({ file, fileObj }) {
  const containerRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const processedRef = useRef(false);

  useEffect(() => {
    if (!file && !fileObj?.data) {
      setLoading(false);
      setError('No file provided');
      return;
    }

    if (!containerRef.current) {
      return;
    }

    // Prevent re-processing if already done
    if (processedRef.current && (fileObj?.data || file)) {
      return;
    }

    let cancelled = false;
    const container = containerRef.current;

    const loadDocx = async () => {
      try {
        setLoading(true);
        setError(null);

        // Get ArrayBuffer from either file or base64 data
        let arrayBuffer;
        if (file) {
          arrayBuffer = await file.arrayBuffer();
        } else if (fileObj?.data) {
          // Convert base64 to ArrayBuffer
          const base64Data = fileObj.data.split(',')[1] || fileObj.data;
          const binaryString = window.atob(base64Data);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString[i].codePointAt(0);
          }
          arrayBuffer = bytes.buffer;
        } else {
          throw new Error('No file data available');
        }

        if (cancelled) return;

        // Clear previous content
        container.replaceChildren();

        // Render DOCX
        await renderAsync(arrayBuffer, container, undefined, {
          className: 'docx-wrapper',
          inWrapper: false,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: true,
          experimental: false,
          trimXmlDeclaration: true,
          useBase64URL: true,
          renderHeaders: false,
          renderFooters: false,
          renderFootnotes: false,
          renderEndnotes: false,
          renderComments: false,
        });

        if (cancelled) return;

        // Hide all pages except the first one
        const pages = container.querySelectorAll('.docx-wrapper > section');
        if (pages.length > 1) {
          for (let i = 1; i < pages.length; i++) {
            pages[i].style.display = 'none';
          }
        }

        processedRef.current = true;
        setLoading(false);
      } catch (err) {
        console.error('DOCX render error:', err);
        if (!cancelled) {
          setError('Failed to render DOCX');
          setLoading(false);
        }
      }
    };

    loadDocx();

    return () => {
      cancelled = true;
    };
  }, [file, fileObj]);

  if (error) {
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted p-2">
        <p className="text-xs text-destructive text-center">{error}</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-white overflow-hidden relative flex items-start justify-center">
      <div
        style={{
          transform: 'scale(0.1)',
          transformOrigin: 'top center',
          width: '900px',
          minHeight: '1100px',
          pointerEvents: 'none',
        }}
      >
        <div
          ref={containerRef}
          style={{
            maxWidth: '900px',
            minHeight: '400px',
            padding: '16px',
            margin: '0 auto',
          }}
        />
      </div>
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-white">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      )}
    </div>
  );
});

DocxPreview.propTypes = {
  file: PropTypes.instanceOf(File),
  fileObj: PropTypes.shape({
    data: PropTypes.string,
    name: PropTypes.string,
    type: PropTypes.string,
  }),
};

export default DocxPreview;
