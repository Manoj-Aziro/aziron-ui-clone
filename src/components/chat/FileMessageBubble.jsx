import PropTypes from 'prop-types';
import { FileText, File, Image as ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * FileMessageBubble - Rich file display component for chat messages
 * Displays file icon/thumbnail, name, and size in a styled bubble
 * Supports image previews for image files
 */
export function FileMessageBubble({ fileAttachment, className }) {
  if (!fileAttachment) return null;

  const { name, size, type, preview } = fileAttachment;
  const isImage = type?.startsWith('image/');
  const isPDF = type === 'application/pdf' || name?.endsWith('.pdf');
  const isDocument = type?.includes('word') || name?.endsWith('.docx') || name?.endsWith('.doc');

  // Format file size
  const formatFileSize = (bytes) => {
    if (!bytes) return 'Unknown size';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Get appropriate icon
  const getFileIcon = () => {
    if (isImage) return <ImageIcon className="h-5 w-5 text-blue-500" />;
    if (isPDF) return <FileText className="h-5 w-5 text-red-500" />;
    if (isDocument) return <FileText className="h-5 w-5 text-blue-600" />;
    return <File className="h-5 w-5 text-gray-500" />;
  };

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl border border-border/40 bg-background/95 backdrop-blur-sm p-2 shadow-md transition-all duration-200 hover:shadow-lg hover:border-border/60 hover:bg-background',
        'dark:bg-card/80 dark:border-border/30 dark:hover:bg-card',
        className
      )}
      role="article"
      aria-label={`Attached file: ${name}`}
    >
      {/* File icon or image preview */}
      <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-muted/80 to-muted overflow-hidden ring-1 ring-border/20 shadow-inner">
        {isImage && preview ? (
          <img
            src={preview}
            alt={name}
            className="h-full w-full object-cover"
            onError={(e) => {
              // Fallback to icon if image fails to load
              e.target.style.display = 'none';
              e.target.nextSibling.style.display = 'flex';
            }}
          />
        ) : null}
        <div
          className="flex h-full w-full items-center justify-center"
          style={{ display: isImage && preview ? 'none' : 'flex' }}
        >
          {getFileIcon()}
        </div>
      </div>

      {/* File metadata */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate text-foreground" title={name}>
          {name || 'Untitled file'}
        </p>
        <p className="text-xs text-muted-foreground/80 mt-0.5 font-medium">
          {formatFileSize(size)}
          {type && (
            <>
              <span className="mx-1.5">•</span>
              <span className="uppercase tracking-wide">{type.split('/')[1] || type}</span>
            </>
          )}
        </p>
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
  }),
  className: PropTypes.string,
};

export default FileMessageBubble;
