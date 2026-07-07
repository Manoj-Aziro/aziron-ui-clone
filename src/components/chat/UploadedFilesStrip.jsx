import PropTypes from 'prop-types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import FilePreviewThumbnail from '@/components/agent/FilePreviewThumbnail';
import { calculateTotalFileSize } from '@/components/agent/utils';

/**
 * UploadedFilesStrip
 *
 * Renders the strip of uploaded-file thumbnails shown above the composer,
 * including the file-count/size header and Select-All/Clear-All actions.
 */
export function UploadedFilesStrip({
  uploadedFiles,
  kbEnabled,
  isKbSaveAllowed,
  selectedKbFileIds,
  onToggleKbFile,
  onRemoveFile,
  onClearAll,
  onSelectAll,
}) {
  if (!uploadedFiles.length) return null;

  const totalBytes = calculateTotalFileSize(uploadedFiles);
  const totalMB = totalBytes / (1024 * 1024);
  const sizeDisplay =
    totalMB < 0.1
      ? `${(totalBytes / 1024).toFixed(1)} KB`
      : `${totalMB.toFixed(2)} MB`;

  const savableFiles = uploadedFiles.filter(
    (f) => f.status === 'uploaded' || f.status === 'completed'
  );
  const isAnyUploading = uploadedFiles.some((f) => f.status === 'uploading');
  const isAllSavableSelected =
    savableFiles.length > 0 && savableFiles.every((f) => selectedKbFileIds.has(f.id));

  return (
    <div className="w-full flex-shrink-0 px-2 pt-2 pb-1 border-b border-border/40 max-h-[200px] overflow-y-auto">
      <div className="space-y-2">
        <div className="flex items-center justify-between sticky top-0 bg-background pb-2 z-10">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {uploadedFiles.length} file{uploadedFiles.length > 1 ? 's' : ''}
            </span>
            <span className="text-xs text-muted-foreground/60">({sizeDisplay})</span>
          </div>
          <div className="flex items-center gap-1">
            {kbEnabled && (
              <Button
                data-testid="kb-select-all-files"
                variant="ghost"
                size="sm"
                onClick={onSelectAll}
                className={cn('!h-auto !py-0 !px-1', '!text-xs !font-medium !leading-none')}
                disabled={isAnyUploading}
              >
                {isAllSavableSelected ? 'Deselect All' : 'Select All'}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearAll}
              className={cn('!h-auto !py-0 !px-1', '!text-xs !font-medium !leading-none')}
              disabled={isAnyUploading}
            >
              Clear all
            </Button>
          </div>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-1">
          {uploadedFiles.map((fileObj) => (
            <FilePreviewThumbnail
              key={fileObj.id}
              fileObj={fileObj}
              onRemove={() => onRemoveFile(fileObj.id)}
              showCheckbox={kbEnabled && isKbSaveAllowed}
              isChecked={selectedKbFileIds.has(fileObj.id)}
              onCheckedChange={(_, checked) => onToggleKbFile(fileObj.id, checked)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

UploadedFilesStrip.propTypes = {
  uploadedFiles: PropTypes.arrayOf(PropTypes.object).isRequired,
  kbEnabled: PropTypes.bool,
  isKbSaveAllowed: PropTypes.bool,
  selectedKbFileIds: PropTypes.instanceOf(Set),
  onToggleKbFile: PropTypes.func,
  onRemoveFile: PropTypes.func,
  onClearAll: PropTypes.func,
  onSelectAll: PropTypes.func,
};

UploadedFilesStrip.defaultProps = {
  kbEnabled: false,
  isKbSaveAllowed: false,
  selectedKbFileIds: new Set(),
  onToggleKbFile: () => {},
  onRemoveFile: () => {},
  onClearAll: () => {},
  onSelectAll: () => {},
};

export default UploadedFilesStrip;
