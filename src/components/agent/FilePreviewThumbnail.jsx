import { useState, useMemo, memo, useCallback } from 'react';
import PropTypes from 'prop-types';
import {
  FileText,
  X,
  Loader2,
  Check,
  AlertCircle,
  MoreHorizontal,
  Brain,
  Download,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { KbHubSelectorPopoverContent } from '@/components/agent/KbHubSelectorPopoverContent';
import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import { ensureFileNameExtension } from '@/utils';
import apiClient from '@/lib/apiClient';
import { queryClient } from '@/lib/queryUtils';
import {
  KHUB_RESOURCES,
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_EMBEDDING_PROVIDER,
} from '@/constants';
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
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverView, setPopoverView] = useState('menu'); // 'menu' | 'kb'
  const [isSaving, setIsSaving] = useState(false);

  // Resolve the actual File blob from props or the global registry so callers
  // only need to supply a fileObj with fileRefId.
  const resolvedFile = useMemo(
    () => file || (fileObj.fileRefId ? fileRegistry.get(fileObj.fileRefId) : null),
    [file, fileObj.fileRefId]
  );

  const handlePopoverOpenChange = useCallback((open) => {
    setPopoverOpen(open);
    if (!open) setPopoverView('menu');
  }, []);

  const handleSaveToKb = useCallback(
    async (hubId, hub) => {
      const fileToSave = resolvedFile;
      if (!fileToSave) {
        toast.error('File is no longer available for saving');
        return;
      }
      setIsSaving(true);
      handlePopoverOpenChange(false);
      try {
        const collectionName =
          hub?.collections?.[0]?.name || hub?.collection || 'default_collection';
        const formData = new FormData();
        formData.append('collection_name', collectionName);
        formData.append('embedding_provider', DEFAULT_EMBEDDING_PROVIDER);
        formData.append('embedding_model', DEFAULT_EMBEDDING_MODEL);
        formData.append('chunk_size', String(DEFAULT_CHUNK_SIZE));
        formData.append('chunk_overlap', String(DEFAULT_CHUNK_OVERLAP));
        formData.append('files', fileToSave);
        await apiClient.post(`/api/v1/vectordb/${hubId}/upload/multiple`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        toast.success(`Saved "${fileObj.name}" to "${hub?.name ?? hubId}"`);
        queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });
      } catch (err) {
        toast.error(
          err?.response?.data?.message || err?.message || 'Failed to save file to knowledge hub'
        );
      } finally {
        setIsSaving(false);
      }
    },
    [resolvedFile, fileObj.name, handlePopoverOpenChange]
  );

  const handleDownload = useCallback(() => {
    const fileToDownload = resolvedFile;
    if (fileToDownload) {
      const url = URL.createObjectURL(fileToDownload);
      const a = document.createElement('a');
      a.href = url;
      a.download = ensureFileNameExtension(fileObj.name, fileToDownload.type || fileObj.type);
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    if (fileObj.data?.startsWith('data:')) {
      const a = document.createElement('a');
      a.href = fileObj.data;
      a.download = ensureFileNameExtension(fileObj.name, fileObj.type, fileObj.data);
      a.click();
      return;
    }
    toast.error('File is no longer available for download');
  }, [resolvedFile, fileObj.name, fileObj.data, fileObj.type]);

  // Memoize file type and name to prevent recalculation
  const { fileType, fileName } = useMemo(
    () => ({
      fileType: resolvedFile?.type || fileObj?.type || '',
      fileName: (resolvedFile?.name || fileObj?.name || '').toLowerCase(),
    }),
    [resolvedFile?.type, resolvedFile?.name, fileObj?.type, fileObj?.name]
  );

  // Derive previewType from fileType and fileName
  const previewType = useMemo(() => {
    if (!fileType && !fileName) return null;

    // Handle images — also match by filename extension when the MIME type is absent or wrong
    // (e.g. the context-files API may return file_type: 'unknown' or a bare extension).
    if (
      fileType.startsWith('image/') ||
      /\.(png|jpe?g|gif|webp|svg|bmp|ico|tiff?)$/.test(fileName)
    ) {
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
    if (fileObj.status === 'error') {
      return <AlertCircle className="h-2.5 w-2.5 text-red-500" />;
    }
    return null;
  };

  const renderPreview = () => {
    if (previewType === 'image') {
      if (fileObj.fetchError) {
        return (
          <div className="flex items-center justify-center w-full h-full bg-muted p-2">
            <p className="text-[8px] text-destructive text-center">Failed to load preview</p>
          </div>
        );
      }
      return <ImagePreview file={resolvedFile} fileObj={fileObj} alt={fileObj.name} />;
    }

    if (previewType === 'pdf') {
      return <PdfPreview file={resolvedFile} fileObj={fileObj} />;
    }

    if (previewType === 'text') {
      return <TextPreview file={resolvedFile} fileObj={fileObj} />;
    }

    if (previewType === 'csv') {
      return <CsvPreview file={resolvedFile} fileObj={fileObj} />;
    }

    if (previewType === 'excel') {
      return <ExcelPreview file={resolvedFile} fileObj={fileObj} />;
    }

    if (previewType === 'docx') {
      return <DocxPreview file={resolvedFile} fileObj={fileObj} />;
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
    <div
      data-testid="file-preview-thumbnail"
      className={cn('flex-shrink-0 flex flex-col items-center gap-1', className)}
    >
      {/* Thumbnail */}
      <div
        data-testid="file-thumbnail-card"
        className="relative w-[72px] h-[86px] rounded-md border border-border bg-card overflow-hidden group text-left"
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
            data-testid="file-thumbnail-remove"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            aria-label="Remove file"
          >
            <X className="h-2.5 w-2.5" />
          </Button>
        )}

        {/* 3-dot action menu — visible on hover for sent messages (no onRemove) */}
        {!onRemove && (isHovered || popoverOpen) && !isSaving && (
          <div
            className="absolute top-1 right-1"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
              }
            }}
          >
            <Popover open={popoverOpen} onOpenChange={handlePopoverOpenChange}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-background/80 hover:bg-background shadow-sm"
                  aria-label="File actions"
                >
                  <MoreHorizontal className="h-3 w-3 text-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                side="bottom"
                sideOffset={4}
                className={`${popoverView === 'kb' ? 'w-64' : 'w-52'} p-0 overflow-hidden`}
              >
                {popoverView === 'menu' ? (
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => setPopoverView('kb')}
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent transition-colors"
                    >
                      <Brain className="h-3.5 w-3.5 flex-shrink-0" />
                      Save to Knowledge Hub
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleDownload();
                        handlePopoverOpenChange(false);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent transition-colors"
                    >
                      <Download className="h-3.5 w-3.5 flex-shrink-0" />
                      Download file
                    </button>
                  </div>
                ) : (
                  <KbHubSelectorPopoverContent
                    selectedHubId={null}
                    onSelectHub={handleSaveToKb}
                    disabled={isSaving}
                  />
                )}
              </PopoverContent>
            </Popover>
          </div>
        )}

        {/* Saving spinner overlay */}
        {isSaving && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/70">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        )}

        {/* Error overlay */}
        {fileObj.status === 'error' && fileObj.error && (
          <div className="absolute inset-0 bg-red-500/10 flex items-center justify-center p-1">
            <p className="text-[7px] text-red-600 text-center">{fileObj.error}</p>
          </div>
        )}
      </div>

      {/* Round checkbox below thumbnail - shown when KB save is enabled */}
      {showCheckbox &&
        (() => {
          // Only allow selection of files with savable statuses
          const isSelectable = fileObj.status === 'uploaded' || fileObj.status === 'completed';
          return (
            <button
              type="button"
              role="checkbox"
              aria-checked={isChecked}
              aria-label={`${isChecked ? 'Deselect' : 'Select'} ${fileObj.name}${!isSelectable ? ' (not available for KB save)' : ''}`}
              onClick={() => isSelectable && onCheckedChange?.(fileObj.id, !isChecked)}
              disabled={!isSelectable}
              className={cn(
                'h-4 w-4 rounded-full border-2 flex items-center justify-center transition-colors flex-shrink-0',
                isSelectable
                  ? isChecked
                    ? 'bg-[var(--color-emerald-500)] border-[var(--color-emerald-500)]'
                    : 'border-muted-foreground hover:border-foreground cursor-pointer'
                  : 'border-muted-foreground/40 cursor-not-allowed opacity-50'
              )}
            >
              {isChecked && <Check className="h-2.5 w-2.5 text-white" />}
            </button>
          );
        })()}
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
    fetchError: PropTypes.bool,
  }).isRequired,
  onRemove: PropTypes.func,
  className: PropTypes.string,
  showCheckbox: PropTypes.bool,
  isChecked: PropTypes.bool,
  onCheckedChange: PropTypes.func,
};

export default FilePreviewThumbnail;
