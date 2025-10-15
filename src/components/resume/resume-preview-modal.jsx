import { useEffect } from 'react';
import PropTypes from 'prop-types';
import { X, Download, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import ResumePage from '@/pages/resume/resumePage/ResumePage';
import { transformToResumePageFormat } from '@/utils/resume-data-transformer';

/**
 * Resume Preview Modal
 * Full-screen modal to preview the formatted resume using ResumePage component
 */
function ResumePreviewModal({ resumeData, onClose, onDownload, isDownloading }) {
  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, []);

  // Handle escape key to close
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  // Transform data to ResumePage format
  const transformedData = transformToResumePageFormat(resumeData);

  // Style configuration for ResumePage
  const styleConfig = {
    resumeWrapper: 'bg-gray-100 flex flex-col items-center py-10',
    page: 'w-3xl mx-auto bg-white shadow-lg p-[40px] relative flex flex-col font-sans text-[12pt] leading-relaxed text-gray-700 mb-5',
    logoContainer: 'mb-4',
    logo: 'h-24 w-24',
    header: 'mb-1 pb-4 border-b border-gray-300',
    name: 'text-3xl font-bold text-[#05339C] mb-2 leading-relaxed font-sans',
    main: 'py-2',
    subHeader: 'text-xl font-semibold text-[#05339C] mt-4 mb-2 leading-relaxed font-sans',
    text: 'text-gray-700 mb-1 leading-relaxed font-sans',
    listItem: 'ps-4 ml-4 list-disc text-gray-700 leading-relaxed font-sans',
    sectionSpacing: 'mb-6',
    footer:
      'absolute bottom-[20px] left-[40px] right-[40px] text-right text-[10pt] text-gray-500',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm">
      {/* Modal Container */}
      <div className="relative w-full h-full flex flex-col bg-gray-100">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between bg-white border-b border-border px-6 py-4 shadow-sm">
          <h2 className="text-lg font-semibold text-foreground">Resume Preview</h2>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={onDownload}
              disabled={isDownloading}
              className="gap-2 bg-[#4468AE] hover:bg-[#4468AE]/90"
            >
              {isDownloading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Download PDF
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {/* Preview Content */}
        <div className="flex-1 overflow-y-auto">
          {transformedData ? (
            <ResumePage resumeData={transformedData} styleConfig={styleConfig} />
          ) : (
            <div className="flex items-center justify-center h-full">
              <p className="text-muted-foreground">No resume data available</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

ResumePreviewModal.propTypes = {
  resumeData: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired,
  onDownload: PropTypes.func.isRequired,
  isDownloading: PropTypes.bool,
};

ResumePreviewModal.defaultProps = {
  isDownloading: false,
};

export default ResumePreviewModal;
