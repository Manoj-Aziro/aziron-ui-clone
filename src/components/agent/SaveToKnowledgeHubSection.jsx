import { useState, useMemo, useId, forwardRef, useImperativeHandle, useCallback } from 'react';
import PropTypes from 'prop-types';
import { Loader2, ChevronDown, Info } from 'lucide-react';
import { toast } from 'sonner';

import { Switch } from '@/components/ui/switch';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub';
import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import apiClient from '@/lib/apiClient';
import { queryClient } from '@/lib/queryUtils';
import {
  KHUB_RESOURCES,
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_EMBEDDING_PROVIDER,
} from '@/constants';
import { KbHubSelectorPopoverContent } from '@/components/agent/KbHubSelectorPopoverContent';

/**
 * SaveToKnowledgeHubSection
 * Toggle + hub selector row that lets users save uploaded files to a knowledge hub.
 * Reusable — place below any file thumbnail strip (footer, user message, etc.).
 */
export const SaveToKnowledgeHubSection = forwardRef(function SaveToKnowledgeHubSection(
  { uploadedFiles, isExpanded, onEnabledChange, selectedFileIds, onHubChange, disabled },
  ref
) {
  const toggleId = useId();
  const [isEnabled, setIsEnabled] = useState(false);
  const [selectedHubId, setSelectedHubId] = useState(null);
  const [selectedHubName, setSelectedHubName] = useState(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const { knowledgeHub } = useKnowledgeHub();

  const validFiles = useMemo(
    () => uploadedFiles.filter((f) => f.status === 'uploaded' || f.status === 'completed'),
    [uploadedFiles]
  );

  const handleToggle = (val) => {
    setIsEnabled(val);
    onEnabledChange?.(val);

    if (!val) {
      setSelectedHubId(null);
      setSelectedHubName(null);
      setIsDropdownOpen(false);
      onHubChange?.(null);
    }
  };

  const handleSelectHub = (hubId, hub) => {
    setSelectedHubId(hubId);
    setSelectedHubName(hub?.name ?? null);
    setIsDropdownOpen(false);
    onHubChange?.(hubId);
  };

  const save = useCallback(async () => {
    if (!isEnabled || !selectedHubId) return;

    const targetFiles =
      selectedFileIds instanceof Set
        ? validFiles.filter((f) => selectedFileIds.has(f.id))
        : validFiles;

    const filesToUpload = targetFiles
      .map((f) => (f.fileRefId ? fileRegistry.get(f.fileRefId) : null))
      .filter(Boolean);

    if (filesToUpload.length === 0) return;

    setIsUploading(true);
    try {
      const hub = knowledgeHub.find((h) => h.id === selectedHubId);
      const collectionName = hub?.collections?.[0]?.name || hub?.collection || 'default_collection';
      const hubName = hub?.name ?? selectedHubName ?? selectedHubId;

      const formData = new FormData();
      formData.append('collection_name', collectionName);
      formData.append('embedding_provider', DEFAULT_EMBEDDING_PROVIDER);
      formData.append('embedding_model', DEFAULT_EMBEDDING_MODEL);
      formData.append('chunk_size', String(DEFAULT_CHUNK_SIZE));
      formData.append('chunk_overlap', String(DEFAULT_CHUNK_OVERLAP));
      filesToUpload.forEach((file) => formData.append('files', file));

      await apiClient.post(`/api/v1/vectordb/${selectedHubId}/upload/multiple`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      toast.success(
        `Saved ${filesToUpload.length} file${filesToUpload.length > 1 ? 's' : ''} to "${hubName}"`
      );
      queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });

      setIsEnabled(false);
      setSelectedHubId(null);
      setSelectedHubName(null);
      onEnabledChange?.(false);
    } catch (err) {
      toast.error(
        err?.response?.data?.message || err?.message || 'Failed to save files to knowledge hub'
      );
    } finally {
      setIsUploading(false);
    }
  }, [
    isEnabled,
    selectedHubId,
    selectedHubName,
    selectedFileIds,
    validFiles,
    knowledgeHub,
    onEnabledChange,
  ]);

  // Expose save() and isEnabled to parent for triggering KB upload on send
  useImperativeHandle(ref, () => ({ save, isEnabled }), [save, isEnabled]);

  if (uploadedFiles.length === 0) return null;
  if (disabled) return null;

  const displayName = selectedHubName ?? null;
  const fileCount = selectedFileIds instanceof Set ? selectedFileIds.size : validFiles.length;

  return (
    <div data-testid="save-to-khub-section" className="px-2 py-3">
      {/* Info banner: shown when KB is enabled, files are checked, but no hub is selected yet */}
      {isEnabled && fileCount > 0 && !selectedHubId && (
        <div className="mb-2 flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 dark:bg-blue-950/30 dark:border-blue-800 px-3 py-2">
          <Info className="h-3.5 w-3.5 text-blue-500 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-blue-700 dark:text-blue-300 leading-tight">
            You have chosen file(s) to Save to Knowledge Hub. So please select any existing hub or
            create one to add to it.
          </p>
        </div>
      )}

      {/* Toggle + hub selector row */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        {/* Left: toggle + label + file count */}
        <div className="flex items-center gap-2">
          <Switch
            checked={isEnabled}
            onCheckedChange={handleToggle}
            disabled={isUploading}
            id={toggleId}
            className={cn(!isExpanded && 'scale-75 origin-left -mr-3')}
            data-testid="save-to-khub-toggle"
          />
          <div className="flex flex-col justify-center">
            <label
              data-testid="save-to-khub-label"
              htmlFor={toggleId}
              className={cn(
                'font-medium cursor-pointer select-none leading-none',
                isExpanded ? 'text-sm' : 'text-xs'
              )}
            >
              Save to Knowledge Hub
            </label>
            {isEnabled && (
              <p
                className="text-xs text-muted-foreground leading-tight mt-0.5"
                data-testid="save-to-khub-file-count"
              >
                {fileCount} file{fileCount !== 1 ? 's' : ''} will be saved
              </p>
            )}
          </div>
        </div>

        {/* Right: hub selector */}
        {isEnabled && (
          <div className="flex items-center gap-2 flex-shrink-0">
            <Popover open={isDropdownOpen} onOpenChange={(open) => setIsDropdownOpen(open)}>
              <PopoverTrigger asChild>
                <button
                  data-testid="save-to-kb-hub-trigger"
                  type="button"
                  disabled={isUploading || fileCount === 0}
                  className={cn(
                    'flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 justify-between',
                    isExpanded ? 'text-sm min-w-[170px]' : 'text-xs min-w-[140px]',
                    'bg-background hover:bg-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    (isUploading || fileCount === 0) && 'opacity-50 cursor-not-allowed'
                  )}
                >
                  <span
                    data-testid="save-to-kb-hub-name"
                    className={cn(
                      'truncate max-w-[130px] md:text-xs',
                      displayName ? 'text-foreground' : 'text-muted-foreground'
                    )}
                  >
                    {displayName ?? 'Select Knowledge hub'}
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 text-muted-foreground flex-shrink-0 transition-transform',
                      isDropdownOpen && 'rotate-180'
                    )}
                  />
                </button>
              </PopoverTrigger>

              <PopoverContent
                align="end"
                side="top"
                sideOffset={6}
                className="w-64 p-0 overflow-hidden"
              >
                <KbHubSelectorPopoverContent
                  selectedHubId={selectedHubId}
                  onSelectHub={handleSelectHub}
                  disabled={isUploading}
                />
              </PopoverContent>
            </Popover>

            {isUploading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          </div>
        )}
      </div>
    </div>
  );
});

SaveToKnowledgeHubSection.propTypes = {
  disabled: PropTypes.bool,
  isExpanded: PropTypes.bool,
  onEnabledChange: PropTypes.func,
  onHubChange: PropTypes.func,
  selectedFileIds: PropTypes.instanceOf(Set),
  uploadedFiles: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string.isRequired,
      size: PropTypes.number,
      status: PropTypes.string,
      fileRefId: PropTypes.string,
    })
  ),
};

SaveToKnowledgeHubSection.defaultProps = {
  isExpanded: false,
  uploadedFiles: [],
};

export default SaveToKnowledgeHubSection;
