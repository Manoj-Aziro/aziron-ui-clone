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

const isImageFile = (type) => type?.startsWith('image/');

const isPdfFile = ({ name, type }) => type === 'application/pdf' || name?.endsWith('.pdf');

const isDocumentFile = ({ name, type }) =>
  type?.includes('word') || name?.endsWith('.docx') || name?.endsWith('.doc');

const getFileDetails = ({ name, type }) => {
  const isImage = isImageFile(type);
  const isPDF = isPdfFile({ name, type });
  const isDocument = isDocumentFile({ name, type });

  return {
    isImage,
    fileType: getFileType({ name, type }),
    fileIcon: getFileIcon({ isDocument, isImage, isPDF }),
  };
};

const handleBubbleKeyDown = (event, onClick) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    onClick?.();
    return;
  }

  if (event.key === ' ' || event.key === 'Spacebar') {
    event.preventDefault();
  }
};

const getInteractiveProps = (isClickable, onClick) => {
  if (!isClickable) {
    return {
      role: 'article',
    };
  }

  return {
    type: 'button',
    onClick,
    tabIndex: 0,
    onKeyDown: (event) => handleBubbleKeyDown(event, onClick),
  };
};

function FileThumbnail({ fileIcon, imageError, isImage, name, preview, onImageError }) {
  return (
    <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-muted/80 to-muted overflow-hidden ring-1 ring-border/20 shadow-inner">
      {isImage && preview && !imageError ? (
        <img
          src={preview}
          alt={name}
          className="h-full w-full object-cover"
          onError={onImageError}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">{fileIcon}</div>
      )}
    </div>
  );
}

FileThumbnail.propTypes = {
  fileIcon: PropTypes.node.isRequired,
  imageError: PropTypes.bool.isRequired,
  isImage: PropTypes.bool,
  name: PropTypes.string,
  preview: PropTypes.string,
  onImageError: PropTypes.func.isRequired,
};

function UploadStatusIcon({ isCompleted, isUploading }) {
  if (isUploading) {
    return <Loader2 className="h-3.5 w-3.5 text-blue-500 animate-spin flex-shrink-0" />;
  }

  if (isCompleted) {
    return <Check className="h-3.5 w-3.5 text-green-500 flex-shrink-0" />;
  }

  return null;
}

UploadStatusIcon.propTypes = {
  isCompleted: PropTypes.bool.isRequired,
  isUploading: PropTypes.bool.isRequired,
};

function UploadProgressText({ uploadProgress }) {
  if (uploadProgress === undefined) {
    return null;
  }

  return (
    <>
      <span className="mx-1.5 flex-shrink-0">•</span>
      <span className="flex-shrink-0">{uploadProgress}%</span>
    </>
  );
}

UploadProgressText.propTypes = {
  uploadProgress: PropTypes.number,
};

function FileTypeText({ fileType, type }) {
  if (!fileType) {
    return null;
  }

  return (
    <>
      <span className="mx-1.5 flex-shrink-0 text-foreground">•</span>
      <span
        className="uppercase tracking-wide flex-shrink-0 text-foreground"
        title={`File type: ${type || 'Unknown'}`}
      >
        {fileType}
      </span>
    </>
  );
}

FileTypeText.propTypes = {
  fileType: PropTypes.string,
  type: PropTypes.string,
};

function FileMetadataLine({ fileType, isUploading, size, type, uploadProgress }) {
  return (
    <div className="flex items-center text-xs text-muted-foreground/80 mt-0.5 font-medium min-w-0">
      <span className="flex-shrink-0 text-foreground">{formatFileSize(size)}</span>
      {isUploading ? (
        <UploadProgressText uploadProgress={uploadProgress} />
      ) : (
        <FileTypeText fileType={fileType} type={type} />
      )}
    </div>
  );
}

FileMetadataLine.propTypes = {
  fileType: PropTypes.string,
  isUploading: PropTypes.bool.isRequired,
  size: PropTypes.number,
  type: PropTypes.string,
  uploadProgress: PropTypes.number,
};

function FileUploadProgress({ isUploading, uploadProgress }) {
  if (!isUploading || uploadProgress === undefined) {
    return null;
  }

  return (
    <div className="mt-2">
      <Progress value={uploadProgress} status="uploading" className="h-1" />
    </div>
  );
}

FileUploadProgress.propTypes = {
  isUploading: PropTypes.bool.isRequired,
  uploadProgress: PropTypes.number,
};

function FileDetailsContent({
  fileIcon,
  fileType,
  imageError,
  isCompleted,
  isImage,
  isUploading,
  name,
  preview,
  size,
  type,
  uploadProgress,
  onImageError,
}) {
  return (
    <>
      <FileThumbnail
        fileIcon={fileIcon}
        imageError={imageError}
        isImage={isImage}
        name={name}
        preview={preview}
        onImageError={onImageError}
      />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold truncate text-foreground flex-1" title={name}>
            {name || 'Untitled file'}
          </p>
          <UploadStatusIcon isCompleted={isCompleted} isUploading={isUploading} />
        </div>
        <FileMetadataLine
          fileType={fileType}
          isUploading={isUploading}
          size={size}
          type={type}
          uploadProgress={uploadProgress}
        />
        <FileUploadProgress isUploading={isUploading} uploadProgress={uploadProgress} />
      </div>
    </>
  );
}

FileDetailsContent.propTypes = {
  fileIcon: PropTypes.node.isRequired,
  fileType: PropTypes.string,
  imageError: PropTypes.bool.isRequired,
  isCompleted: PropTypes.bool.isRequired,
  isImage: PropTypes.bool,
  isUploading: PropTypes.bool.isRequired,
  name: PropTypes.string,
  preview: PropTypes.string,
  size: PropTypes.number,
  type: PropTypes.string,
  uploadProgress: PropTypes.number,
  onImageError: PropTypes.func.isRequired,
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
  const RootElement = isClickable ? 'button' : 'div';
  const interactiveProps = getInteractiveProps(isClickable, onClick);
  const { fileIcon, fileType, isImage } = getFileDetails({ name, type });

  return (
    <RootElement
      className={cn(
        'flex items-center gap-3 rounded-xl border border-border/40 bg-muted backdrop-blur-sm p-2 shadow-md transition-all duration-200 hover:shadow-lg hover:border-border/60 hover:bg-muted hover:brightness-110',
        isClickable && 'cursor-pointer hover:scale-[1.02] active:scale-[0.98]',
        className
      )}
      aria-label={`Attached file: ${name}`}
      {...interactiveProps}
    >
      <FileDetailsContent
        fileIcon={fileIcon}
        fileType={fileType}
        imageError={imageError}
        isCompleted={isCompleted}
        isImage={isImage}
        isUploading={isUploading}
        name={name}
        preview={preview}
        size={size}
        type={type}
        uploadProgress={uploadProgress}
        onImageError={() => {
          setImageError(true);
        }}
      />
    </RootElement>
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
