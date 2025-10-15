import { useCallback, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { CloudUpload, FileText, Folder, Loader2, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Resume upload card component for initial file upload
 * Displays centered in chat window when Resume Formatter is opened
 */
function ResumeUploadCard({ onUpload, isProcessing }) {
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef(null);

  const handleDrag = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const validateFile = useCallback((file) => {
    const MAX_SIZE_MB = 10;
    const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

    if (!file) {
      return { valid: false, error: 'No file selected' };
    }

    if (file.type !== 'application/pdf') {
      return { valid: false, error: 'Only PDF files are allowed' };
    }

    if (file.size > MAX_SIZE_BYTES) {
      return { valid: false, error: `File size must be less than ${MAX_SIZE_MB}MB` };
    }

    return { valid: true };
  }, []);

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);

      const droppedFile = e.dataTransfer.files?.[0];
      const validation = validateFile(droppedFile);

      if (validation.valid) {
        setFile(droppedFile);
      } else {
        alert(validation.error);
      }
    },
    [validateFile]
  );

  const handleChange = useCallback(
    (e) => {
      const selectedFile = e.target.files?.[0];
      const validation = validateFile(selectedFile);

      if (validation.valid) {
        setFile(selectedFile);
      } else {
        alert(validation.error);
      }
    },
    [validateFile]
  );

  const handleUpload = useCallback(() => {
    if (file && onUpload) {
      onUpload(file);
    }
  }, [file, onUpload]);

  const handleRemove = useCallback(() => {
    setFile(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }, []);

  return (
    <div className="w-full max-w-2xl mx-auto">
      <div className="rounded-2xl border border-border/60 bg-card p-8 shadow-sm">
        <div className="space-y-6 min-w-[300px]">
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className={cn(
              'relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-12 transition-colors',
              dragActive
                ? 'border-primary bg-primary/5'
                : 'border-border bg-background/50 hover:border-primary/50',
              isProcessing && 'pointer-events-none opacity-50'
            )}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleChange}
              className="hidden"
              disabled={isProcessing}
            />

            {!file ? (
              <div className='flex flex-col justify-center items-center gap-3'>
                {/* <div className="mb-6 rounded-full bg-primary/10 p-6"> */}
                <CloudUpload className="h-12 w-12 text-primary" strokeWidth={1} />
                {/* </div> */}
                <h3 className="mb-2 text-md font-semibold text-foreground text-center">
                  Drag and drop a resume here
                </h3>
                <p className="mb-1 text-xs text-muted-foreground text-center">
                  You can upload DOC, DOCX, PDF, HTML, RTF, TXT, or paste your resume
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  className="px-6 bg-[#4468AE] hover:bg-[#4468AE]/90 text-white hover:text-white"
                  onClick={() => inputRef.current?.click()}
                  disabled={isProcessing}
                >
                  <Folder className="text-white" />
                  Browse
                </Button>
              </div>
            ) : (
              <div className="flex w-full items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-primary/10 p-2">
                    <FileText className="h-6 w-6 text-primary" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-foreground">{file.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={handleRemove}
                  disabled={isProcessing}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          {file && (
            <Button
              type="button"
              className="w-full bg-[#4468AE] hover:bg-[#4468AE]/90 text-white hover:text-white"
              onClick={handleUpload}
              disabled={isProcessing || !file}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing Resume...
                </>
              ) : (
                'Upload & Format Resume'
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

ResumeUploadCard.propTypes = {
  onUpload: PropTypes.func.isRequired,
  isProcessing: PropTypes.bool,
};

ResumeUploadCard.defaultProps = {
  isProcessing: false,
};

export default ResumeUploadCard;
