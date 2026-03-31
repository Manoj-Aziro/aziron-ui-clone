import { useState, useMemo, memo } from 'react';
import PropTypes from 'prop-types';
import { FileText, X, Loader2, Check, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import PdfPreview from '../preview-renderers/PdfPreview';
import ImagePreview from '../preview-renderers/ImagePreview';
import TextPreview from '../preview-renderers/TextPreview';
import CsvPreview from '../preview-renderers/CsvPreview';
import ExcelPreview from '../preview-renderers/ExcelPreview';
import DocxPreview from '../preview-renderers/DocxPreview';

/**
 * FilePreviewThumbnail Component
 * Displays a preview thumbnail for uploaded files before sending
 * - Shows first page for PDFs
 * - Shows image for image files
 * - Shows preview for text, CSV, Excel, and DOCX files
 * - Shows icon for DOC files (no preview available)
 */
export const FilePreviewThumbnail = memo(function FilePreviewThumbnail({
  file,
  fileObj,
  onRemove,
  className,
  showCheckbox,
  isChecked,
  onCheckedChange,
}) {
  const [isHovered, setIsHovered] = useState(false);

  // Memoize file type and name to prevent recalculation
  const { fileType, fileName } = useMemo(
    () => ({
      fileType: file?.type || fileObj?.type || '',
      fileName: (file?.name || fileObj?.name || '').toLowerCase(),
    }),
    [file?.type, file?.name, fileObj?.type, fileObj?.name]
  );

  // Derive previewType from fileType and fileName
  const previewType = useMemo(() => {
    if (!fileType && !fileName) return null;

    // Handle images
    if (fileType.startsWith('image/')) {
      return 'image';
    }
    // Handle PDFs
    if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
      return 'pdf';
    }
    // Handle text files
    if (fileType === 'text/plain' || fileName.endsWith('.txt')) {
      return 'text';
    }
    // Handle CSV files
    if (fileType === 'text/csv' || fileName.endsWith('.csv')) {
      return 'csv';
    }
    // Handle Excel files (.xlsx, .xls)
    if (
      fileType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      fileType === 'application/vnd.ms-excel' ||
      fileName.endsWith('.xlsx') ||
      fileName.endsWith('.xls')
    ) {
      return 'excel';
    }
    // Handle DOCX files
    if (
      fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      fileName.endsWith('.docx')
    ) {
      return 'docx';
    }
    // Handle DOC files (old Word format - no preview available)
    if (fileType === 'application/msword' || fileName.endsWith('.doc')) {
      return 'doc';
    }
    // Handle other files (show icon)
    return 'other';
  }, [fileType, fileName]);

  const getStatusIcon = () => {
    if (fileObj.status === 'uploading') {
      return <Loader2 className="h-2.5 w-2.5 animate-spin text-blue-500" />;
    }
    if (fileObj.status === 'uploaded' || fileObj.status === 'completed') {
      return <Check className="h-2.5 w-2.5 text-green-500" />;
    }
    if (fileObj.status === 'error') {
      return <AlertCircle className="h-2.5 w-2.5 text-red-500" />;
    }
    return null;
  };

  const renderPreview = () => {
    if (previewType === 'image') {
      return <ImagePreview file={file} fileObj={fileObj} alt={fileObj.name} />;
    }

    if (previewType === 'pdf') {
      return <PdfPreview file={file} fileObj={fileObj} />;
    }

    if (previewType === 'text') {
      return <TextPreview file={file} fileObj={fileObj} />;
    }

    if (previewType === 'csv') {
      return <CsvPreview file={file} fileObj={fileObj} />;
    }

    if (previewType === 'excel') {
      return <ExcelPreview file={file} fileObj={fileObj} />;
    }

    if (previewType === 'docx') {
      return <DocxPreview file={file} fileObj={fileObj} />;
    }

    // Fallback to icon for DOC and other unsupported file types
    return (
      <div className="flex flex-col items-center justify-center w-full h-full bg-muted">
        <FileText className="h-5 w-5 text-muted-foreground mb-0.5" strokeWidth={1.5} />
        <p className="text-[7px] text-muted-foreground px-0.5 text-center truncate max-w-full">
          {fileObj.name}
        </p>
        {(previewType === 'doc' || previewType === 'other') && (
          <p className="text-[6px] text-muted-foreground/70 mt-0.5">No preview</p>
        )}
      </div>
    );
  };

  return (
    <div className={cn('flex-shrink-0 flex flex-col items-center gap-1', className)}>
      {/* Thumbnail */}
      <div
        className="relative w-[72px] h-[86px] rounded-md border border-border bg-card overflow-hidden group"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Preview Content */}
        <div className="w-full h-full flex items-center justify-center">{renderPreview()}</div>

        {/* Overlay with filename and status */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-1">
          <div className="flex items-center gap-1">
            <div className="flex-1 min-w-0">
              <p className="text-[8px] text-white font-medium truncate">{fileObj.name}</p>
              <p className="text-[7px] text-white/70">
                {(fileObj.size / 1024).toFixed(1)} KB
                {fileObj.status === 'uploading' && ` • ${fileObj.progress}%`}
              </p>
            </div>
            {getStatusIcon()}
          </div>
        </div>

        {/* Remove button - shows on hover only when onRemove is provided */}
        {isHovered && fileObj.status !== 'uploading' && typeof onRemove === 'function' && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-1 right-1 h-4 w-4 rounded-full bg-background/80 hover:bg-background opacity-90 hover:opacity-100"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            aria-label="Remove file"
          >
            <X className="h-2.5 w-2.5" />
          </Button>
        )}

        {/* Error overlay */}
        {fileObj.status === 'error' && fileObj.error && (
          <div className="absolute inset-0 bg-red-500/10 flex items-center justify-center p-1">
            <p className="text-[7px] text-red-600 text-center">{fileObj.error}</p>
          </div>
        )}
      </div>

      {/* Round checkbox below thumbnail - shown when KB save is enabled */}
      {showCheckbox && (
        <button
          type="button"
          onClick={() => onCheckedChange?.(fileObj.id, !isChecked)}
          className={cn(
            'h-4 w-4 rounded-full border-2 flex items-center justify-center transition-colors flex-shrink-0',
            isChecked
              ? 'bg-primary border-primary'
              : 'border-muted-foreground hover:border-foreground'
          )}
          aria-label={isChecked ? 'Deselect file' : 'Select file'}
        >
          {isChecked && <Check className="h-2.5 w-2.5 text-primary-foreground" />}
        </button>
      )}
    </div>
  );
});

FilePreviewThumbnail.propTypes = {
  file: PropTypes.instanceOf(File),
  fileObj: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    size: PropTypes.number.isRequired,
    status: PropTypes.string.isRequired,
    progress: PropTypes.number,
    error: PropTypes.string,
    fileRefId: PropTypes.string,
    data: PropTypes.string,
  }).isRequired,
  onRemove: PropTypes.func,
  className: PropTypes.string,
  showCheckbox: PropTypes.bool,
  isChecked: PropTypes.bool,
  onCheckedChange: PropTypes.func,
};

export default FilePreviewThumbnail;
