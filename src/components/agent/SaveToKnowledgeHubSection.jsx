import { useState, useMemo, useId, forwardRef, useImperativeHandle, useCallback } from 'react';
import PropTypes from 'prop-types';
import { Search, Plus, Loader2, ChevronDown, Check } from 'lucide-react';
import { toast } from 'sonner';

import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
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
  DEFAULT_VECTOR_DB_PROVIDER,
} from '@/constants';

function buildCollectionName(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

/**
 * SaveToKnowledgeHubSection
 * Toggle + hub selector row that lets users save uploaded files to a knowledge hub.
 * Reusable — place below any file thumbnail strip (footer, user message, etc.).
 */
export const SaveToKnowledgeHubSection = forwardRef(function SaveToKnowledgeHubSection(
  { uploadedFiles, isExpanded, onEnabledChange, selectedFileIds },
  ref
) {
  const toggleId = useId();
  const [isEnabled, setIsEnabled] = useState(false);
  const [selectedHubId, setSelectedHubId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isCreatingHub, setIsCreatingHub] = useState(false);
  const [newHubName, setNewHubName] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isCreatingHubLoading, setIsCreatingHubLoading] = useState(false);
  const [optimisticHub, setOptimisticHub] = useState(null);

  const { knowledgeHub, isLoading, error } = useKnowledgeHub();

  const validFiles = useMemo(
    () => uploadedFiles.filter((f) => f.status === 'uploaded' || f.status === 'completed'),
    [uploadedFiles]
  );

  // Use optimistic hub as fallback until the refetch brings the real entry in
  const selectedHub =
    knowledgeHub.find((h) => h.id === selectedHubId) ??
    (optimisticHub?.id === selectedHubId ? optimisticHub : null);

  // Merge optimistic hub into the list if the refetch hasn't returned it yet
  const allHubs = useMemo(() => {
    if (!optimisticHub || knowledgeHub.some((h) => h.id === optimisticHub.id)) return knowledgeHub;
    return [optimisticHub, ...knowledgeHub];
  }, [knowledgeHub, optimisticHub]);

  const filteredHubs = useMemo(() => {
    if (!searchQuery.trim()) return allHubs;
    const q = searchQuery.toLowerCase();
    return allHubs.filter((h) => h.name?.toLowerCase().includes(q));
  }, [allHubs, searchQuery]);

  const handleToggle = (val) => {
    setIsEnabled(val);
    onEnabledChange?.(val);
    if (!val) {
      setSelectedHubId(null);
      setIsDropdownOpen(false);
      setIsCreatingHub(false);
      setSearchQuery('');
    }
  };

  const handleSelectHub = (hubId) => {
    setSelectedHubId(hubId);
    setIsDropdownOpen(false);
    setIsCreatingHub(false);
    setSearchQuery('');
  };

  const handleOpenChange = (open) => {
    setIsDropdownOpen(open);
    if (!open) {
      setIsCreatingHub(false);
      setSearchQuery('');
    }
  };

  const handleCreateHub = async () => {
    const trimmed = newHubName.trim();
    if (!trimmed) return;

    setIsCreatingHubLoading(true);
    try {
      const collectionName = buildCollectionName(trimmed);
      const payload = {
        name: trimmed,
        description: '',
        provider: DEFAULT_VECTOR_DB_PROVIDER,
        collection: collectionName,
      };
      const response = await apiClient.post('/api/v1/vectordb', payload);
      const createdDb = response?.data?.data;
      if (!createdDb?.id) throw new Error('Failed to create knowledge hub');

      queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });
      setOptimisticHub({ id: createdDb.id, name: trimmed });
      setSelectedHubId(createdDb.id);
      setIsDropdownOpen(false);
      setIsCreatingHub(false);
      setNewHubName('');
      toast.success(`Knowledge hub "${trimmed}" created`);
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create knowledge hub');
    } finally {
      setIsCreatingHubLoading(false);
    }
  };

  const save = useCallback(async () => {
    if (!isEnabled || !selectedHubId) return;

    // If user explicitly checked specific files, save only those; otherwise save all valid files
    const targetFiles =
      selectedFileIds?.size > 0 ? validFiles.filter((f) => selectedFileIds.has(f.id)) : validFiles;

    const filesToUpload = targetFiles
      .map((f) => (f.fileRefId ? fileRegistry.get(f.fileRefId) : null))
      .filter(Boolean);

    if (filesToUpload.length === 0) {
      toast.error('No valid files to save');
      return;
    }

    setIsUploading(true);
    try {
      const hub =
        knowledgeHub.find((h) => h.id === selectedHubId) ??
        (optimisticHub?.id === selectedHubId ? optimisticHub : null);
      const collectionName = hub?.collections?.[0]?.name || hub?.collection || 'default_collection';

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
        `Saved ${filesToUpload.length} file${filesToUpload.length > 1 ? 's' : ''} to "${hub?.name}"`
      );
      queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });

      setIsEnabled(false);
      setSelectedHubId(null);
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
    selectedFileIds,
    validFiles,
    knowledgeHub,
    optimisticHub,
    onEnabledChange,
  ]);

  // Expose save() and isEnabled to parent for triggering KB upload on send
  useImperativeHandle(ref, () => ({ save, isEnabled }), [save, isEnabled]);

  if (uploadedFiles.length === 0) return null;

  return (
    <div className="border-t border-border/40 px-2">
      {/* Toggle + hub selector row */}
      <div className="flex items-center justify-between gap-2 px-0.5 py-1">
        {/* Left: toggle + label + file count */}
        <div className="flex flex-col items-center gap-0.5">
          <div className="flex items-center gap-2">
            <Switch
              checked={isEnabled}
              onCheckedChange={handleToggle}
              disabled={isUploading}
              id={toggleId}
              className={cn(!isExpanded && 'scale-75 origin-left -mr-3')}
            />
            <div>
              <label
                htmlFor={toggleId}
                className={cn(
                  'font-medium cursor-pointer select-none',
                  isExpanded ? 'text-sm' : 'text-xs'
                )}
              >
                Save to Knowledge Hub
              </label>
              {isEnabled && (
                <p className="text-xs text-muted-foreground">
                  {selectedFileIds?.size > 0 ? selectedFileIds.size : validFiles.length} file
                  {(selectedFileIds?.size > 0 ? selectedFileIds.size : validFiles.length) !== 1
                    ? 's'
                    : ''}{' '}
                  will be saved
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right: hub selector */}
        {isEnabled && (
          <div className="flex items-center gap-2 flex-shrink-0">
            <Popover open={isDropdownOpen} onOpenChange={handleOpenChange}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  disabled={isUploading}
                  className={cn(
                    'flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 justify-between',
                    isExpanded ? 'text-sm min-w-[170px]' : 'text-xs min-w-[140px]',
                    'bg-background hover:bg-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isUploading && 'opacity-50 cursor-not-allowed'
                  )}
                >
                  <span
                    className={cn(
                      'truncate max-w-[130px]',
                      selectedHub ? 'text-foreground' : 'text-muted-foreground'
                    )}
                  >
                    {selectedHub ? selectedHub.name : 'Select Knowledge hub'}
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
                {/* Search */}
                <div className="p-2 border-b border-border/40">
                  <div className="relative">
                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                    <Input
                      placeholder="Search Knowledge Hub..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-7 h-8 text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
                      autoFocus
                    />
                  </div>
                </div>

                {/* Hub list */}
                <div className="max-h-[200px] overflow-y-auto">
                  {isLoading ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    </div>
                  ) : error ? (
                    <p className="text-xs text-destructive p-3 text-center">{error}</p>
                  ) : filteredHubs.length === 0 ? (
                    <p className="text-xs text-muted-foreground p-3 text-center">
                      {searchQuery ? 'No hubs match your search' : 'No knowledge hubs available'}
                    </p>
                  ) : (
                    filteredHubs.map((hub) => {
                      const fileCount = hub.collections?.length || 0;
                      const isSelected = selectedHubId === hub.id;
                      return (
                        <button
                          key={hub.id}
                          type="button"
                          onClick={() => handleSelectHub(hub.id)}
                          className={cn(
                            'w-full text-left px-3 py-2 hover:bg-accent transition-colors focus:outline-none flex items-center gap-2',
                            isSelected && 'bg-accent'
                          )}
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{hub.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {fileCount} {fileCount === 1 ? 'File' : 'Files'}
                            </p>
                          </div>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 text-green-500 flex-shrink-0" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Create new hub */}
                <div className="p-1 border-t border-border/40">
                  {!isCreatingHub ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsCreatingHub(true)}
                      className="w-full md:text-sm gap-2"
                    >
                      <Plus className="h-3.5 w-3.5 flex-shrink-0" />
                      Create new knowledge hub
                    </Button>
                  ) : (
                    <div className="p-2 space-y-2">
                      <Input
                        placeholder="Hub name..."
                        value={newHubName}
                        onChange={(e) => setNewHubName(e.target.value)}
                        className="h-8 text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCreateHub();
                          if (e.key === 'Escape') {
                            setIsCreatingHub(false);
                            setNewHubName('');
                          }
                        }}
                        autoFocus
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 md:text-xs whitespace-nowrap"
                          onClick={() => {
                            setIsCreatingHub(false);
                            setNewHubName('');
                          }}
                          disabled={isCreatingHubLoading}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          className="h-7 md:text-xs px-2 whitespace-nowrap"
                          onClick={handleCreateHub}
                          disabled={!newHubName.trim() || isCreatingHubLoading}
                        >
                          {isCreatingHubLoading ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            'Create & select'
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        )}
      </div>
    </div>
  );
});

SaveToKnowledgeHubSection.propTypes = {
  isExpanded: PropTypes.bool,
  onEnabledChange: PropTypes.func,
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
