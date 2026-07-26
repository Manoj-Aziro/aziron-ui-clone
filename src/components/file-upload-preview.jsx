import { useRef, useState } from 'react';
import { X, Paperclip, FileText, AlertCircle } from 'lucide-react';
import PropTypes from 'prop-types';
import { Button } from '@/components/ui/button';

import { MAX_FILE_SIZE_MB, ALLOWED_FILE_TYPES, ALLOWED_FILE_EXTENSIONS } from '@/constants';
import { validateFile } from '@/utils';

const getTotalFileSize = (files = []) => files.reduce((sum, file) => sum + (file.size ?? 0), 0);

const splitFilesByValidation = ({ acceptedFileTypes, allowedMimeTypes, files, maxFileSizeMB }) => {
  const errors = [];
  const validFiles = [];

  files.forEach((file) => {
    const errorMsg = validateFile(file, {
      maxSizeMB: maxFileSizeMB,
      allowedMimeTypes,
      acceptedExtensions: acceptedFileTypes,
    });

    if (errorMsg) {
      errors.push(`${file.name}: ${errorMsg}`);
    } else {
      validFiles.push(file);
    }
  });

  return { errors, validFiles };
};

const buildFileCountError = ({ maxFiles, totalFilesCount }) =>
  `You can upload a maximum of ${maxFiles} files at once. You selected ${totalFilesCount} files.`;

const buildFileSizeError = ({ maxFileSizeMB, totalBatchSize }) => {
  const totalMB = (totalBatchSize / (1024 * 1024)).toFixed(2);
  return `Total file size (${totalMB} MB) exceeds the ${maxFileSizeMB} MB limit. Please select smaller files or fewer files.`;
};

/**
 * FileUploadPreview Component
 * A reusable file upload component with preview functionality
 * Displays a thumbnail preview for images and file icon for documents
 * Includes file type and size validation
 */
export function FileUploadPreview({
  uploadedFiles,
  onFileSelect,
  onFileRemove,
  onValidationError,
  acceptedFileTypes = ALLOWED_FILE_EXTENSIONS,
  allowedMimeTypes = ALLOWED_FILE_TYPES,
  maxFileSizeMB = MAX_FILE_SIZE_MB,
  maxFiles = 10,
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

  const applyValidationError = (errorMsg) => {
    if (onValidationError) {
      onValidationError(errorMsg);
    }
    setValidationError(errorMsg);
  };

  const clearValidationError = () => {
    setValidationError(null);
    if (onValidationError) {
      onValidationError(null);
    }
  };

  const updateSelectedFilePreview = (file) => {
    setSelectedFile(file);

    if (!file.type.startsWith('image/')) {
      setFilePreview(null);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setFilePreview(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    // Reset the input so the same files can be uploaded again
    event.target.value = '';

    // Validate file count before anything else
    const totalFilesCount = (uploadedFiles?.length ?? 0) + files.length;
    if (totalFilesCount > maxFiles) {
      applyValidationError(buildFileCountError({ maxFiles, totalFilesCount }));
      return;
    }

    // Validate total size of the selected batch
    const existingFilesSize = uploadedFiles?.length ? getTotalFileSize(uploadedFiles) : 0;
    const currentBatchSize = getTotalFileSize(files);

    const totalBatchSize = existingFilesSize + currentBatchSize;

    const maxSizeBytes = maxFileSizeMB * 1024 * 1024;
    if (totalBatchSize > maxSizeBytes) {
      applyValidationError(buildFileSizeError({ maxFileSizeMB, totalBatchSize }));
      return;
    }

    // Validate each file and collect errors
    const { errors, validFiles } = splitFilesByValidation({
      acceptedFileTypes,
      allowedMimeTypes,
      files,
      maxFileSizeMB,
    });

    // Show combined error message if any files failed validation
    if (errors.length > 0) {
      applyValidationError(errors.join('; '));
    } else {
      // Clear any previous validation errors
      clearValidationError();
    }

    // Notify parent component for each valid file
    validFiles.forEach((file) => {
      if (onFileSelect) {
        onFileSelect(file);
      }
    });

    // Update local state with last file for backward compatibility
    if (validFiles.length > 0) {
      const lastFile = validFiles.at(-1);
      updateSelectedFilePreview(lastFile);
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

  let renderChildren = null;
  if (children && typeof children === 'function') {
    renderChildren = children({
      onClick: handleFileUploadClick,
      disabled,
      hasFile: !!selectedFile,
      file: selectedFile,
    });
  }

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
        multiple
      />

      {/* Validation error display - only show when hidePreview is false */}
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
      {renderChildren}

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
  uploadedFiles: PropTypes.arrayOf(PropTypes.object),
  onFileSelect: PropTypes.func,
  onFileRemove: PropTypes.func,
  onValidationError: PropTypes.func,
  acceptedFileTypes: PropTypes.string,
  allowedMimeTypes: PropTypes.arrayOf(PropTypes.string),
  maxFileSizeMB: PropTypes.number,
  maxFiles: PropTypes.number,
  disabled: PropTypes.bool,
  className: PropTypes.string,
  hidePreview: PropTypes.bool,
  children: PropTypes.func,
};

export default FileUploadPreview;
