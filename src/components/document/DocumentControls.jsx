import { useState, useMemo, useEffect } from 'react';
import PropTypes from 'prop-types';
import { Button } from '@/components/ui/button';
import { Download, ChevronDown, Info, ZoomIn, ZoomOut } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import KeyboardShortcutsHelp from './KeyboardShortcutsHelp';

const isTextInputTarget = (target) => target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';

const resetZoomToDefault = ({ zoom, onZoomIn, onZoomOut }) => {
  const targetZoom = 100;
  if (zoom === targetZoom || !onZoomIn || !onZoomOut) return;

  const diff = targetZoom - zoom;
  const steps = Math.abs(diff / 10);
  const zoomFunc = diff > 0 ? onZoomIn : onZoomOut;
  for (let i = 0; i < steps; i++) {
    setTimeout(() => zoomFunc(), i * 10);
  }
};

const handleZoomShortcut = (event, { zoom, onZoomIn, onZoomOut }) => {
  if (!event.ctrlKey && !event.metaKey) return false;

  if (event.key === '+') {
    event.preventDefault();
    if (onZoomIn && zoom < 200) onZoomIn();
    return true;
  }

  if (event.key === '-') {
    event.preventDefault();
    if (onZoomOut && zoom > 50) onZoomOut();
    return true;
  }

  if (event.key === '0') {
    event.preventDefault();
    resetZoomToDefault({ zoom, onZoomIn, onZoomOut });
    return true;
  }

  if (event.key === '=') {
    event.preventDefault();
    if (onZoomIn && zoom < 200) onZoomIn();
    return true;
  }

  return false;
};

const handlePageShortcut = (event, { currentPage, totalPages, onPageChange }) => {
  if (!onPageChange || !totalPages || !currentPage) return false;

  if (event.key === 'PageUp') {
    event.preventDefault();
    if (currentPage > 1) onPageChange(currentPage - 1);
    return true;
  }

  if (event.key === 'PageDown') {
    event.preventDefault();
    if (currentPage < totalPages) onPageChange(currentPage + 1);
    return true;
  }

  if (event.key === 'Home') {
    event.preventDefault();
    onPageChange(1);
    return true;
  }

  if (event.key === 'End') {
    event.preventDefault();
    onPageChange(totalPages);
    return true;
  }

  return false;
};

/**
 * Reusable controls bar for document viewers
 * Provides zoom controls, page navigation, and download functionality with format selector
 */
export default function DocumentControls({
  zoom,
  onZoomIn,
  onZoomOut,
  onDownload,
  onDownloadPdf,
  onDownloadDocx,
  showFormatSelector = false,
  downloadLabel = 'Download',
  // Page navigation props
  currentPage = null,
  totalPages = null,
  onPageChange = null,
}) {
  const [selectedFormat, setSelectedFormat] = useState('PDF');
  const [pageInput, setPageInput] = useState('');
  const [pageError, setPageError] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  const handleDownloadClick = () => {
    if (showFormatSelector) {
      // Call the appropriate handler based on selected format
      if (selectedFormat === 'PDF' && onDownloadPdf) {
        onDownloadPdf();
      } else if (selectedFormat === 'DOCX' && onDownloadDocx) {
        onDownloadDocx();
      }
    } else if (onDownload) {
      onDownload();
    }
  };

  const handleFormatSelect = (format) => {
    setSelectedFormat(format);
  };

  // Handle page input change
  const handlePageInputChange = (e) => {
    const value = e.target.value;
    setPageInput(value);
    setPageError('');
  };

  // Handle page input submission (Enter key or blur)
  const handlePageSubmit = (shouldBlur = false) => {
    if (!pageInput.trim() || !onPageChange || !totalPages) {
      if (shouldBlur) {
        document.activeElement?.blur();
      }
      return;
    }

    const pageNum = Number.parseInt(pageInput, 10);

    // Validation
    if (Number.isNaN(pageNum)) {
      setPageError('Please enter a valid number');
      return;
    }

    if (pageNum < 1) {
      setPageError('Page number must be at least 1');
      return;
    }

    if (pageNum > totalPages) {
      setPageError(`Page number cannot exceed ${totalPages}`);
      return;
    }

    // Valid page number - navigate
    setPageError('');
    onPageChange(pageNum);

    // Remove focus from input
    if (shouldBlur) {
      document.activeElement?.blur();
    }
  };

  // Handle Enter key press
  const handlePageInputKeyDown = (e) => {
    if (e.key === 'Enter') {
      handlePageSubmit(true);
    } else if (e.key === 'Escape') {
      setPageInput('');
      setPageError('');
      e.target.blur();
    }
  };

  // Memoize placeholder to avoid recalculation on every render
  const pagePlaceholder = useMemo(
    () => (currentPage ? currentPage.toString() : '1'),
    [currentPage]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ignore if user is typing in an input field
      if (isTextInputTarget(e.target)) {
        return;
      }

      // Help modal toggle
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setShowHelp((prev) => !prev);
        return;
      }

      // Zoom shortcuts
      if (handleZoomShortcut(e, { zoom, onZoomIn, onZoomOut })) {
        return;
      }

      // Page navigation shortcuts (only if page navigation is available)
      handlePageShortcut(e, { currentPage, totalPages, onPageChange });
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoom, onZoomIn, onZoomOut, currentPage, totalPages, onPageChange]);

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 px-2 sm:px-4 py-2 border-b bg-background"
      role="toolbar"
      aria-label="Document controls"
      data-document-controls="true"
    >
      {/* Left side: Help Button and Zoom Controls */}
      <div className="flex items-center gap-2">
        {/* Help Button */}
        {totalPages !== null && totalPages > 0 && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowHelp(true)}
                  aria-label="Show keyboard shortcuts (Press ?)"
                  className="gap-1.5"
                  data-testid="doc-controls-keyboard-shortcuts"
                >
                  <Info className="h-4 w-4" />
                  <span className="sr-only">Keyboard shortcuts</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Keyboard shortcuts (?)</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 sm:gap-2" role="group" aria-label="Zoom controls">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onZoomOut}
                  disabled={zoom <= 50}
                  aria-label="Zoom out (Ctrl -)"
                  data-testid="doc-controls-zoom-out"
                >
                  <ZoomOut className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Zoom out (Ctrl -)</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <span
            className="text-sm font-medium min-w-[60px] text-center"
            aria-live="polite"
            aria-atomic="true"
            data-testid="doc-controls-zoom-display"
          >
            {zoom}%
          </span>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onZoomIn}
                  disabled={zoom >= 200}
                  aria-label="Zoom in (Ctrl +)"
                  data-testid="doc-controls-zoom-in"
                >
                  <ZoomIn className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Zoom in (Ctrl +)</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>

      {/* Page Navigation */}
      {totalPages !== null && totalPages > 0 && (
        <div className="flex items-center gap-1 sm:gap-2" role="group" aria-label="Page navigation">
          <span className="hidden sm:inline text-sm text-muted-foreground" id="page-label">
            Page
          </span>
          <TooltipProvider>
            <Tooltip open={!!pageError}>
              <TooltipTrigger asChild>
                <input
                  type="text"
                  value={pageInput}
                  placeholder={pagePlaceholder}
                  onChange={handlePageInputChange}
                  onKeyDown={handlePageInputKeyDown}
                  onBlur={() => handlePageSubmit(false)}
                  className="w-12 h-8 px-2 text-sm text-center border rounded focus:outline-none focus:ring-2 focus:ring-primary"
                  aria-label="Go to page number"
                  aria-describedby="page-label page-total"
                  aria-invalid={!!pageError}
                  data-testid="doc-controls-page-input"
                />
              </TooltipTrigger>
              <TooltipContent side="top" className="bg-red-500 text-white border-red-600">
                {pageError}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <span
            className="text-sm text-muted-foreground"
            id="page-total"
            aria-live="polite"
            data-testid="doc-controls-page-total"
          >
            of {totalPages}
          </span>
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            Page {currentPage} of {totalPages}
          </span>
        </div>
      )}

      {showFormatSelector && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="default"
              size="sm"
              className="gap-2"
              aria-label="Download document"
              data-testid="doc-controls-download-trigger"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download {selectedFormat}
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => {
                handleFormatSelect('PDF');
                if (onDownloadPdf) onDownloadPdf();
              }}
              aria-label="Download as PDF"
              data-testid="doc-controls-download-pdf"
            >
              Download as PDF
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                handleFormatSelect('DOCX');
                if (onDownloadDocx) onDownloadDocx();
              }}
              aria-label="Download as DOCX"
              data-testid="doc-controls-download-docx"
            >
              Download as DOCX
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {!showFormatSelector && (
        <Button
          variant="default"
          size="sm"
          onClick={handleDownloadClick}
          className="gap-2"
          aria-label="Download document"
          data-testid="doc-controls-download-btn"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {downloadLabel}
        </Button>
      )}

      {/* Keyboard Shortcuts Help Modal */}
      <KeyboardShortcutsHelp open={showHelp} onOpenChange={setShowHelp} />
    </div>
  );
}

DocumentControls.propTypes = {
  zoom: PropTypes.number.isRequired,
  onZoomIn: PropTypes.func.isRequired,
  onZoomOut: PropTypes.func.isRequired,
  onDownload: PropTypes.func,
  onDownloadPdf: PropTypes.func,
  onDownloadDocx: PropTypes.func,
  showFormatSelector: PropTypes.bool,
  downloadLabel: PropTypes.string,
  currentPage: PropTypes.number,
  totalPages: PropTypes.number,
  onPageChange: PropTypes.func,
};
