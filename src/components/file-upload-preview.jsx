import { useRef, useState } from 'react';
import { X, Paperclip, FileText, AlertCircle } from 'lucide-react';
import PropTypes from 'prop-types';
import { Button } from '@/components/ui/button';
import { MAX_FILE_SIZE_MB, ALLOWED_FILE_TYPES, ALLOWED_FILE_EXTENSIONS } from '@/constants';

/**
 * FileUploadPreview Component
 * A reusable file upload component with preview functionality
 * Displays a thumbnail preview for images and file icon for documents
 * Includes file type and size validation
 */
export function FileUploadPreview({
  onFileSelect,
  onFileRemove,
  onValidationError,
  acceptedFileTypes = ALLOWED_FILE_EXTENSIONS,
  allowedMimeTypes = ALLOWED_FILE_TYPES,
  maxFileSizeMB = MAX_FILE_SIZE_MB,
  disabled = false,
  className = '',
  hidePreview = false,
  children,
}) {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const [validationError, setValidationError] = useState(null);

  const handleFileUploadClick = () => {
    if (disabled) return;
    fileInputRef.current?.click();
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Reset the input so the same file can be uploaded again
    event.target.value = '';

    // Validate file size
    const maxSizeBytes = maxFileSizeMB * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      const errorMsg = `File "${file.name}" exceeds ${maxFileSizeMB}MB size limit.`;
      // Call parent callback first
      if (onValidationError) {
        onValidationError(errorMsg);
      }
      setValidationError(errorMsg);
      return;
    }

    // Validate file type (with extension fallback for files with empty MIME type)
    let isValidType = false;

    // First, try MIME type validation if available
    if (file.type && allowedMimeTypes.includes(file.type)) {
      isValidType = true;
    } else if (!file.type || file.type === '') {
      // Fallback: validate by file extension when MIME type is unavailable
      const getFileExtension = (filename) => {
        const parts = filename.split('.');
        return parts.length > 1 ? '.' + parts.pop().toLowerCase() : '';
      };

      const fileExt = getFileExtension(file.name);
      const allowedExtensions = acceptedFileTypes
        .toLowerCase()
        .split(',')
        .map((ext) => ext.trim());

      if (allowedExtensions.includes(fileExt)) {
        isValidType = true;
      }
    }

    if (!isValidType) {
      const errorMsg = 'Invalid file type. Allowed: PDF, TXT, CSV, Excel, DOC/DOCX';
      // Call parent callback first
      if (onValidationError) {
        onValidationError(errorMsg);
      }
      setValidationError(errorMsg);
      return;
    }

    // Clear any previous validation errors
    setValidationError(null);
    if (onValidationError) {
      onValidationError(null);
    }

    // Store the selected file
    setSelectedFile(file);

    // Generate preview for images, or use file icon for documents
    if (file.type.startsWith('image/')) {
      // eslint-disable-next-line no-undef
      const reader = new FileReader();
      reader.onload = (e) => {
        setFilePreview(e.target.result);
      };
      reader.readAsDataURL(file);
    } else {
      setFilePreview(null);
    }

    // Notify parent component
    if (onFileSelect) {
      onFileSelect(file);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setFilePreview(null);
    setValidationError(null);

    // Notify parent component
    if (onFileRemove) {
      onFileRemove();
    }
  };

  return (
    <>
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept={acceptedFileTypes}
        onChange={handleFileChange}
        className="hidden"
        aria-label="Upload file"
        disabled={disabled}
      />

      {/* Validation error display - always show errors even when hidePreview is true */}
      {validationError && !hidePreview && (
        <div className={`absolute bottom-full left-0 right-0 mb-2 px-2 ${className}`}>
          <div className="flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 p-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0 text-destructive" />
            <p className="flex-1 text-xs text-destructive">{validationError}</p>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 flex-shrink-0"
              onClick={() => setValidationError(null)}
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* File preview - shown when a file is selected */}
      {!hidePreview && selectedFile && (
        <div className={`absolute bottom-full left-0 right-0 mb-2 px-2 ${className}`}>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-2">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded bg-muted">
              {filePreview ? (
                <img
                  src={filePreview}
                  alt={selectedFile.name}
                  className="h-full w-full rounded object-cover"
                />
              ) : (
                <FileText className="h-5 w-5 text-muted-foreground" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{selectedFile.name}</p>
              <p className="text-xs text-muted-foreground">
                {(selectedFile.size / 1024).toFixed(1)} KB
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 flex-shrink-0"
              onClick={handleRemoveFile}
              aria-label="Remove file"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Render children with file upload trigger - typically a button */}
      {children &&
        typeof children === 'function' &&
        children({
          onClick: handleFileUploadClick,
          disabled,
          hasFile: !!selectedFile,
          file: selectedFile,
        })}

      {/* Default upload button if no children provided */}
      {!children && (
        <Button
          onClick={handleFileUploadClick}
          disabled={disabled}
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          aria-label="Attach file"
        >
          <Paperclip className="h-4 w-4" />
        </Button>
      )}
    </>
  );
}

FileUploadPreview.propTypes = {
  onFileSelect: PropTypes.func,
  onFileRemove: PropTypes.func,
  onValidationError: PropTypes.func,
  acceptedFileTypes: PropTypes.string,
  allowedMimeTypes: PropTypes.arrayOf(PropTypes.string),
  maxFileSizeMB: PropTypes.number,
  disabled: PropTypes.bool,
  className: PropTypes.string,
  hidePreview: PropTypes.bool,
  children: PropTypes.func,
};

export default FileUploadPreview;
