import { useRef, useState } from 'react';
import { X, Paperclip, FileText } from 'lucide-react';
import PropTypes from 'prop-types';
import { Button } from '@/components/ui/button';

/**
 * FileUploadPreview Component
 * A reusable file upload component with preview functionality
 * Displays a thumbnail preview for images and file icon for documents
 */
export function FileUploadPreview({
    onFileSelect,
    onFileRemove,
    acceptedFileTypes = '.pdf,.doc,.docx,.txt',
    disabled = false,
    className = '',
    hidePreview = false,
    children,
}) {
    const fileInputRef = useRef(null);
    const [selectedFile, setSelectedFile] = useState(null);
    const [filePreview, setFilePreview] = useState(null);

    const handleFileUploadClick = () => {
        if (disabled) return;
        fileInputRef.current?.click();
    };

    const handleFileChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        // Reset the input so the same file can be uploaded again
        event.target.value = '';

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
    acceptedFileTypes: PropTypes.string,
    disabled: PropTypes.bool,
    className: PropTypes.string,
    hidePreview: PropTypes.bool,
    children: PropTypes.func,
};

export default FileUploadPreview;
