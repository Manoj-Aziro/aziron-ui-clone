import { useCallback, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Upload, FileText, Loader2, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function ResumeUpload({ onUpload, isProcessing }) {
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

    // Accept common resume file types (pdf, doc, docx, rtf, html, txt)
    const allowedMime = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/rtf',
      'text/html',
      'text/plain',
    ];

    const allowedExt = ['.pdf', '.doc', '.docx', '.rtf', '.html', '.htm', '.txt'];

    const ext = file.name?.toLowerCase?.().split('.').pop();

    const hasAllowedMime = allowedMime.includes(file.type);
    const hasAllowedExt = ext ? allowedExt.includes(`.${ext}`) : false;

    if (!hasAllowedMime && !hasAllowedExt) {
      return { valid: false, error: 'Only PDF, DOC/DOCX, RTF, HTML, or TXT files are allowed' };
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
    <div className="space-y-4">
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        className={cn(
          'relative flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 transition-colors',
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
          <>
            <Upload className="mb-4 h-10 w-10 text-muted-foreground" />
            <p className="mb-2 text-sm font-medium text-foreground">
              Drop your resume here or click to browse
            </p>
            <p className="text-xs text-muted-foreground">PDF, DOC, DOCX, RTF, HTML, or TXT — up to 10MB</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4 bg-[#4468AE] hover:bg-[#4468AE]/90"
              onClick={() => inputRef.current?.click()}
              disabled={isProcessing}
            >
              Browse Files
            </Button>
          </>
        ) : (
          <div className="flex w-full items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <FileText className="h-8 w-8 text-primary" />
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
          className="w-full bg-[#4468AE] hover:bg-[#4468AE]/90"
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
  );
}

ResumeUpload.propTypes = {
  onUpload: PropTypes.func.isRequired,
  isProcessing: PropTypes.bool,
};

ResumeUpload.defaultProps = {
  isProcessing: false,
};

export default ResumeUpload;
