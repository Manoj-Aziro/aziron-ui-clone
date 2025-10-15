import { useState } from 'react';
import PropTypes from 'prop-types';
import { Download, Eye, FileText, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Resume Action Card
 * Shows file info, loading messages, and action buttons (Download/Preview)
 * Displayed after resume upload instead of showing raw resume data
 */
function ResumeActionCard({
  fileName,
  fileSize,
  isProcessing,
  loadingMessage,
  onDownload,
  onPreview,
  resumeData,
}) {
  const [isDownloading, setIsDownloading] = useState(false);

  const formatFileSize = (bytes) => {
    if (!bytes) return '0KB';
    const kb = bytes / 1024;
    if (kb < 1024) return `${Math.round(kb)}KB`;
    const mb = kb / 1024;
    return `${mb.toFixed(1)}MB`;
  };

  const handleDownload = async () => {
    if (!onDownload || !resumeData) return;
    setIsDownloading(true);
    try {
      await onDownload(resumeData);
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePreview = () => {
    if (onPreview && resumeData) {
      onPreview(resumeData);
    }
  };

  // Suggestions are emitted as adaptive card stages by the resume service now.
  // Leave a visual separator before the action buttons.

  return (
    <div className="w-full max-w-full">
      <div className="rounded-xl border border-border/60 bg-card p-6 shadow-sm space-y-4">

        {/* Loading State or Enhancement Messages */}
        {isProcessing ? (
          <div className="space-y-3 py-4">
            <div className="flex items-center gap-3">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-sm text-foreground font-medium">{loadingMessage}</span>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Document Indicator Section */}
            <div className="flex items-center gap-4">
              <div className="rounded-lg bg-primary/10 p-3 flex-shrink-0">
                <FileText className="h-8 w-8 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-foreground truncate">{fileName || 'Document'}</div>
                <div className="text-xs text-muted-foreground">{formatFileSize(fileSize)}</div>
              </div>
            </div>

            {/* Action Buttons Section - with proper spacing */}
            <div className="flex items-center gap-3 pt-2 border-t border-border/30 flex-wrap sm:flex-nowrap">
              <Button
                type="button"
                variant="default"
                onClick={handleDownload}
                disabled={isDownloading || !resumeData}
                className={cn(
                  'gap-2 text-white h-9 whitespace-nowrap flex items-center justify-center min-w-[120px] flex-1 sm:flex-initial',
                  isDownloading ? 'opacity-75 bg-[#4468AE]' : 'bg-[#4468AE] hover:bg-[#4468AE]/90'
                )}
              >
                {isDownloading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Download
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={handlePreview}
                disabled={!resumeData}
                className="gap-2 h-9 whitespace-nowrap flex items-center justify-center min-w-[120px] flex-1 sm:flex-initial"
              >
                <Eye className="h-4 w-4" />
                Preview
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

ResumeActionCard.propTypes = {
  fileName: PropTypes.string.isRequired,
  fileSize: PropTypes.number,
  isProcessing: PropTypes.bool,
  loadingMessage: PropTypes.string,
  onDownload: PropTypes.func,
  onPreview: PropTypes.func,
  resumeData: PropTypes.object,
};

ResumeActionCard.defaultProps = {
  fileSize: 0,
  isProcessing: false,
  loadingMessage: '',
  onDownload: null,
  onPreview: null,
  resumeData: null,
};

export default ResumeActionCard;

