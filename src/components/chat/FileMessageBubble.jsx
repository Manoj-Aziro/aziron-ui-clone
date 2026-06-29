import { useState } from 'react';
import PropTypes from 'prop-types';
import { FileText, File, Image as ImageIcon, Loader2, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Progress } from '@/components/ui/progress';

const formatFileSize = (bytes) => {
  if (!bytes) return 'Unknown size';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const getExtensionFileType = (name) => {
  const fileExt = name?.split('.').pop()?.toUpperCase();
  if (fileExt && fileExt.length <= 4 && fileExt !== name.toUpperCase()) {
    return fileExt;
  }

  return null;
};

const MIME_FILE_TYPE_RULES = [
  [(type) => type.includes('pdf'), 'PDF'],
  [(type) => type.includes('word') || type.includes('document'), 'DOCX'],
  [(type) => type.includes('sheet') || type.includes('excel'), 'XLSX'],
  [(type) => type.includes('presentation') || type.includes('powerpoint'), 'PPTX'],
  [(type) => type.includes('text/plain'), 'TXT'],
  [(type) => type.includes('image/'), (type) => type.split('/')[1]?.toUpperCase()],
];

const getMimeFileType = (type) => {
  if (type) {
    const matchingRule = MIME_FILE_TYPE_RULES.find(([matches]) => matches(type));
    if (matchingRule) {
      const [, fileType] = matchingRule;
      return typeof fileType === 'function' ? fileType(type) : fileType;
    }

    const typePart = type.split('/')[1];
    if (typePart && typePart.length <= 10) {
      return typePart.toUpperCase();
    }
  }

  return null;
};

const getFileType = ({ name, type }) => {
  if (!type && !name) return null;

  return getExtensionFileType(name) ?? getMimeFileType(type);
};

const getFileIcon = ({ isDocument, isImage, isPDF }) => {
  if (isImage) return <ImageIcon className="h-5 w-5 text-blue-500" />;
  if (isPDF) return <FileText className="h-5 w-5 text-red-500" />;
  if (isDocument) return <FileText className="h-5 w-5 text-blue-600" />;
  return <File className="h-5 w-5 text-gray-500" />;
};

/**
 * FileMessageBubble - Rich file display component for chat messages
 * Displays file icon/thumbnail, name, and size in a styled bubble
 * Supports image previews for image files
 * Can be clicked to preview documents
 */
export function FileMessageBubble({ fileAttachment, className, onClick }) {
  const [imageError, setImageError] = useState(false);

  if (!fileAttachment) return null;

  const { name, size, type, preview, uploadProgress, uploadStatus } = fileAttachment;
  const isUploading = uploadStatus === 'uploading';
  const isCompleted = uploadStatus === 'completed';
  const isClickable = typeof onClick === 'function';
  const isImage = type?.startsWith('image/');
  const isPDF = type === 'application/pdf' || name?.endsWith('.pdf');
  const isDocument = type?.includes('word') || name?.endsWith('.docx') || name?.endsWith('.doc');
  const fileType = getFileType({ name, type });
  const fileIcon = getFileIcon({ isDocument, isImage, isPDF });

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl border border-border/40 bg-muted backdrop-blur-sm p-2 shadow-md transition-all duration-200 hover:shadow-lg hover:border-border/60 hover:bg-muted hover:brightness-110',
        isClickable && 'cursor-pointer hover:scale-[1.02] active:scale-[0.98]',
        className
      )}
      role={isClickable ? 'button' : 'article'}
      aria-label={`Attached file: ${name}`}
      onClick={onClick}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={isClickable ? (e) => e.key === 'Enter' && onClick?.() : undefined}
    >
      {/* File icon or image preview */}
      <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-muted/80 to-muted overflow-hidden ring-1 ring-border/20 shadow-inner">
        {isImage && preview && !imageError ? (
          <img
            src={preview}
            alt={name}
            className="h-full w-full object-cover"
            onError={() => {
              // Fallback to icon if image fails to load
              setImageError(true);
            }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">{fileIcon}</div>
        )}
      </div>

      {/* File metadata */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold truncate text-foreground flex-1" title={name}>
            {name || 'Untitled file'}
          </p>
          {isUploading && (
            <Loader2 className="h-3.5 w-3.5 text-blue-500 animate-spin flex-shrink-0" />
          )}
          {isCompleted && <Check className="h-3.5 w-3.5 text-green-500 flex-shrink-0" />}
        </div>
        <div className="flex items-center text-xs text-muted-foreground/80 mt-0.5 font-medium min-w-0">
          <span className="flex-shrink-0 text-foreground">{formatFileSize(size)}</span>
          {isUploading && uploadProgress !== undefined && (
            <>
              <span className="mx-1.5 flex-shrink-0">•</span>
              <span className="flex-shrink-0">{uploadProgress}%</span>
            </>
          )}
          {fileType && !isUploading && (
            <>
              <span className="mx-1.5 flex-shrink-0 text-foreground">•</span>
              <span
                className="uppercase tracking-wide flex-shrink-0 text-foreground"
                title={`File type: ${type || 'Unknown'}`}
              >
                {fileType}
              </span>
            </>
          )}
        </div>
        {/* Progress bar for uploading files */}
        {isUploading && uploadProgress !== undefined && (
          <div className="mt-2">
            <Progress value={uploadProgress} status="uploading" className="h-1" />
          </div>
        )}
      </div>
    </div>
  );
}

FileMessageBubble.propTypes = {
  fileAttachment: PropTypes.shape({
    name: PropTypes.string,
    size: PropTypes.number,
    type: PropTypes.string,
    preview: PropTypes.string,
    data: PropTypes.string,
    fileRef: PropTypes.instanceOf(File), // File object reference for lazy loading
    uploadProgress: PropTypes.number,
    uploadStatus: PropTypes.oneOf(['idle', 'uploading', 'completed', 'error']),
  }),
  className: PropTypes.string,
  onClick: PropTypes.func,
};

export default FileMessageBubble;
