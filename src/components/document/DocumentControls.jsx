import { useState, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Button } from '@/components/ui/button';
import { ZoomIn, ZoomOut, Download, ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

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

    const pageNum = parseInt(pageInput, 10);

    // Validation
    if (isNaN(pageNum)) {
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

  return (
    <div className="flex items-center justify-between px-4 py-2 border-b bg-background">
      {/* Zoom Controls */}
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={onZoomOut} disabled={zoom <= 50}>
          <ZoomOut className="h-4 w-4" />
        </Button>
        <span className="text-sm font-medium min-w-[60px] text-center">{zoom}%</span>
        <Button variant="outline" size="sm" onClick={onZoomIn} disabled={zoom >= 200}>
          <ZoomIn className="h-4 w-4" />
        </Button>
      </div>

      {/* Page Navigation */}
      {totalPages !== null && totalPages > 0 && (
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Page</span>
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
                  className="w-12 h-8 px-2 text-sm text-center border rounded focus:outline-none focus:ring-1 focus:ring-primary"
                  aria-label="Current page number"
                />
              </TooltipTrigger>
              <TooltipContent side="top" className="bg-red-500 text-white border-red-600">
                {pageError}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <span className="text-sm text-muted-foreground">of {totalPages}</span>
        </div>
      )}

      {/* Download Button with Format Selector */}
      {showFormatSelector ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="default" size="sm" className="gap-2">
              <Download className="h-4 w-4" />
              Download {selectedFormat}
              <ChevronDown className="h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => {
                handleFormatSelect('PDF');
                if (onDownloadPdf) onDownloadPdf();
              }}
            >
              Download as PDF
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                handleFormatSelect('DOCX');
                if (onDownloadDocx) onDownloadDocx();
              }}
            >
              Download as DOCX
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button variant="default" size="sm" onClick={handleDownloadClick} className="gap-2">
          <Download className="h-4 w-4" />
          {downloadLabel}
        </Button>
      )}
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
