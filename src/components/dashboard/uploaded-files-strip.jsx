import { X } from 'lucide-react';
import PropTypes from 'prop-types';

import FilePreviewThumbnail from '@/components/agent/FilePreviewThumbnail';
import { Button } from '@/components/ui/button';
import { calculateTotalFileSize } from '@/components/agent/utils';
import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import { cn } from '@/lib/utils';

function formatSize(bytes) {
  const totalMB = bytes / (1024 * 1024);
  if (totalMB < 0.1) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${totalMB.toFixed(2)} MB`;
}

export default function UploadedFilesStrip({ files, onRemoveFile, onClearAll, className }) {
  if (!files.length) {
    return null;
  }

  const isAnyUploading = files.some((file) => file.status === 'uploading');
  const totalSize = calculateTotalFileSize(files);

  return (
    <div className={cn('border-b border-border/40 px-1 pb-3 pt-1', className)}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <span className="font-medium">
            {files.length} file{files.length === 1 ? '' : 's'}
          </span>
          <span className="text-muted-foreground/70">({formatSize(totalSize)})</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClearAll}
          disabled={isAnyUploading}
          className="h-6 px-2 text-xs"
        >
          Clear all
        </Button>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1">
        {files.map((fileObj) => {
          const file = fileObj.fileRefId ? fileRegistry.get(fileObj.fileRefId) : null;

          return (
            <div key={fileObj.id} className="relative">
              <FilePreviewThumbnail
                file={file}
                fileObj={fileObj}
                onRemove={() => onRemoveFile(fileObj.id)}
              />
              {fileObj.status === 'completed' && (
                <span className="sr-only">{fileObj.name} is ready</span>
              )}
              {fileObj.status === 'error' && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute -right-1 -top-1 h-5 w-5 rounded-full bg-background shadow-sm"
                  onClick={() => onRemoveFile(fileObj.id)}
                  aria-label={`Remove failed file ${fileObj.name}`}
                >
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

UploadedFilesStrip.propTypes = {
  files: PropTypes.arrayOf(PropTypes.object).isRequired,
  onRemoveFile: PropTypes.func.isRequired,
  onClearAll: PropTypes.func.isRequired,
  className: PropTypes.string,
};

UploadedFilesStrip.defaultProps = {
  className: '',
};
