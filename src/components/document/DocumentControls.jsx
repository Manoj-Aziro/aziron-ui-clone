import { useState } from 'react';
import PropTypes from 'prop-types';
import { Button } from '@/components/ui/button';
import { ZoomIn, ZoomOut, Download, ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/**
 * Reusable controls bar for document viewers
 * Provides zoom controls and download functionality with format selector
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
}) {
  const [selectedFormat, setSelectedFormat] = useState('PDF');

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
};
